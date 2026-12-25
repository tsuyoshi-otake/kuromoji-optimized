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

var DIGITS = ["ゼロ", "イチ", "ニ", "サン", "ヨン", "ゴ", "ロク", "ナナ", "ハチ", "キュウ"];
var TENS = ["", "ジュウ", "ヒャク", "セン"];
var LARGE_UNITS = ["", "マン", "オク", "チョウ"];

// Readings which are not just concatenation of a digit and a unit
var IRREGULARS = {
    "イチジュウ": "ジュウ", "イチヒャク": "ヒャク", "イチセン": "セン",
    "サンヒャク": "サンビャク", "ロクヒャク": "ロッピャク", "ハチヒャク": "ハッピャク",
    "サンセン": "サンゼン", "ハチセン": "ハッセン"
};

function readDigits(digits) {
    return digits.split("").map(function (digit) {
        return DIGITS[digit];
    }).join("");
}

/**
 * @param {string} digits 1 to 4 digits
 */
function readBelowTenThousand(digits) {
    var reading = "";
    for (var i = 0; i < digits.length; i++) {
        var digit = Number(digits.charAt(i));
        if (digit !== 0) {
            var part = DIGITS[digit] + TENS[digits.length - 1 - i];
            reading += IRREGULARS[part] || part;
        }
    }
    return reading;
}

function readInteger(digits) {
    if (digits.charAt(0) === "0" || digits.length > 4 * LARGE_UNITS.length) {
        return readDigits(digits);  // Not a quantity, but a code such as 007
    }
    var reading = "";
    for (var end = digits.length, unit = 0; end > 0; end -= 4, unit++) {
        var part = readBelowTenThousand(digits.slice(Math.max(end - 4, 0), end));
        if (part === "") {
            continue;
        }
        if (unit > 0) {
            part = part.replace(/^セン$/, "イッセン");
        }
        if (LARGE_UNITS[unit] === "チョウ") {
            part = part.replace(/イチ$/, "イッ").replace(/ハチ$/, "ハッ").replace(/ジュウ$/, "ジュッ");
        }
        reading = part + LARGE_UNITS[unit] + reading;
    }
    return reading;
}

/**
 * Get reading of a number. Sound changes by the following counter, such as 10分 (ジュップン), are not considered.
 * See readCounter, and readDay for 日.
 * @param {string} number Digits which may have a decimal point, such as "1234.5"
 * @returns {string} Reading in katakana
 */
function readNumber(number) {
    var parts = number.split(".");
    if (parts.length === 1) {
        return readInteger(number);
    }
    return (parts[0] === "0" ? "レイ" : readInteger(parts[0])) + "テン" + readDigits(parts[1]);
}

module.exports = readNumber;
