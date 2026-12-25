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

var PROLONGED_SOUND_MARK = 0x30FC;  // ー
var UNBREAKABLE_LETTERS = characters.ALPHA | characters.GREEK | characters.CYRILLIC;

/**
 * SudachiInput holds a normalized sentence, and maps it to the original text.
 *
 * Words in the dictionary are in lower case and NFKC, so the text needs to be normalized in the same way.
 * All arrays are indexed by UTF-16 code units of the normalized sentence.
 * @constructor
 */
function SudachiInput() {
    this.category_map = characters.buildCategoryMap();
    this.normalized_characters = [];  // Cache for BMP. null: the character does not change.
    this.length = 0;
    this._allocate(256);
}

SudachiInput.prototype._allocate = function (size) {
    this.codes = new Uint16Array(size);
    // Index in the original text. Items from 0 to length are valid.
    this.origins = new Int32Array(size + 1);
    // 1 if the code unit is the beginning of a character in the original text
    this.is_boundary = new Uint8Array(size);
    this.categories = new Uint16Array(size);
    // 1 if a word can start with the character
    this.can_start = new Uint8Array(size);
    // 1 if an unknown word can start with the character
    this.can_start_unknown = new Uint8Array(size);
    // End of successive characters which have a category in common
    this.run_ends = new Int32Array(size);
};

SudachiInput.prototype._grow = function () {
    var codes = this.codes;
    var origins = this.origins;
    var is_boundary = this.is_boundary;
    this._allocate(codes.length * 2);
    this.codes.set(codes);
    this.origins.set(origins);
    this.is_boundary.set(is_boundary);
};

/**
 * Set a sentence
 * @param {string} text
 * @param {number} start Start index of the sentence in text
 * @param {number} end End index of the sentence in text
 */
SudachiInput.prototype.set = function (text, start, end) {
    this._normalize(text, start, end);
    this._classify();
};

SudachiInput.prototype._normalize = function (text, start, end) {
    var cache = this.normalized_characters;
    this.length = 0;
    for (var i = start; i < end;) {
        var origin = i;
        var code = text.charCodeAt(i++);
        var next = i < end ? text.charCodeAt(i) : 0;
        if (isVoicedSoundMark(next)) {
            var voiced = composeVoicedSound(code, next);
            if (voiced !== 0) {
                this._push(voiced, origin, 1);
                i++;
                continue;
            }
        }
        var normalized;
        if (code >= 0xD800 && code <= 0xDBFF && next >= 0xDC00 && next <= 0xDFFF) {
            normalized = normalizeCharacter(text.substring(origin, ++i));
        } else {
            normalized = cache[code];
            if (normalized === undefined) {
                normalized = normalizeCharacter(text.charAt(origin));
                normalized = cache[code] = normalized === text.charAt(origin) ? null : normalized;
            }
            if (normalized === null) {
                this._push(code, origin, 1);
                continue;
            }
        }
        for (var k = 0; k < normalized.length; k++) {
            this._push(normalized.charCodeAt(k), origin, k === 0 ? 1 : 0);
        }
    }
    this.origins[this.length] = end;
};

SudachiInput.prototype._push = function (code, origin, is_boundary) {
    var at = this.length;
    // Successive prolonged sound marks are regarded as one
    if (isProlongedSoundMark(code) && at > 0 && isProlongedSoundMark(this.codes[at - 1])) {
        this.codes[at - 1] = PROLONGED_SOUND_MARK;
        return;
    }
    if (at === this.codes.length) {
        this._grow();
    }
    this.codes[at] = code;
    this.origins[at] = origin;
    this.is_boundary[at] = is_boundary;
    this.length++;
};

/**
 * Get categories of characters, and find where words can start
 */
