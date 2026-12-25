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

var readNumber = require("./readNumber");

// Counters by how the end of a number changes before them. Keys are normalized forms, so 箇月 is also for ヶ月 and か月.
var K_COUNTERS = {  // イッ, ロッ, ハッ, ジュッ, ヒャッ
    "回": "カイ", "階": "カイ", "課": "カ", "巻": "カン", "機": "キ", "期": "キ", "基": "キ", "脚": "キャク", "球": "キュウ", "級": "キュウ",
    "曲": "キョク", "局": "キョク", "句": "ク", "区": "ク", "軒": "ケン", "件": "ケン", "県": "ケン", "個": "コ", "校": "コウ",
    "箇月": "カゲツ", "箇所": "カショ", "箇国": "カコク"
};
var S_T_COUNTERS = {  // イッ, ハッ, ジュッ
    "歳": "サイ", "作": "サク", "冊": "サツ", "社": "シャ", "車線": "シャセン", "周": "シュウ", "集": "シュウ", "周年": "シュウネン", "週": "シュウ", "週間": "シュウカン", "種": "シュ",
    "種類": "シュルイ", "章": "ショウ", "勝": "ショウ", "審": "シン", "世": "セイ", "世紀": "セイキ", "席": "セキ", "隻": "セキ",
    "節": "セツ", "戦": "セン", "銭": "セン", "足": "ソク", "体": "タイ", "着": "チャク", "丁": "チョウ", "丁目": "チョウメ",
    "対": "ツイ", "通": "ツウ", "店": "テン", "点": "テン", "店舗": "テンポ", "等": "トウ", "頭": "トウ"
};
// イッ, ロッ, ハッ, ジュッ, ヒャッ. The counter also changes after them (パ), and after ン (the second reading here).
var H_COUNTERS = {
    "本": ["ホン", "ボン"], "匹": ["ヒキ", "ビキ"], "杯": ["ハイ", "バイ"], "票": ["ヒョウ", "ビョウ"],
    "分": ["フン", "プン"], "分間": ["フンカン", "プンカン"], "泊": ["ハク", "パク"], "敗": ["ハイ", "パイ"], "発": ["ハツ", "パツ"], "歩": ["ホ", "ポ"], "編": ["ヘン", "ペン"],
    "品": ["ヒン", "ピン"], "版": ["ハン", "パン"]
};
// No change, but the dictionary often chooses another reading, such as ハナシ and コウ
var PLAIN_COUNTERS = { "話": "ワ", "羽": "ワ", "口": "クチ" };
// Changes only after サン and 何
var VOICED_AFTER_THREE = { "階": "ガイ", "軒": "ゲン" };

// Counters which only a few numbers change before. The other numbers are left to the dictionary.
var LAST_DIGITS = {
    "年": ["ネン", { "4": "ヨ" }], "年間": ["ネンカン", { "4": "ヨ" }], "年度": ["ネンド", { "4": "ヨ" }], "人": ["ニン", { "4": "ヨ" }],
    "時": ["ジ", { "4": "ヨ", "7": "シチ", "9": "ク" }], "時間": ["ジカン", { "4": "ヨ", "7": "シチ", "9": "ク" }]
};
var WHOLE_NUMBERS = {
    "月": ["ガツ", { "4": "シ", "7": "シチ", "9": "ク" }],
    "つ": ["ツ", { "1": "ヒト", "2": "フタ", "3": "ミッ", "4": "ヨッ", "5": "イツ", "6": "ムッ", "7": "ナナ", "8": "ヤッ", "9": "ココノ" }]
};
[["皿", "サラ"], ["箱", "ハコ"], ["袋", "フクロ"], ["粒", "ツブ"], ["束", "タバ"], ["切れ", "キレ"], ["晩", "バン"], ["口", "クチ"],
    ["部屋", "ヘヤ"], ["株", "カブ"], ["桁", "ケタ"], ["通り", "トオリ"]].forEach(function (counter) {
    WHOLE_NUMBERS[counter[0]] = [counter[1], { "1": "ヒト", "2": "フタ" }];
});

