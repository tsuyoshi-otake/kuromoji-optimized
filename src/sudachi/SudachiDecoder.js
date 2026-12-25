/*
 * Copyright 2026 kuromoji-optimized contributors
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

var LatticeDecoder = require("../viterbi/LatticeDecoder");
var SudachiMatcher = require("./SudachiMatcher");
var SudachiDictionary = require("./SudachiDictionary");
var characters = require("./characters");
var LAST_WORD = SudachiDictionary.LAST_WORD;

/**
 * SudachiDecoder finds the minimum cost path with a dictionary of Sudachi
 * @param {SudachiDictionary} dictionary
 * @constructor
 */
function SudachiDecoder(dictionary) {
    var connections = dictionary.connections;
    LatticeDecoder.call(this, connections.costs, connections.right_size);
    this.dictionary = dictionary;
    this.matcher = new SudachiMatcher(dictionary.trie);
    this.same_words = new Int32Array(2 + 3 * 64);  // Work area. See _appendWords.

    // Packed unknown words, in the form of _append()
    var packed = [0];
    this.unknown_pos_ids = [];  // Unknown word ID -> index of part of speech
    this.unknown_costs = [];  // Unknown word ID -> cost
    var pack = function (words) {
        var at = packed.length;
        packed.push(words.length);
        words.forEach(function (word) {
            packed.push(this.unknown_pos_ids.length, connections.getConnection(word[0], word[0]), word[1]);
            this.unknown_pos_ids.push(dictionary.findPosId(word[2]));
            this.unknown_costs.push(word[1]);
        }, this);
        return at;
    }.bind(this);
    this.unknown_rules = characters.UNKNOWN_WORDS.map(function (rule) {
        return { category: rule.category, invoke: rule.invoke, group: rule.group, length: rule.length, at: pack(rule.words) };
    });
    this.fallback_at = pack([characters.FALLBACK_WORD]);
    this.unknown_words = new Int32Array(packed);
}

SudachiDecoder.prototype = Object.create(LatticeDecoder.prototype);

/**
 * Find the best path for a sentence. The path is stored in path_info and path_start.
 * @param {SudachiInput} input
 * @returns {number} Number of words
 */
SudachiDecoder.prototype.decode = function (input) {
    var length = input.length;
    if (length === 0) {
        return 0;
    }
    this._begin(length);

    var matcher = this.matcher;
    var can_start = input.can_start;

    for (var pos = 0; pos < length; pos++) {
        if (!this._isReachable(pos)) {
            continue;
        }
        this._collectPrevious(pos);

        var has_words = false;
        var count = matcher.search(input.codes, pos, length);
        for (var i = 0; i < count; i++) {
            var end = matcher.ends[i];
            if (end === length || can_start[end] === 1) {
                this._appendWords(matcher.values[i], pos, end);
                has_words = true;
            }
        }
        var has_unknown_words = input.can_start_unknown[pos] === 1 && this._appendUnknownWords(input, pos, has_words);
        if (!has_words && !has_unknown_words) {
            // Extend to where the next word can start, so that the path never breaks
            var next = pos + 1;
            while (next < length && can_start[next] === 0) {
                next++;
            }
            this._append(this.unknown_words, this.fallback_at, -1, pos, next);
        }
    }
    return this._finish(0, length);
};

/**
 * @param {number} info Value of path_info
 * @returns {number} Index of part of speech
 */
SudachiDecoder.prototype.getPosId = function (info) {
    return info >= 0 ? this.dictionary.getPosId(info) : this.unknown_pos_ids[~info];
};

/**
 * Find a word in the lattice of the last sentence
 * @param {number} pos Start of the word
 * @param {number} end End of the word
 * @returns {number|undefined} The word of the lowest cost of its own, in the same form as path_info. Connections are
 *   not considered, as in Sudachi, so that a word in the dictionary is likely to be chosen (オススメ).
 *   undefined if there is no word exactly at the position, or if the sentence was so long that its lattice was released.
 */
SudachiDecoder.prototype.findNode = function (pos, end) {
    var found;
    var lowest = Infinity;
    if (end >= this.end_head.length) {
        return found;  // The lattice was released
    }
    for (var node = this.end_head[end]; node !== 0; node = this.node_next[node]) {
        if (this.node_start[node] !== pos) {
            continue;
        }
        var info = this.node_info[node];
        var cost = info >= 0 ? this.dictionary.word_costs[info] : this.unknown_costs[~info];
        if (cost < lowest) {
            lowest = cost;
            found = info;
        }
    }
    return found;
};

/**
 * Append all words of a surface form
 * @param {number} word_id The first word
 * @param {number} pos Start of the words
 * @param {number} end End of the words
 */
SudachiDecoder.prototype._appendWords = function (word_id, pos, end) {
    var kinds = this.dictionary.word_kinds;
    var costs = this.dictionary.word_costs;
    var connections = this.dictionary.kind_connections;
    var same_words = this.same_words;
    var at = 1;  // 0 means that there is no word in _append()
    var kind;
    do {
        if (at + 3 >= same_words.length) {
            this.same_words = new Int32Array(same_words.length * 2);
            this.same_words.set(same_words);
            same_words = this.same_words;
        }
        kind = kinds[word_id];
        same_words[at + 1] = word_id;
        same_words[at + 2] = connections[kind & ~LAST_WORD];
        same_words[at + 3] = costs[word_id];
        at += 3;
        word_id++;
    } while (kind < LAST_WORD);
    same_words[1] = (at - 1) / 3;
    this._append(same_words, 1, 0, pos, end);
};

/**
 * Look up the dictionary
 * @param {string} surface_form Normalized surface form
 * @returns {Array.<Object>} All words of the surface form
 */
SudachiDecoder.prototype.findWords = function (surface_form) {
    var codes = Uint16Array.from(surface_form, function (ch) {
        return ch.charCodeAt(0);
    });
    var words = [];
    var last = this.matcher.search(codes, 0, codes.length) - 1;
    if (last < 0 || this.matcher.ends[last] !== codes.length) {
        return words;
    }
    var dictionary = this.dictionary;
    var word_id = this.matcher.values[last];
    do {
        words.push({
            word_id: word_id,
            kind: dictionary.word_kinds[word_id] & ~LAST_WORD,
            reading: dictionary.getReading(word_id)
        });
    } while (dictionary.word_kinds[word_id++] < LAST_WORD);
    return words;
};

/**
 * @returns {boolean} true if any words are appended
 */
SudachiDecoder.prototype._appendUnknownWords = function (input, pos, has_words) {
    var is_boundary = input.is_boundary;
    var category = input.categories[pos];
    var run_end = input.run_ends[pos];
    var is_appended = false;
    for (var i = 0; i < this.unknown_rules.length; i++) {
        var rule = this.unknown_rules[i];
        if ((category & rule.category) === 0 || has_words && !rule.invoke) {
            continue;
        }
        if (rule.group && (run_end === input.length || is_boundary[run_end] === 1)) {
            this._append(this.unknown_words, rule.at, -1, pos, run_end);
            is_appended = true;
        }
        // The word of the whole run is already made if characters are grouped
        var limit = rule.group ? run_end - 1 : run_end;
        var end = pos;
        for (var length = 1; length <= rule.length; length++) {
            end++;
            while (end < input.length && is_boundary[end] === 0) {
                end++;
            }
            if (end > limit) {
                break;
            }
            this._append(this.unknown_words, rule.at, -1, pos, end);
            is_appended = true;
        }
    }
    return is_appended;
};

module.exports = SudachiDecoder;