SudachiInput.prototype._classify = function () {
    var length = this.length;
    var codes = this.codes;
    var categories = this.categories;
    var can_start = this.can_start;
    var can_start_unknown = this.can_start_unknown;
    var preceding = 0;
    var is_joined = false;  // The preceding character is a joiner
    var i;

    this.all_categories = 0;
    for (i = 0; i < length; i++) {
        var code = codes[i];
        var category = this.category_map[code];
        var pair = 0;
        if (code >= 0xD800 && code <= 0xDBFF && i + 1 < length && codes[i + 1] >= 0xDC00 && codes[i + 1] <= 0xDFFF) {
            pair = codes[i + 1];
            category = characters.getSupplementaryCategory((code - 0xD800) * 0x400 + (pair - 0xDC00) + 0x10000);
        }

        // Do not start a word in the middle of successive letters
        can_start[i] = (category & preceding & UNBREAKABLE_LETTERS) === 0 ? this.is_boundary[i] : 0;
        can_start_unknown[i] = is_joined || (category & (characters.NO_START | characters.NO_START_NEXT)) !== 0 ?
            0 : can_start[i];
        is_joined = (category & characters.NO_START_NEXT) !== 0;
        preceding = category;
        categories[i] = category;
        this.all_categories |= category;
        if (pair !== 0) {
            i++;
            categories[i] = category;
            can_start[i] = 0;
            can_start_unknown[i] = 0;
            this.is_boundary[i] = 0;
        }
    }

    var run_ends = this.run_ends;
    for (i = 0; i < length;) {
        var end = i + 1;
        var common = categories[i] & characters.ALL;
        while (end < length && (common &= categories[end]) !== 0) {
            end++;
        }
        run_ends.fill(end, i, end);
        i = end;
    }
};

/**
 * @returns {number} Bits of categories to which all characters in the range belong
 */
SudachiInput.prototype.getCommonCategories = function (start, end) {
    var common = characters.ALL;
    for (var i = start; i < end; i++) {
        common &= this.categories[i];
    }
    return common;
};

/**
 * @returns {number} Number of characters, regarding a surrogate pair as one character
 */
SudachiInput.prototype.countCharacters = function (start, end) {
    var count = 0;
    for (var i = start; i < end; i++) {
        if (this.codes[i] < 0xDC00 || this.codes[i] > 0xDFFF) {
            count++;
        }
    }
    return count;
};

/**
 * @returns {string} Part of the normalized sentence
 */
SudachiInput.prototype.substring = function (start, end) {
    var string = "";
    for (var i = start; i < end; i += 4096) {
        string += String.fromCharCode.apply(null, this.codes.subarray(i, Math.min(i + 4096, end)));
    }
    return string;
};

function isProlongedSoundMark(code) {
    return code === PROLONGED_SOUND_MARK || code === 0x2D || code === 0x2053 || code === 0x301C || code === 0x3030;
}

function isVoicedSoundMark(code) {
    return code >= 0x3099 && code <= 0x309C || code === 0xFF9E || code === 0xFF9F;
}

/**
 * Compose kana and a voiced (or semi-voiced) sound mark which is a separate character
 * @returns {number} Composed character, or 0 if they can not be composed
 */
function composeVoicedSound(code, mark) {
    var is_half_width = code >= 0xFF73 && code <= 0xFF8E;
    if (is_half_width) {
        if (mark < 0xFF9E) {
            return 0;
        }
        code = String.fromCharCode(code).normalize("NFKC").charCodeAt(0);
    }
    // う, か to と, は to ほ
    var hiragana = code >= 0x30A1 ? code - 0x60 : code;
    if (hiragana !== 0x3046 && !(hiragana >= 0x304B && hiragana <= 0x3068) && !(hiragana >= 0x306F && hiragana <= 0x307B)) {
        return 0;
    }
    var is_semi_voiced = mark === 0x309A || mark === 0x309C || mark === 0xFF9F;
    var composed = String.fromCharCode(code, is_semi_voiced ? 0x309A : 0x3099).normalize("NFC");
    return composed.length === 1 ? composed.charCodeAt(0) : 0;
}

function normalizeCharacter(character) {
    var lower = character.toLowerCase();
    return characters.isNormalizationIgnored(lower.charCodeAt(0)) ? lower : lower.normalize("NFKC");
}

module.exports = SudachiInput;
