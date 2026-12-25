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

// Work area over this size is released after use
var MAX_RETAINED_SIZE = 1 << 18;

/**
 * LatticeDecoder finds the minimum cost path without building a lattice of objects.
 *
 * Nodes are in typed arrays which are reused for every sentence, and costs are settled while nodes are
 * appended from left to right. It does not know where words come from. Subclasses look up words and append them:
 *   _begin(length), then for each position which _isReachable(), _collectPrevious(pos) and _append(...),
 *   and finally _finish(start, length).
 *
 * @param {Int16Array} costs Connection costs. [left_id * right_size + right_id] -> cost
 * @param {number} right_size Number of right_id
 * @constructor
 */
function LatticeDecoder(costs, right_size) {
    this.costs = costs;
    this.right_size = right_size;

    this._allocateNodes(1024);
    this._allocatePositions(256);
    this._allocatePrevious(256);

    // Result: path_info[i] is token_info_id if it is not negative, otherwise ~token_info_id of unknown word.
    // path_start[i] is an index in text. The token ends where the next one starts.
    this.path_info = [];
    this.path_start = [];
}

function resize(array, size) {
    var resized = new array.constructor(size);
    resized.set(array);
    return resized;
}

// Nodes of the lattice. Index 0 is BOS.
LatticeDecoder.prototype._allocateNodes = function (size) {
    this.node_info = new Int32Array(size);  // token_info_id, or ~token_info_id of unknown word
    this.node_start = new Int32Array(size);
    this.node_right = new Int32Array(size);  // right_id
    this.node_prev = new Int32Array(size);  // The best previous node
    this.node_next = new Int32Array(size);  // The next node which ends at the same position (0: last)
    this.node_total = new Float64Array(size);  // Total cost. It goes over 32 bits if text is very long.
};

LatticeDecoder.prototype._growNodes = function (size) {
    this.node_info = resize(this.node_info, size);
    this.node_start = resize(this.node_start, size);
    this.node_right = resize(this.node_right, size);
    this.node_prev = resize(this.node_prev, size);
    this.node_next = resize(this.node_next, size);
    this.node_total = resize(this.node_total, size);
};

LatticeDecoder.prototype._allocatePositions = function (size) {
    this.end_head = new Int32Array(size);  // The first node which ends at the position (0: none)
    this.end_tail = new Int32Array(size);  // The last one
};

// Nodes which end at the current position
LatticeDecoder.prototype._allocatePrevious = function (size) {
    this.prev_node = new Int32Array(size);
    this.prev_right = new Int32Array(size);
    this.prev_total = new Float64Array(size);
    this.prev_count = 0;
};

/**
 * Prepare for a sentence
 * @param {number} length Length of the sentence
 */
LatticeDecoder.prototype._begin = function (length) {
    if (this.end_head.length <= length) {
        this._allocatePositions(Math.max(length + 1, this.end_head.length * 2));
    }
    this.end_head.fill(0, 0, length + 1);
    this.node_count = 1;
};

/**
 * @returns {boolean} false if no word ends at the position, so that no word can start there
 */
LatticeDecoder.prototype._isReachable = function (pos) {
    return pos === 0 || this.end_head[pos] !== 0;
};

/**
 * Collect nodes which end at the position
 */
LatticeDecoder.prototype._collectPrevious = function (pos) {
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
 * @param {Int32Array} data Packed words. See WordIndex.
 * @param {number} at Position in data where the number of words is. 0 if there is no word.
 * @param {number} mask 0 for known words, -1 for unknown words
 * @param {number} pos Start of the words
 * @param {number} end End of the words
 */
LatticeDecoder.prototype._append = function (data, at, mask, pos, end) {
    if (at === 0) {
        return;
    }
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
 * Settle the best path after all nodes are appended
 * @param {number} start Start index of the sentence in text
 * @param {number} length Length of the sentence
 * @returns {number} Number of tokens
 */
LatticeDecoder.prototype._finish = function (start, length) {
    var path_length = this._backtrack(start, length);

    // Do not keep a large work area for an exceptionally long sentence
    if (this.node_info.length > MAX_RETAINED_SIZE || this.end_head.length > MAX_RETAINED_SIZE) {
        this._allocateNodes(1024);
        this._allocatePositions(256);
    }
    return path_length;
};

/**
 * Find a word in the lattice of the last sentence
 * @param {number} pos Start of the word
 * @param {number} end End of the word
 * @returns {number|undefined} The best one of words which are exactly at the position, in the same form as path_info.
 *   undefined if there is none, or if the sentence was so long that its lattice was released.
 */
LatticeDecoder.prototype.findNode = function (pos, end) {
    var info;
    var best_total = Infinity;
    for (var node = this.end_head[end]; node !== 0; node = this.node_next[node]) {
        if (this.node_start[node] === pos && this.node_total[node] < best_total) {
            best_total = this.node_total[node];
            info = this.node_info[node];
        }
    }
    return info;
};

/**
 * Follow the best path from EOS
 */
LatticeDecoder.prototype._backtrack = function (start, length) {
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

module.exports = LatticeDecoder;
