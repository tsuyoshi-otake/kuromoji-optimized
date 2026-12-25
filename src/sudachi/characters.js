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

// Definitions of characters and unknown words, which are not in system.dic.
// Ported from char.def, unk.def and rewrite.def of Sudachi (Apache License 2.0, Works Applications Co., Ltd.)
// https://github.com/WorksApplications/sudachi.rs/tree/develop/resources

// A character may belong to two or more categories. Unknown words are made in this order.
var DEFAULT = 1;
var SPACE = 1 << 1;
var KANJI = 1 << 2;
var SYMBOL = 1 << 3;
var NUMERIC = 1 << 4;
var ALPHA = 1 << 5;
var HIRAGANA = 1 << 6;
var KATAKANA = 1 << 7;
var KANJINUMERIC = 1 << 8;
var GREEK = 1 << 9;
var CYRILLIC = 1 << 10;
var ALL = (1 << 11) - 1;
// Unknown word can not start with the character
var NO_START = 1 << 11;
// Unknown word can not start with the character, nor the next one
var NO_START_NEXT = 1 << 12;

var RANGES = [
    0x0009, 0x000B, SPACE, 0x000D, 0x000D, SPACE, 0x0020, 0x0020, SPACE,
    // ASCII and Latin
    0x0021, 0x002F, SYMBOL, 0x0030, 0x0039, NUMERIC, 0x003A, 0x0040, SYMBOL, 0x0041, 0x005A, ALPHA,
    0x005B, 0x0060, SYMBOL, 0x0061, 0x007A, ALPHA, 0x007B, 0x007E, SYMBOL, 0x00A1, 0x00BF, SYMBOL,
    0x00C0, 0x00D6, ALPHA, 0x00D7, 0x00D7, SYMBOL, 0x00D8, 0x00F6, ALPHA, 0x00F7, 0x00F7, SYMBOL,
    0x00F8, 0x0236, ALPHA, 0x1E00, 0x1EF9, ALPHA,
    // Cyrillic and Greek
    0x0400, 0x04F9, CYRILLIC, 0x0500, 0x050F, CYRILLIC, 0x0374, 0x03FB, GREEK,
    // Kana. Small letters and prolonged sound marks do not start an unknown word.
    0x3041, 0x309F, HIRAGANA, 0x309B, 0x309C, KATAKANA, 0x30A1, 0x30FA, KATAKANA, 0x30FC, 0x30FF, KATAKANA,
    0x31F0, 0x31FF, KATAKANA, 0xFF66, 0xFF9F, KATAKANA,
    0x30A1, 0x30A1, NO_START, 0x30A3, 0x30A3, NO_START, 0x30A5, 0x30A5, NO_START, 0x30A7, 0x30A7, NO_START,
    0x30A9, 0x30A9, NO_START, 0x30E3, 0x30E3, NO_START, 0x30E5, 0x30E5, NO_START, 0x30E7, 0x30E7, NO_START,
    0x30EE, 0x30EE, NO_START, 0x30FC, 0x30FE, NO_START,
    // Kanji
    0x2E80, 0x2EF3, KANJI, 0x2F00, 0x2FD5, KANJI, 0x3005, 0x3005, KANJI | NO_START, 0x3007, 0x3007, KANJI | KANJINUMERIC,
    0x3400, 0x4DB5, KANJI, 0x4E00, 0x9FFF, KANJI, 0xF900, 0xFA2D, KANJI, 0xFA30, 0xFA6A, KANJI,
    0x4E00, 0x4E00, KANJINUMERIC, 0x4E8C, 0x4E8C, KANJINUMERIC, 0x4E09, 0x4E09, KANJINUMERIC,  // 一二三
    0x56DB, 0x56DB, KANJINUMERIC, 0x4E94, 0x4E94, KANJINUMERIC, 0x516D, 0x516D, KANJINUMERIC,  // 四五六
    0x4E03, 0x4E03, KANJINUMERIC, 0x516B, 0x516B, KANJINUMERIC, 0x4E5D, 0x4E5D, KANJINUMERIC,  // 七八九
    0x5341, 0x5341, KANJINUMERIC, 0x767E, 0x767E, KANJINUMERIC, 0x5343, 0x5343, KANJINUMERIC,  // 十百千
    0x4E07, 0x4E07, KANJINUMERIC, 0x5104, 0x5104, KANJINUMERIC, 0x5146, 0x5146, KANJINUMERIC,  // 万億兆
    // Full width forms
    0xFF10, 0xFF19, NUMERIC, 0xFF21, 0xFF3A, ALPHA, 0xFF41, 0xFF5A, ALPHA, 0xFF01, 0xFF0F, SYMBOL,
    0xFF1A, 0xFF20, SYMBOL, 0xFF3B, 0xFF40, SYMBOL, 0xFF5B, 0xFF65, SYMBOL, 0xFFE0, 0xFFEF, SYMBOL,
    // Symbols
    0x2000, 0x206F, SYMBOL, 0x2070, 0x209F, NUMERIC, 0x20A0, 0x20CF, SYMBOL, 0x2100, 0x214F, SYMBOL,
    0x2150, 0x218F, NUMERIC, 0x2190, 0x23FF, SYMBOL, 0x2460, 0x24FF, SYMBOL, 0x2501, 0x26FE, SYMBOL,
    0x2700, 0x2BFF, SYMBOL, 0x3000, 0x303F, SYMBOL, 0x3200, 0x32FE, SYMBOL, 0x3300, 0x33FF, SYMBOL,
    0xFE30, 0xFE4F, SYMBOL, 0xFE50, 0xFE6B, SYMBOL,
    // Combining marks, variation selectors and joiners belong to the preceding word
    0x0300, 0x036F, ALL | NO_START, 0x1AB0, 0x1AFF, ALL | NO_START, 0x1DC0, 0x1DFF, ALL | NO_START,
    0x20D0, 0x20FF, ALL | NO_START, 0xFE00, 0xFE0F, ALL | NO_START, 0xFE20, 0xFE2F, ALL | NO_START,
    0x200C, 0x200D, ALL | NO_START_NEXT
];

