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

var characters = require("./characters");
var NumericParser = require("./NumericParser");

var COMMA = 0x2C;
var POINT = 0x2E;

// Katakana words shorter than this are joined with adjacent katakana
var MIN_KATAKANA_LENGTH = 3;

/**
 * Word in the path
 * @param {number} word_id word_id of a known word, or ~id of an unknown word
 * @param {number} start Start index in the normalized sentence
 * @param {number} end
 * @param {number} pos_id
 * @param {string} [normalized_form] Set if the word is made by joining words
 * @constructor
 */
function PathWord(word_id, start, end, pos_id, normalized_form) {
    this.word_id = word_id;
    this.start = start;
    this.end = end;
    this.pos_id = pos_id;
    this.normalized_form = normalized_form;
}

PathWord.prototype.isJoined = function () {
    return this.normalized_form !== undefined;
};

PathWord.prototype.isKnown = function () {
    return this.word_id >= 0 && !this.isJoined();
};

/**
 * PathRewriter corrects the best path: numbers and unknown katakana words are joined, and
 * compound words are split into shorter units
 * @param {SudachiDictionary} dictionary
 * @param {SudachiDecoder} decoder It has the lattice of the sentence when rewrite() is called
 * @param {string} mode "A", "B" or "C" (no split)
 * @constructor
 */
function PathRewriter(dictionary, decoder, mode) {
    this.dictionary = dictionary;
    this.decoder = decoder;
    this.mode = mode;
    this.numeral_pos_id = dictionary.findPosId(characters.NUMERAL);
    this.noun_pos_id = dictionary.findPosId(characters.NOUN);
    this.numeric_parser = new NumericParser();
}

/**
 * @param {SudachiInput} input
 * @param {Array.<PathWord>} path
 * @returns {Array.<PathWord>}
 */
PathRewriter.prototype.rewrite = function (input, path) {
    if ((input.all_categories & (characters.NUMERIC | characters.KANJINUMERIC)) !== 0) {
        this._joinNumbers(input, path);
    }
    if ((input.all_categories & characters.KATAKANA) !== 0) {
        this._joinKatakana(input, path);
    }
    return this.mode === "C" ? path : this._split(input, path);
};

function join(path, begin, end, pos_id, normalized_form) {
    var joined = new PathWord(path[begin].word_id, path[begin].start, path[end - 1].end, pos_id, normalized_form);
    path.splice(begin, end - begin, joined);
}

PathRewriter.prototype._getNormalizedForm = function (input, word) {
    return word.word_id >= 0 ? this.dictionary.getNormalizedForm(word.word_id) : input.substring(word.start, word.end);
};

PathRewriter.prototype._joinNumbers = function (input, path) {
    var parser = this.numeric_parser;
    var begin = -1;
    // A comma and a point are regarded as symbols, after the number turned out to be wrong because of it
    var is_comma_numeric = true;
    var is_point_numeric = true;

    for (var i = 0; i < path.length; i++) {
        var categories = input.getCommonCategories(path[i].start, path[i].end);
        var symbol = path[i].end - path[i].start === 1 ? input.codes[path[i].start] : 0;
        if ((categories & (characters.NUMERIC | characters.KANJINUMERIC)) !== 0 ||
            is_point_numeric && symbol === POINT || is_comma_numeric && symbol === COMMA) {
            if (begin < 0) {
                parser.clear();
                begin = i;
            }
            var form = this._getNormalizedForm(input, path[i]);
            for (var k = 0; k < form.length; k++) {
                if (!parser.append(form.charAt(k))) {
                    if (parser.error === ",") {
                        is_comma_numeric = false;
                        i = begin - 1;
                    } else if (parser.error === ".") {
                        is_point_numeric = false;
                        i = begin - 1;
                    }
                    begin = -1;
                    break;
                }
            }
            continue;
        }
        if (begin >= 0) {
            i = this._joinNumber(input, path, begin, i);
            begin = -1;
        }
        if (symbol !== COMMA) {
            is_comma_numeric = true;
        }
        if (symbol !== POINT) {
            is_point_numeric = true;
        }
    }
    if (begin >= 0) {
        this._joinNumber(input, path, begin, path.length);
    }
};

