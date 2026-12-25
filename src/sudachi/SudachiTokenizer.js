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

var SudachiInput = require("./SudachiInput");
var SudachiDecoder = require("./SudachiDecoder");
var PathRewriter = require("./PathRewriter");
var readNumber = require("./readNumber");
var readDay = require("./readDay");
var PathWord = PathRewriter.PathWord;

// Longer text is analyzed in parts to save memory
var MAX_PART_LENGTH = 4096;

// The dictionary prefers formal readings of these words. Use everyday ones, which are the same as IPADIC.
// [surface form, reading in the dictionary, preferred reading]
var PREFERRED_READINGS = [
    ["私", "ワタクシ", "ワタシ"],
    ["明日", "アス", "アシタ"]
];

var INTEGER_OR_DECIMAL = /^[0-9]+(\.[0-9]+)?$/;

// Bound of the cache of words
var MAX_CACHED_WORDS = 65536;

/**
 * Tokenizer for a dictionary of Sudachi. Its tokens have the same properties as Tokenizer, and normalized_form.
 * @param {SudachiDictionary} dictionary
 * @param {string} split_mode "A" (short units), "B" (middle) or "C" (named entities)
 * @constructor
 */
function SudachiTokenizer(dictionary, split_mode) {
    this.dictionary = dictionary;
    this.input = new SudachiInput();
    this.decoder = new SudachiDecoder(dictionary);
    this.rewriter = new PathRewriter(dictionary, this.decoder, split_mode);
    this.cache = new Map();  // word_id -> strings of the word
    this.preferred_words = findPreferredWords(this.decoder);  // word_id -> word_id of the preferred reading
}

/**
 * Only a word of the same kind (part of speech and connection) is replaced, so it has no influence on other words
 */
function findPreferredWords(decoder) {
    var preferred_words = new Map();
    PREFERRED_READINGS.forEach(function (item) {
        var words = decoder.findWords(item[0]);
        words.forEach(function (from) {
            words.forEach(function (to) {
                if (from.reading === item[1] && to.reading === item[2] && from.kind === to.kind) {
                    preferred_words.set(from.word_id, to.word_id);
                }
            });
        });
    });
    return preferred_words;
}

/**
 * Tokenize text
 * @param {string} text Input text to analyze
 * @returns {Array} Tokens
 */
SudachiTokenizer.prototype.tokenize = function (text) {
    var tokens = [];
    var position = 1;
    for (var start = 0; start < text.length;) {
        var end = findPartEnd(text, start);
        position = this._tokenizeRange(text, start, end, position, tokens);
        start = end;
    }
    return tokens;
};

/**
 * Long text is divided after a newline or 。, where there is little influence on the result
 */
function findPartEnd(text, start) {
    var limit = start + MAX_PART_LENGTH;
    if (text.length <= limit) {
        return text.length;
    }
    var end = text.lastIndexOf("\n", limit - 1) + 1;
    if (end <= start) {
        end = text.lastIndexOf("。", limit - 1) + 1;
    }
    if (end <= start) {
        end = limit + text.substring(limit).search(/[\n。]/) + 1;
        end = end === limit ? text.length : end;
    }
    // Successive spaces are a word
    while (end < text.length && /\s/.test(text.charAt(end))) {
        end++;
    }
    return end;
}

SudachiTokenizer.prototype._tokenizeRange = function (text, start, end, position, tokens) {
    var input = this.input;
    var decoder = this.decoder;
    input.set(text, start, end);
    var count = decoder.decode(input);

    var path = [];
    for (var i = 0; i < count; i++) {
        var info = decoder.path_info[i];
        path.push(new PathWord(info, decoder.path_start[i], i + 1 < count ? decoder.path_start[i + 1] : input.length,
            decoder.getPosId(info)));
    }
    path = this.rewriter.rewrite(input, path);

    var first = tokens.length;
    for (var k = 0; k < path.length; k++) {
        var word = path[k];
        var surface_form = text.substring(input.origins[word.start], input.origins[word.end]);
        tokens.push(this._format(word, surface_form, position));
        position += countCharacters(surface_form);
    }
    correctDayReadings(tokens, first);
    return position;
};

