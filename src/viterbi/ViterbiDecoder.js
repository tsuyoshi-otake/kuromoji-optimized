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
var LatticeDecoder = require("./LatticeDecoder");

// Class of the latter half of a surrogate pair
var CONTINUATION = 255;

/**
 * ViterbiDecoder finds the minimum cost path with a dictionary of MeCab format.
 * It gives the same result as ViterbiBuilder + ViterbiSearcher.
 *
 * @param {DynamicDictionaries} dic
 * @constructor
 */
function ViterbiDecoder(dic) {
    LatticeDecoder.call(this, transpose(dic.connection_costs), dic.connection_costs.forward_dimension);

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
    this.has_pair = false;
}

ViterbiDecoder.prototype = Object.create(LatticeDecoder.prototype);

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

ViterbiDecoder.prototype._allocatePositions = function (size) {
    LatticeDecoder.prototype._allocatePositions.call(this, size);
    this.char_class = new Uint8Array(size);
};

/**
 * Find the best path for a sentence. The path is stored in path_info and path_start.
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
    this._begin(length);
    this._classify(text, start, length);

    var matcher = this.matcher;
    var char_class = this.char_class;
    var known_index = this.known_index;
    var unknown_index = this.unknown_index;

    this.run_class = -1;
    this.run_end = 0;

    for (var pos = 0; pos < length; pos++) {
        if (!this._isReachable(pos)) {
            continue;
        }
        this._collectPrevious(pos);

        var count = matcher.search(text, start + pos, end);
        for (var i = 0; i < count; i++) {
            this._append(known_index.data, known_index.find(matcher.trie_ids[i]), 0, pos, matcher.ends[i] - start);
        }

        // Unknown word processing
        var class_id = char_class[pos];
        if (count === 0 || this.is_always_invoke[class_id] === 1) {
            this._append(unknown_index.data, unknown_index.find(class_id), -1, pos, this._findUnknownEnd(pos, length));
        }
    }
    return this._finish(start, length);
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

module.exports = ViterbiDecoder;