/**
 * @returns {number} Index of the word to skip, after which numbers are searched
 */
PathRewriter.prototype._joinNumber = function (input, path, begin, end) {
    var parser = this.numeric_parser;
    var last = end;
    if (!parser.done()) {
        // The last comma or point is not a part of the number
        if (parser.error === null || this._getNormalizedForm(input, path[end - 1]) !== parser.error) {
            return end;
        }
        last = end - 1;
    }
    var normalized_form = parser.getNormalized();
    if (path[begin].pos_id === this.numeral_pos_id &&
        (last - begin > 1 || normalized_form !== this._getNormalizedForm(input, path[begin]))) {
        join(path, begin, last, this.numeral_pos_id, normalized_form);
    }
    // If it is not joined, the rest may be another number
    return begin + 1 + (end - last);
};

PathRewriter.prototype._joinKatakana = function (input, path) {
    function isKatakana(word) {
        return (input.getCommonCategories(word.start, word.end) & characters.KATAKANA) !== 0;
    }

    for (var i = 0; i < path.length; i++) {
        var word = path[i];
        if (!isKatakana(word) || word.isKnown() && input.countCharacters(word.start, word.end) >= MIN_KATAKANA_LENGTH) {
            continue;
        }
        var begin = i;
        while (begin > 0 && isKatakana(path[begin - 1])) {
            begin--;
        }
        var end = i + 1;
        while (end < path.length && isKatakana(path[end])) {
            end++;
        }
        while (begin < end && input.can_start_unknown[path[begin].start] === 0) {
            begin++;
        }
        if (end - begin > 1) {
            this._joinUnknownWord(input, path, begin, end);
            i = begin + 1;
        }
    }
};

/**
 * Join words into the word in the lattice, or into a new noun if there is no such word
 */
PathRewriter.prototype._joinUnknownWord = function (input, path, begin, end) {
    var start = path[begin].start;
    var last = path[end - 1].end;
    var info = this.decoder.findNode(start, last);
    if (info === undefined) {
        join(path, begin, end, this.noun_pos_id, input.substring(start, last));
    } else {
        path.splice(begin, end - begin, new PathWord(info, start, last, this.decoder.getPosId(info)));
    }
};

PathRewriter.prototype._split = function (input, path) {
    var words = [];
    for (var i = 0; i < path.length; i++) {
        if (!path[i].isKnown() || !this._splitWord(input, path[i], words)) {
            words.push(path[i]);
        }
    }
    return words;
};

/**
 * @returns {boolean} false if the word can not be split
 */
PathRewriter.prototype._splitWord = function (input, word, words) {
    var units = this.dictionary.getUnits(word.word_id, this.mode);
    var count = words.length;
    var start = word.start;
    for (var i = 0; i < units.length; i++) {
        var end = skipBytes(input.codes, start, units[i].bytes);
        if (i === units.length - 1) {
            end = word.end;
        } else if (end >= word.end || input.is_boundary[end] === 0) {
            // It is in the middle of a character of the original text, such as ㍿
            words.length = count;
            return false;
        }
        var word_id = units[i].word_id;
        words.push(new PathWord(word_id, start, end, this.dictionary.getPosId(word_id)));
        start = end;
    }
    return units.length > 0;
};

/**
 * @returns {number} Index after the number of bytes in UTF-8
 */
function skipBytes(codes, at, bytes) {
    while (bytes > 0) {
        var code = codes[at++];
        // Each half of a surrogate pair is 2 bytes
        bytes -= code < 0x80 ? 1 : code < 0x800 || code >= 0xD800 && code <= 0xDFFF ? 2 : 3;
    }
    return at;
}

PathRewriter.PathWord = PathWord;

module.exports = PathRewriter;