SudachiTokenizer.prototype._getStrings = function (word_id) {
    var strings = this.cache.get(word_id);
    if (strings === undefined) {
        if (this.cache.size >= MAX_CACHED_WORDS) {
            this.cache.clear();
        }
        strings = {
            basic_form: this.dictionary.getBasicForm(word_id),
            normalized_form: this.dictionary.getNormalizedForm(word_id),
            reading: this.dictionary.getReading(word_id)
        };
        this.cache.set(word_id, strings);
    }
    return strings;
};

/**
 * Get strings of a word which is not in the dictionary
 */
SudachiTokenizer.prototype._makeStrings = function (word, surface_form) {
    var normalized_form = word.isJoined() ? word.normalized_form : this.input.substring(word.start, word.end);
    return {
        basic_form: surface_form,
        normalized_form: normalized_form,
        reading: INTEGER_OR_DECIMAL.test(normalized_form) ? readNumber(normalized_form) : undefined
    };
};

SudachiTokenizer.prototype._format = function (word, surface_form, position) {
    var is_known = word.isKnown();
    var preferred_id = is_known ? this.preferred_words.get(word.word_id) : undefined;
    var word_id = preferred_id === undefined ? word.word_id : preferred_id;
    var strings = is_known ? this._getStrings(word_id) : this._makeStrings(word, surface_form);
    var pos = this.dictionary.parts_of_speech[word.pos_id];
    return {
        word_id: is_known ? word_id : word.isJoined() ? -1 : ~word_id,
        word_type: is_known ? "KNOWN" : "UNKNOWN",
        word_position: position,
        surface_form: surface_form,
        pos: pos[0],
        pos_detail_1: pos[1],
        pos_detail_2: pos[2],
        pos_detail_3: pos[3],
        conjugated_type: pos[4],
        conjugated_form: pos[5],
        basic_form: strings.basic_form,
        reading: strings.reading,
        pronunciation: undefined,  // Not in the dictionary
        normalized_form: strings.normalized_form
    };
};

/**
 * Readings of a number and 日 after it depend on each other, but those in the dictionary are chosen separately by costs,
 * such as ニ/ニチ for 2日 and ニジュウナナ/カ for 27日. Only readings are corrected here.
 * @param {Array} tokens
 * @param {number} first Index of the first token to correct
 */
function correctDayReadings(tokens, first) {
    for (var i = first + 1; i < tokens.length; i++) {
        var form = tokens[i].normalized_form;
        if (form !== "日" && form !== "日間") {
            continue;
        }
        var suffix = form === "日" ? "" : "カン";
        var number = tokens[i - 1];
        if (number.pos_detail_1 !== "数詞" || !INTEGER_OR_DECIMAL.test(number.normalized_form) ||
            tokens[i].reading !== "ニチ" + suffix && tokens[i].reading !== "カ" + suffix) {
            continue;
        }
        var is_ordinal = i - 1 > first && tokens[i - 2].surface_form === "第";  // 第2日 is ダイニニチ
        var readings = is_ordinal ? [readNumber(number.normalized_form), "ニチ"] : readDay(number.normalized_form);
        number.reading = readings[0];
        tokens[i].reading = readings[1] + suffix;
    }
}

/**
 * Count characters, regarding a surrogate pair as one character
 */
function countCharacters(string) {
    var count = string.length;
    for (var i = 1; i < string.length; i++) {
        var code = string.charCodeAt(i);
        var preceding = string.charCodeAt(i - 1);
        if (code >= 0xDC00 && code <= 0xDFFF && preceding >= 0xD800 && preceding <= 0xDBFF) {
            count--;
        }
    }
    return count;
}

module.exports = SudachiTokenizer;