/**
 * @returns {Uint16Array} UTF-16 code unit -> bits of categories
 */
function buildCategoryMap() {
    var map = new Uint16Array(0x10000);
    for (var i = 0; i < RANGES.length; i += 3) {
        for (var code = RANGES[i]; code <= RANGES[i + 1]; code++) {
            map[code] |= RANGES[i + 2];
        }
    }
    for (var c = 0; c < map.length; c++) {
        if (map[c] === 0) {
            map[c] = DEFAULT;
        }
    }
    return map;
}

/**
 * @param {number} code_point Code point out of BMP
 * @returns {number} Bits of categories
 */
function getSupplementaryCategory(code_point) {
    // Emoji modifiers (skin tone)
    return code_point >= 0x1F3FB && code_point <= 0x1F3FE ? ALL | NO_START : DEFAULT;
}

/**
 * Compatibility characters which are different words from normalized ones, such as Ⅲ, radicals and 﨑
 * @returns {boolean} true if the character should not be normalized
 */
function isNormalizationIgnored(code) {
    return code >= 0x2160 && code <= 0x217F || code >= 0x2E80 && code <= 0x2FD5 ||
        code === 0x309B || code === 0x309C || code >= 0xF900 && code <= 0xFAD9;
}

var NOUN = "名詞,普通名詞,一般,*,*,*";
var NOUN_VERBAL = "名詞,普通名詞,サ変可能,*,*,*";
var PROPER = "名詞,固有名詞,一般,*,*,*";
var PERSON = "名詞,固有名詞,人名,一般,*,*";
var PLACE = "名詞,固有名詞,地名,一般,*,*";
var INTERJECTION = "感動詞,一般,*,*,*,*";
var NUMERAL = "名詞,数詞,*,*,*,*";
var SYMBOL_POS = "補助記号,一般,*,*,*,*";

