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

var ViterbiNode = require("./ViterbiNode");
var NODE_TYPE = ViterbiNode.NODE_TYPE;
var ViterbiLattice = require("./ViterbiLattice");
var PrefixMatcher = require("../dict/PrefixMatcher");
var SurrogateAwareString = require("../util/SurrogateAwareString");

/**
 * ViterbiBuilder builds word lattice (ViterbiLattice), which holds all candidates as objects.
 * Tokenizer#tokenize uses ViterbiDecoder instead.
 * @param {DynamicDictionaries} dic dictionary
 * @param {PrefixMatcher} [matcher] PrefixMatcher to share, if it already exists
 * @constructor
 */
function ViterbiBuilder(dic, matcher) {
    this.matcher = matcher || new PrefixMatcher(dic.trie);
    this.unknown_dictionary = dic.unknown_dictionary;
    this.known_index = dic.token_info_dictionary.getWordIndex();
    this.unknown_index = dic.unknown_dictionary.getWordIndex();
}

/**
 * Build word lattice
 * @param {string} sentence_str Input text
 * @returns {ViterbiLattice} Word lattice
 */
ViterbiBuilder.prototype.build = function (sentence_str) {
    var lattice = new ViterbiLattice();
    var sentence = new SurrogateAwareString(sentence_str);
    var matcher = this.matcher;

    var start = 0;  // Index of UTF-16 code unit, while pos counts a surrogate pair as one character
    for (var pos = 0; pos < sentence.length; pos++) {
        var head_char = sentence.charAt(pos);

        var count = matcher.search(sentence_str, start, sentence_str.length);
        for (var n = 0; n < count; n++) {
            var key = sentence_str.substring(start, matcher.ends[n]);
            this._append(lattice, this.known_index, matcher.trie_ids[n], pos, key, NODE_TYPE.KNOWN);
        }

        // Unknown word processing
        var head_char_class = this.unknown_dictionary.lookup(head_char);
        if (count === 0 || head_char_class.is_always_invoke) {
            var end = start + head_char.length;
            if (head_char_class.is_grouping) {
                for (var k = pos + 1; k < sentence.length; k++) {
                    var next_char = sentence.charAt(k);
                    if (head_char_class.class_id !== this.unknown_dictionary.lookup(next_char).class_id) {
                        break;
                    }
                    end += next_char.length;
                }
            }
            this._append(lattice, this.unknown_index, head_char_class.class_id, pos,
                sentence_str.substring(start, end), NODE_TYPE.UNKNOWN);
        }
        start += head_char.length;
    }
    lattice.appendEos();

    return lattice;
};

/**
 * Append nodes for all words which have the same surface form
 */
ViterbiBuilder.prototype._append = function (lattice, index, key, pos, surface_form, type) {
    var at = index.find(key);
    if (at === 0) {
        return;
    }
    var data = index.data;
    var length = new SurrogateAwareString(surface_form).length;
    for (var i = at + 1, last = at + 3 * data[at]; i <= last; i += 3) {
        var left_id = data[i + 1] & 0xFFFF;
        var right_id = data[i + 1] >>> 16;
        lattice.append(new ViterbiNode(data[i], data[i + 2], pos + 1, length, type, left_id, right_id, surface_form));
    }
};

module.exports = ViterbiBuilder;