// Numbers which are not digits, such as 何, 数十 and 万 (which follows 数 as a separate word)
var INDEFINITE_NUMBER = /^([何数]?)([十百千万億兆]?)$/;
var PREFIXES = { "": "", "何": "ナン", "数": "スウ" };
var UNITS = { "": "", "十": "ジュウ", "百": "ヒャク", "千": "セン", "万": "マン", "億": "オク", "兆": "チョウ" };

var SEMI_VOICED = { "ハ": "パ", "ヒ": "ピ", "フ": "プ", "ヘ": "ペ", "ホ": "ポ" };

function has(table, key) {
    return Object.prototype.hasOwnProperty.call(table, key);
}

/**
 * @returns {string|undefined} Reading of a number without a counter, or undefined if it is not a number
 */
function readNumberAlone(number) {
    if (/^[0-9]+(\.[0-9]+)?$/.test(number)) {
        return readNumber(number);
    }
    var parts = INDEFINITE_NUMBER.exec(number);
    if (parts === null || number === "") {
        return undefined;
    }
    var reading = PREFIXES[parts[1]] + UNITS[parts[2]];
    return reading.replace("ナンヒャク", "ナンビャク").replace("ナンセン", "ナンゼン");
}

/**
 * The end of a number becomes ッ, such as イチ -> イッ
 */
function shorten(number_reading, is_before_k_or_h) {
    var shortened = number_reading.replace(/イチ$/, "イッ").replace(/ハチ$/, "ハッ").replace(/ジュウ$/, "ジュッ");
    return is_before_k_or_h ? shortened.replace(/ロク$/, "ロッ").replace(/([ヒビピ]ャ)ク$/, "$1ッ") : shortened;
}

function readBeforeH(number_reading, counter) {
    var readings = H_COUNTERS[counter];
    var shortened = shorten(number_reading, true);
    if (shortened !== number_reading) {
        return [shortened, SEMI_VOICED[readings[0].charAt(0)] + readings[0].slice(1)];
    }
    var is_after_n = /ン$/.test(number_reading) && !/ヨン$/.test(number_reading) || /^分/.test(counter) && /ヨン$/.test(number_reading);
    return [number_reading, readings[is_after_n ? 1 : 0]];
}

function readFewNumbers(number, counter) {
    var item;
    if (has(LAST_DIGITS, counter) && /^[0-9]+$/.test(number)) {
        item = LAST_DIGITS[counter];
        var last_digit = number.slice(-1);
        return has(item[1], last_digit) ? [readNumber(number).replace(/(ヨン|ナナ|キュウ)$/, item[1][last_digit]), item[0]] : undefined;
    }
    if (has(WHOLE_NUMBERS, counter) && has(WHOLE_NUMBERS[counter][1], number)) {
        item = WHOLE_NUMBERS[counter];
        return [item[1][number], item[0]];
    }
    return undefined;
}

/**
 * Get readings of a number and the counter after it, which depend on each other, such as ジュッ / プン for 10分.
 * See readDay for 日.
 * @param {string} number Digits which may have a decimal point, or a word such as 何, 数 and 数十
 * @param {string} counter Normalized form of the counter
 * @returns {Array.<string>|undefined} Readings of the number and the counter, or undefined if this has no knowledge of them
 */
function readCounter(number, counter) {
    var readings = readFewNumbers(number, counter);
    var number_reading = readNumberAlone(number);
    if (readings !== undefined || number_reading === undefined) {
        return readings;
    }
    if (has(H_COUNTERS, counter)) {
        return readBeforeH(number_reading, counter);
    }
    if (has(VOICED_AFTER_THREE, counter) && /(サン|^ナン)$/.test(number_reading)) {
        return [number_reading, VOICED_AFTER_THREE[counter]];
    }
    if (has(K_COUNTERS, counter)) {
        return [shorten(number_reading, true), K_COUNTERS[counter]];
    }
    if (has(S_T_COUNTERS, counter)) {
        return [shorten(number_reading, false), S_T_COUNTERS[counter]];
    }
    return has(PLAIN_COUNTERS, counter) ? [number_reading, PLAIN_COUNTERS[counter]] : undefined;
}

module.exports = readCounter;
