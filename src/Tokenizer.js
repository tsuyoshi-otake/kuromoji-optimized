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

var ViterbiBuilder = require("./viterbi/ViterbiBuilder");
var ViterbiDecoder = require("./viterbi/ViterbiDecoder");
var ViterbiSearcher = require("./viterbi/ViterbiSearcher");
var IpadicFormatter = require("./util/IpadicFormatter");
var ViterbiNode = require("./viterbi/ViterbiNode");
var NODE_TYPE = ViterbiNode.NODE_TYPE;

/**
 * Count characters, regarding a surrogate pair as one character
 */
function countCharacters(text, start, end) {
    var count = 0;
    for (var i = start; i < end; i++) {
        var code = text.charCodeAt(i);
        if (code >= 0xD800 && code <= 0xDBFF && i + 1 < end) {
            var low = text.charCodeAt(i + 1);
            if (low >= 0xDC00 && low <= 0xDFFF) {
                i++;
            }
        }
        count++;
    }
    return count;
}

/**
 * Tokenizer
 * @param {DynamicDictionaries} dic Dictionaries used by this tokenizer
 * @constructor
 */
function Tokenizer(dic) {
    this.token_info_dictionary = dic.token_info_dictionary;
    this.unknown_dictionary = dic.unknown_dictionary;
    this.viterbi_decoder = new ViterbiDecoder(dic);
    this.viterbi_builder = new ViterbiBuilder(dic, this.viterbi_decoder.matcher);  // for getLattice()
    this.viterbi_searcher = new ViterbiSearcher(dic.connection_costs);
    this.formatter = new IpadicFormatter();  // TODO Other dictionaries
}

/**
 * Split into sentence by punctuation
 * @param {string} input Input text
 * @returns {Array.<string>} Sentences end with punctuation
 */
Tokenizer.splitByPunctuation = function (input) {
    var sentences = [];
    var len = input.length;
    var start = 0;
    for (var i = 0; i < len; i++) {
        var ch = input.charCodeAt(i);
        // 、 = 0x3001, 。 = 0x3002
        if (ch === 0x3001 || ch === 0x3002) {
            sentences.push(input.substring(start, i + 1));
            start = i + 1;
        }
    }
    if (start < len) {
        sentences.push(input.substring(start));
    }
    return sentences;
};

/**
 * Tokenize text
 * @param {string} text Input text to analyze
 * @returns {Array} Tokens
 */
Tokenizer.prototype.tokenize = function (text) {
    var tokens = [];
    var position = 1;
    var start = 0;
    var length = text.length;
    // Same as splitByPunctuation(), without making substrings
    for (var i = 0; i < length; i++) {
        var ch = text.charCodeAt(i);
        if (ch === 0x3001 || ch === 0x3002) {
            position = this._tokenizeRange(text, start, i + 1, position, tokens);
            start = i + 1;
        }
    }
    this._tokenizeRange(text, start, length, position, tokens);
    return tokens;
};

/**
 * Tokenize a sentence, which is not split by punctuation
 * @param {string} sentence Sentence to analyze
 * @param {Array} [tokens] Tokens of preceding sentences. New tokens are added to it.
 * @returns {Array} Tokens
 */
Tokenizer.prototype.tokenizeForSentence = function (sentence, tokens) {
    if (tokens == null) {
        tokens = [];
    }
    var position = 1;
    if (tokens.length > 0) {
        var last = tokens[tokens.length - 1];
        position = last.word_position + countCharacters(last.surface_form, 0, last.surface_form.length);
    }
    this._tokenizeRange(sentence, 0, sentence.length, position, tokens);
    return tokens;
};

/**
 * @param {string} text
 * @param {number} start Start index of the sentence
 * @param {number} end End index of the sentence
 * @param {number} position word_position of the first token. A surrogate pair counts as one character.
 * @param {Array} tokens Tokens are added to it
 * @returns {number} word_position of the token next to the sentence
 */
Tokenizer.prototype._tokenizeRange = function (text, start, end, position, tokens) {
    var decoder = this.viterbi_decoder;
    var count = decoder.decode(text, start, end);
    var path_info = decoder.path_info;
    var path_start = decoder.path_start;
    var has_pair = decoder.has_pair;

    for (var i = 0; i < count; i++) {
        var info = path_info[i];
        var word_start = path_start[i];
        var word_end = i + 1 < count ? path_start[i + 1] : end;
        if (info >= 0) {
            tokens.push(this.formatter.formatEntry(info, position, NODE_TYPE.KNOWN,
                this.token_info_dictionary.getFeaturesArray(info)));
        } else {
            tokens.push(this.formatter.formatUnknownEntry(~info, position, NODE_TYPE.UNKNOWN,
                this.unknown_dictionary.getFeaturesArray(~info), text.substring(word_start, word_end)));
        }
        position += has_pair ? countCharacters(text, word_start, word_end) : word_end - word_start;
    }
    return position;
};

/**
 * Build word lattice, to see all candidates. tokenize() does not use this.
 * @param {string} text Input text to analyze
 * @returns {ViterbiLattice} Word lattice
 */
Tokenizer.prototype.getLattice = function (text) {
    return this.viterbi_builder.build(text);
};

module.exports = Tokenizer;
