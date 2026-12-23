/*
 * Copyright 2014 Takuya Asano
 * Copyright 2010-2014 Atilika Inc. and contributors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */


"use strict";

var PrefixMatcher = require("../dict/PrefixMatcher");

// Class of the latter half of a surrogate pair
var CONTINUATION = 255;

// Work area over this size is released after use
var MAX_RETAINED_SIZE = 1 << 18;

/**
 * ViterbiDecoder finds the minimum cost path without building a lattice of objects.
 *
 * It gives the same result as ViterbiBuilder + ViterbiSearcher, but nodes are in typed arrays
 * which are reused for every sentence, and costs are settled while scanning the text just once.
 *
 * @param {DynamicDictionaries} dic
 * @constructor
 */
function ViterbiDecoder(dic) {
    var char_def = dic.unknown_dictionary.character_definition;
    var classes = char_def.invoke_definition_map.map;

    this.matcher = new PrefixMatcher(dic.trie);
    this.known_index = dic.token_info_dictionary.getWordIndex();
    this.unknown_index = dic.unknown_dictionary.getWordIndex();

    this.category_map = char_def.character_category_map;
    this.default_class = char_def.invoke_definition_map.lookup("DEFAULT") || 0;
    // Flags are numbers in a loaded dictionary, but booleans in a dictionary just built
    this.is_always_invoke = new Uint8Array(256);
    this.is_grouping = new Uint8Array(256);
    for (var i = 0; i < classes.length; i++) {
        this.is_always_invoke[i] = classes[i].is_always_invoke ? 1 : 0;
        this.is_grouping[i] = classes[i].is_grouping ? 1 : 0;
    }

    this.right_size = dic.connection_costs.forward_dimension;
    this.costs = transpose(dic.connection_costs);

    this._allocateNodes(1024);
    this._allocatePositions(256);
    this._allocatePrevious(256);

    // Result of decode()
    this.path_info = [];
    this.path_start = [];
    this.has_pair = false;
}

/**
 * Transpose connection costs, because costs are compared among previous nodes for each left_id
 * @returns {Int16Array} [left_id * right_size + right_id] -> cost
 */
function transpose(connection_costs) {
    var right_size = connection_costs.forward_dimension;
    var left_size = connection_costs.backward_dimension;
    var buffer = connection_costs.buffer;
    var transposed = new Int16Array(right_size * left_size);
    var from = 2;  // See ConnectionCosts
    for (var right_id = 0; right_id < right_size; right_id++) {
        for (var left_id = 0; left_id < left_size; left_id++) {
            transposed[left_id * right_size + right_id] = buffer[from++];
        }
    }
    return transposed;
}

function resize(array, size) {
    var resized = new array.constructor(size);
    resized.set(array);
    return resized;
}

// Nodes of the lattice. Index 0 is BOS.
ViterbiDecoder.prototype._allocateNodes = function (size) {
    this.node_info = new Int32Array(size);  // token_info_id, or ~token_info_id of unknown word
    this.node_start = new Int32Array(size);
    this.node_right = new Int32Array(size);  // right_id
    this.node_prev = new Int32Array(size);  // The best previous node
    this.node_next = new Int32Array(size);  // The next node which ends at the same position (0: last)
    this.node_total = new Float64Array(size);  // Total cost. It goes over 32 bits if text is very long.
};

ViterbiDecoder.prototype._growNodes = function (size) {
    this.node_info = resize(this.node_info, size);
    this.node_start = resize(this.node_start, size);
    this.node_right = resize(this.node_right, size);
    this.node_prev = resize(this.node_prev, size);
    this.node_next = resize(this.node_next, size);
    this.node_total = resize(this.node_total, size);
};

ViterbiDecoder.prototype._allocatePositions = function (size) {
    this.end_head = new Int32Array(size);  // The first node which ends at the position (0: none)
    this.end_tail = new Int32Array(size);  // The last one
    this.char_class = new Uint8Array(size);
};

// Nodes which end at the current position
ViterbiDecoder.prototype._allocatePrevious = function (size) {
    this.prev_node = new Int32Array(size);
    this.prev_right = new Int32Array(size);
    this.prev_total = new Float64Array(size);
    this.prev_count = 0;
};

/**
 * Find the best path for a sentence.
 *
 * The path is stored in path_info and path_start:
 * path_info[i] is token_info_id if it is not negative, otherwise ~token_info_id of unknown word.
 * path_start[i] is an index in text. The token ends where the next one starts.
 *
 * @param {string} text
 * @param {number} start Start index of the sentence in text
 * @param {number} end End index of the sentence in text
 * @returns {number} Number of tokens
 */
ViterbiDecoder.prototype.decode = function (text, start, end) {
    var length = end - start;
    if (length <= 0) {
        return 0;
    }
    if (this.end_head.length <= length) {
        this._allocatePositions(Math.max(length + 1, this.end_head.length * 2));
    }
    this._classify(text, start, length);

    var matcher = this.matcher;
    var char_class = this.char_class;
    var end_head = this.end_head;

    end_head.fill(0, 0, length + 1);
    this.node_count = 1;
    this.run_class = -1;
    this.run_end = 0;

    for (var pos = 0; pos < length; pos++) {
        if (pos !== 0 && end_head[pos] === 0) {
            continue;  // No word ends here, so no word can start
        }
        this._collectPrevious(pos);

        var count = matcher.search(text, start + pos, end);
        for (var i = 0; i < count; i++) {
            this._append(this.known_index, matcher.trie_ids[i], 0, pos, matcher.ends[i] - start);
        }

        // Unknown word processing
        var class_id = char_class[pos];
        if (count === 0 || this.is_always_invoke[class_id] === 1) {
            this._append(this.unknown_index, class_id, -1, pos, this._findUnknownEnd(pos, length));
        }
    }

    var path_length = this._backtrack(start, length);

    // Do not keep a large work area for an exceptionally long sentence
    if (this.node_info.length > MAX_RETAINED_SIZE || this.end_head.length > MAX_RETAINED_SIZE) {
        this._allocateNodes(1024);
        this._allocatePositions(256);
    }
    return path_length;
};