/**
 * Behavior for unknown words of each category.
 * invoke: make unknown words even if there are known words
 * group: make a word of all successive characters in the same category
 * length: make words from 1 to this number of characters
 * words: [left_id and right_id, cost, part of speech]
 */
var UNKNOWN_WORDS = [
    { category: DEFAULT, invoke: false, group: true, length: 0, words: [[5968, 3857, SYMBOL_POS]] },
    { category: SPACE, invoke: false, group: true, length: 0, words: [[5966, 6056, "空白,*,*,*,*,*"]] },
    { category: KANJI, invoke: false, group: false, length: 2, words: [
        [5139, 14657, NOUN], [5129, 17308, NOUN_VERBAL], [4785, 18181, PROPER], [4787, 18086, PERSON], [4791, 19198, PLACE]] },
    { category: SYMBOL, invoke: true, group: true, length: 0, words: [[5129, 17094, NOUN_VERBAL]] },
    { category: NUMERIC, invoke: true, group: true, length: 0, words: [[4794, 12450, NUMERAL]] },
    { category: ALPHA, invoke: true, group: true, length: 0, words: [
        [5139, 11633, NOUN], [4785, 13620, PROPER], [4787, 14228, PERSON], [4791, 15793, PLACE], [5687, 15246, INTERJECTION]] },
    { category: HIRAGANA, invoke: false, group: true, length: 2, words: [
        [5139, 16012, NOUN], [5129, 20012, NOUN_VERBAL], [4785, 18282, PROPER], [4787, 18269, PERSON],
        [4791, 20474, PLACE], [5687, 17786, INTERJECTION]] },
    { category: KATAKANA, invoke: true, group: true, length: 2, words: [
        [5139, 10980, NOUN], [5129, 14802, NOUN_VERBAL], [4785, 13451, PROPER], [4787, 13759, PERSON],
        [4791, 14554, PLACE], [5687, 15272, INTERJECTION]] },
    { category: KANJINUMERIC, invoke: false, group: true, length: 0, words: [[4794, 14170, NUMERAL]] },
    { category: GREEK, invoke: true, group: true, length: 0, words: [
        [5139, 11051, NOUN], [4785, 13353, PROPER], [4787, 13671, PERSON], [4791, 14862, PLACE]] },
    { category: CYRILLIC, invoke: true, group: true, length: 0, words: [
        [5139, 11140, NOUN], [4785, 13174, PROPER], [4787, 13495, PERSON], [4791, 14700, PLACE]] }
];

// Used where no word can be made by the rules above
var FALLBACK_WORD = [5968, 3857, SYMBOL_POS];

/**
 * @returns {Array.<number>} Connection IDs of unknown words
 */
function getConnectionIds() {
    return UNKNOWN_WORDS.reduce(function (words, rule) {
        return words.concat(rule.words);
    }, [FALLBACK_WORD]).map(function (word) {
        return word[0];
    });
}

module.exports = {
    NUMERIC: NUMERIC,
    ALPHA: ALPHA,
    KATAKANA: KATAKANA,
    KANJINUMERIC: KANJINUMERIC,
    GREEK: GREEK,
    CYRILLIC: CYRILLIC,
    ALL: ALL,
    NO_START: NO_START,
    NO_START_NEXT: NO_START_NEXT,
    UNKNOWN_WORDS: UNKNOWN_WORDS,
    FALLBACK_WORD: FALLBACK_WORD,
    NOUN: NOUN,
    NUMERAL: NUMERAL,
    buildCategoryMap: buildCategoryMap,
    getSupplementaryCategory: getSupplementaryCategory,
    isNormalizationIgnored: isNormalizationIgnored,
    getConnectionIds: getConnectionIds
};
