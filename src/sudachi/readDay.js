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

// Readings of numbers before カ
var DAYS = {
    "2": "フツ", "3": "ミッ", "4": "ヨッ", "5": "イツ", "6": "ムイ", "7": "ナノ", "8": "ヨウ", "9": "ココノ", "10": "トオ", "20": "ハツ"
};

/**
 * Get reading of a number which is followed by 日, for a day of the month or a number of days
 * @param {string} number Digits which may have a decimal point, such as "14"
 * @returns {Array.<string>} Readings of the number and 日, such as ["ジュウヨッ", "カ"]. 1日 is not ツイタチ but イチニチ.
 */
function readDay(number) {
    var day = number.replace(/^0(?=[0-9]$)/, "");  // 05日
    if (DAYS[day] !== undefined) {
        return [DAYS[day], "カ"];
    }
    var reading = readNumber(day);
    if (/^[0-9]*4$/.test(day)) {
        return [reading.replace(/ヨン$/, "ヨッ"), "カ"];
    }
    if (/^[12][79]$/.test(day)) {
        reading = reading.replace(/ナナ$/, "シチ").replace(/キュウ$/, "ク");
    }
    return [reading, "ニチ"];
}

module.exports = readDay;