/**
 * Get classes of characters
 */
ViterbiDecoder.prototype._classify = function (text, start, length) {
    var char_class = this.char_class;
    var category_map = this.category_map;
    this.has_pair = false;
    for (var i = 0; i < length; i++) {
        var code = text.charCodeAt(start + i);
        if (code < 0xD800 || code > 0xDFFF) {
            char_class[i] = category_map[code];
            continue;
        }
        // Characters out of BMP can not be defined by char.def
        char_class[i] = this.default_class;
        if (code <= 0xDBFF && i + 1 < length) {
            var low = text.charCodeAt(start + i + 1);
            if (low >= 0xDC00 && low <= 0xDFFF) {
                char_class[++i] = CONTINUATION;
                this.has_pair = true;
            }
        }
    }
};

/**
 * Get the end of the unknown word which starts at the position
 */
ViterbiDecoder.prototype._findUnknownEnd = function (pos, length) {
    var char_class = this.char_class;
    var class_id = char_class[pos];
    var end = pos + 1;
    if (this.is_grouping[class_id] === 0) {
        return end < length && char_class[end] === CONTINUATION ? end + 1 : end;
    }
    // Remember the run of characters in the same class, not to scan it from every position in it
    if (class_id !== this.run_class || this.run_end <= pos) {
        while (end < length && (char_class[end] === class_id || char_class[end] === CONTINUATION)) {
            end++;
        }
        this.run_class = class_id;
        this.run_end = end;
    }
    return this.run_end;
};

/**
 * Collect nodes which end at the position
 */
ViterbiDecoder.prototype._collectPrevious = function (pos) {
    var count = 0;
    if (pos === 0) {
        // BOS
        this.prev_node[0] = 0;
        this.prev_right[0] = 0;
        this.prev_total[0] = 0;
        count = 1;
    } else {
        var node_right = this.node_right;
        var node_total = this.node_total;
        var node_next = this.node_next;
        for (var node = this.end_head[pos]; node !== 0; node = node_next[node]) {
            if (count === this.prev_node.length) {
                this.prev_node = resize(this.prev_node, count * 2);
                this.prev_right = resize(this.prev_right, count * 2);
                this.prev_total = resize(this.prev_total, count * 2);
            }
            this.prev_node[count] = node;
            this.prev_right[count] = node_right[node];
            this.prev_total[count] = node_total[node];
            count++;
        }
    }
    this.prev_count = count;
};

/**
 * Append nodes for all words which have the same surface form, and connect them to the best previous nodes
 * @param {WordIndex} index
 * @param {number} key trie_id or class_id
 * @param {number} mask 0 for known words, -1 for unknown words
 * @param {number} pos Start of the words
 * @param {number} end End of the words
 */
ViterbiDecoder.prototype._append = function (index, key, mask, pos, end) {
    var at = index.find(key);
    if (at === 0) {
        return;
    }
    var data = index.data;
    var last = at + 3 * data[at];
    var node = this.node_count;
    if (node + data[at] > this.node_info.length) {
        this._growNodes(Math.max(this.node_info.length * 2, node + data[at]));
    }

    // This is the hottest loop, so fields are held in local variables
    var node_info = this.node_info;
    var node_start = this.node_start;
    var node_right = this.node_right;
    var node_prev = this.node_prev;
    var node_next = this.node_next;
    var node_total = this.node_total;
    var prev_node = this.prev_node;
    var prev_right = this.prev_right;
    var prev_total = this.prev_total;
    var prev_count = this.prev_count;
    var costs = this.costs;
    var right_size = this.right_size;

    if (this.end_head[end] === 0) {
        this.end_head[end] = node;
    } else {
        node_next[this.end_tail[end]] = node;
    }

    for (var i = at + 1; i <= last; i += 3, node++) {
        var row = (data[i + 1] & 0xFFFF) * right_size;  // left_id
        var best = 0;
        var best_total = Infinity;
        for (var k = 0; k < prev_count; k++) {
            var total = prev_total[k] + costs[row + prev_right[k]];
            if (total < best_total) {  // The former one wins if costs are the same
                best_total = total;
                best = k;
            }
        }
        node_info[node] = data[i] ^ mask;
        node_start[node] = pos;
        node_right[node] = data[i + 1] >>> 16;
        node_prev[node] = prev_node[best];
        node_next[node] = node + 1;
        node_total[node] = best_total + data[i + 2];
    }
    node_next[node - 1] = 0;
    this.end_tail[end] = node - 1;
    this.node_count = node;
};

/**
 * Follow the best path from EOS
 */
ViterbiDecoder.prototype._backtrack = function (start, length) {
    if (this.end_head[length] === 0) {
        return 0;
    }

    // left_id of EOS is 0
    this._collectPrevious(length);
    var tail = 0;
    var best_total = Infinity;
    for (var k = 0; k < this.prev_count; k++) {
        var total = this.prev_total[k] + this.costs[this.prev_right[k]];
        if (total < best_total) {
            best_total = total;
            tail = this.prev_node[k];
        }
    }

    var node;
    var count = 0;
    for (node = tail; node !== 0; node = this.node_prev[node]) {
        count++;
    }
    var i = count;
    for (node = tail; node !== 0; node = this.node_prev[node]) {
        i--;
        this.path_info[i] = this.node_info[node];
        this.path_start[i] = start + this.node_start[node];
    }
    return count;
};

module.exports = ViterbiDecoder;
