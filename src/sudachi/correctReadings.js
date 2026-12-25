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
var readDay = require("./readDay");
var readCounter = require("./readCounter");

// The dictionary chooses a reading by costs, which do not know most of the words around it. This corrects readings which
// depend on them. Only `reading` is changed. The others, such as word_id, are those of the word which was chosen by costs.

var INTEGER_OR_DECIMAL = /^[0-9]+(\.[0-9]+)?$/;
// Normalized forms of numbers in words of the dictionary, such as 一 of 一回
var KANJI_NUMBERS = new Map([["一", "1"], ["二", "2"], ["三", "3"], ["四", "4"], ["五", "5"], ["六", "6"], ["七", "7"], ["八", "8"],
    ["九", "9"], ["十", "10"], ["百", "100"], ["千", "1000"]]);

// Numbers which are one word with the counter, and have a wrong reading or that of a name. [surface form, wrong, correct]
var NUMBER_WORDS = new Map([
    ["一回", ["イチカイ", "イッカイ"]], ["一区", ["イチク", "イック"]], ["一章", ["カズアキ", "イッショウ"]], ["一世", ["カズヨ", "イッセイ"]],
    ["三本", ["ミモト", "サンボン"]], ["三軒", ["ミノキ", "サンゲン"]], ["数本", ["カズモト", "スウホン"]], ["数人", ["カズヒト", "スウニン"]]
]);

// Readings of a digit which are only for a few counters. correctCounter() gives them where they are right.
var ONLY_FOR_DAYS = new Set(["フツ", "ミッ", "ヨッ", "イツ", "ムイ", "ナノ", "ヨウ", "ココノ"]);
var ONLY_FOR_MONTHS_AND_HOURS = new Set(["シ", "シチ"]);

// 今 before them is not イマ but コン
var PERIODS = new Set(["回", "度", "年度", "期", "季", "春", "夏", "秋", "冬", "次", "作", "節", "後", "学期", "世紀", "場所", "国会", "大会",
    "公演", "シーズン", "クール"]);

// 中 after them is ジュウ. It is チュウ after most of the others, such as 今週 and 会議
var WHOLE = new Set(["今日", "本日", "明日", "世界", "日本", "学校", "部屋", "身体", "町", "村"]);

var AFTER_NANI = new Set(["を", "が", "も", "は", "に", "か", "から", "まで", "より", "やら"]);
var SENTENCE_END = /^[。？！?!]/;

function isParticle(token, surface_forms) {
    return token !== undefined && token.pos === "助詞" && surface_forms.indexOf(token.surface_form) >= 0;
}

/**
 * @returns {string|undefined} Digits such as "10" for 10 and 十, or undefined if it is not such a number
 */
function getDigits(token) {
    if (token === undefined || token.pos_detail_1 !== "数詞") {
        return undefined;
    }
    var normalized_form = token.normalized_form;
    if (INTEGER_OR_DECIMAL.test(normalized_form)) {
        return normalized_form;
    }
    return token.surface_form === normalized_form ? KANJI_NUMBERS.get(normalized_form) : undefined;  // Not ぷた of まっぷたつ
}

function isDigits(token) {
    return getDigits(token) !== undefined;
}

function isPersonName(token) {
    return token !== undefined && token.pos_detail_1 === "固有名詞" && token.pos_detail_2 === "人名";
}

/**
 * Is it a word which makes a compound word with the noun after it? Neither a number, a counter nor an adverbial noun (今日) does.
 */
function isModifier(token) {
    return token !== undefined && (token.pos === "名詞" || token.pos === "接尾辞") && token.pos_detail_1 !== "数詞" &&
        !/^(助数詞|助数詞可能|副詞可能)$/.test(token.pos_detail_2);
}

/**
 * Is it a word such as 忙しい which modifies the noun after it?
 */
function isAttributive(token) {
    return token !== undefined && /^(形容詞|動詞|助動詞)$/.test(token.pos) && /^(連体形|終止形)/.test(token.conjugated_form);
}

/**
 * Does 中 make a word with it, such as 中小? ご対応 and 対応 after お忙しい中 do not.
 */
function isCompound(next) {
    return next !== undefined && (next.pos === "名詞" && next.pos_detail_2 !== "サ変可能" ||
        next.pos === "接頭辞" && next.normalized_form !== "御");
}

// Surface form -> function (token, previous, next, after_next, before_previous) which gets the reading by words before and
// after it, or undefined to leave it as it is
var RULES = new Map([
    ["何", function (token, previous, next, after_next) {
        var is_nani = next === undefined || next.pos === "動詞" || SENTENCE_END.test(next.surface_form) ||
            next.pos === "助詞" && AFTER_NANI.has(next.surface_form) ||
            next.surface_form === "一" && after_next !== undefined && after_next.surface_form === "つ";
        return is_nani ? "ナニ" : undefined;
    }],
    ["何時", function (token, previous, next, after_next) {
        if (isParticle(next, ["も", "し", "しか", "でも"]) || isParticle(next, ["まで", "で"]) && isParticle(after_next, ["も"]) ||
            isParticle(next, ["の"]) && after_next !== undefined && after_next.surface_form === "間") {
            return "イツ";
        }
        return isParticle(next, ["か"]) ? undefined : "ナンジ";  // Both イツカ and ナンジカ are possible
    }],
    ["今", function (token, previous, next) {
        return next !== undefined && PERIODS.has(next.surface_form) ? "コン" : "イマ";
    }],
    ["今日", function (token, previous, next) {
        var is_either = next === undefined || next.pos === "助詞" || next.pos === "補助記号" || next.surface_form === "的";
        return is_either ? undefined : "キョウ";
    }],
    ["中", function (token, previous, next, after_next, before_previous) {
        var is_whole = previous !== undefined && (WHOLE.has(previous.surface_form) ||
            /^[日年晩]$/.test(previous.surface_form) && getDigits(before_previous) === "1");
        return is_whole ? "ジュウ" : isAttributive(previous) && !isCompound(next) ? "ナカ" : undefined;
    }],
    ["後", function (token, previous, next) {
        if (previous === undefined || previous.pos !== "連体詞") {
            return undefined;
        }
        if (previous.surface_form === "この" || previous.surface_form === "あの") {
            return "アト";
        }
        return previous.surface_form === "その" && !isParticle(next, ["で", "に", "から"]) ? "ゴ" : undefined;
    }],
    ["他", function (token, previous, next) {
        var is_sonota = previous !== undefined && previous.surface_form === "その";
        var is_hoka = next !== undefined && (next.pos === "助詞" && next.surface_form !== "を" || /^[、,]$/.test(next.surface_form));
        return is_hoka && !is_sonota ? "ホカ" : undefined;
    }],
    ["会社", function (token, previous) {
        return isModifier(previous) ? "ガイシャ" : undefined;
    }],
    ["川", function (token, previous) {
        return isModifier(previous) ? "ガワ" : undefined;
    }],
    ["通り", function (token, previous) {
        var is_adverbial = previous !== undefined && previous.pos_detail_2 === "副詞可能";  // いつも通り
        return isModifier(previous) || is_adverbial || isParticle(previous, ["まで"]) ? "ドオリ" : undefined;
    }],
    ["人", function (token, previous) {
        return previous !== undefined && previous.pos_detail_2 === "地名" ? "ジン" : undefined;
    }],
    ["組", function (token, previous) {
        return isPersonName(previous) ? "グミ" : undefined;
    }],
    ["付", readDated],
    ["付け", readDated]
]);

// Most words are neither of the above nor a number. Their first character tells it without looking up the whole word.
var RULE_CHARACTERS = new Set(Array.from(RULES.keys()).concat(Array.from(NUMBER_WORDS.keys())).map(getFirstCharacter));
var NUMBER_CHARACTERS = new Set(["何", "数", "十", "百", "千", "万", "億", "兆"].map(getFirstCharacter));

function getFirstCharacter(word) {
    return word.charCodeAt(0);
}

/**
 * 付 and 付け of 5日付け, but not of the verb 付ける
 */
function readDated(token, previous) {
    var is_date = previous !== undefined && (/^助数詞/.test(previous.pos_detail_2) && /^[年月日]$/.test(previous.surface_form) ||
        /^[本昨即同前翌当]日$/.test(previous.surface_form));
    return is_date && token.pos !== "動詞" ? "ヅケ" : undefined;
}

function correctNumberWord(token, previous, next) {
    var readings = NUMBER_WORDS.get(token.surface_form);
    var is_name = isPersonName(previous) || next !== undefined && /^(さん|様|氏|君|ちゃん)$/.test(next.surface_form);
    if (readings !== undefined && readings[0] === token.reading && !is_name) {
        token.reading = readings[1];
    }
}

/**
 * 2羽 is not フツ / ワ, and 7台 is ナナ / ダイ. But シチ is right in other words, such as 七変化.
 */
function correctDigit(token, digits, next) {
    var is_before_counter = next !== undefined && /^助数詞/.test(next.pos_detail_2);
    if (digits.length === 1 && (ONLY_FOR_DAYS.has(token.reading) ||
        is_before_counter && ONLY_FOR_MONTHS_AND_HOURS.has(token.reading))) {
        token.reading = readNumber(digits);
    }
}

/**
 * Readings of a number and the counter after it depend on each other, but they are chosen separately by costs,
 * such as ジュウ / フン for 10分 and ニ / ニチ for 2日
 */
function correctCounter(number, token, before_number, next, after_next) {
    var digits = getDigits(number);
    var counter = token.normalized_form;
    var readings;
    if (token.pos !== "名詞" && token.pos !== "接尾辞" || token.surface_form === "ら") {  // ら is 等 in normalized form
        return;
    }
    if (counter === "日" || counter === "日間") {
        readings = digits && readDayOrOrdinal(digits, token, before_number);
    } else if (counter === "分" && digits !== undefined && isParticle(next, ["の"]) && isDigits(after_next)) {
        readings = [number.reading, "ブン"];  // 3分の1
    } else if (counter === "分" && /^[二三四]$/.test(number.surface_form) && next !== undefined && next.normalized_form === "為る") {
        readings = undefined;  // 二分する
    } else if (counter === "対" && isDigits(next)) {
        readings = [number.reading.replace(/ジュウ$/, "ジュッ"), "タイ"];  // 10対1
    } else if (counter === "対" && next !== undefined && next.pos !== "助詞") {
        readings = undefined;  // 1対多
    } else {
        readings = readCounter(digits || number.surface_form, counter);
    }
    if (readings !== undefined) {
        number.reading = readings[0];
        token.reading = readings[1];
    }
}

function readDayOrOrdinal(digits, token, before_number) {
    var suffix = token.normalized_form === "日" ? "" : "カン";
    if (token.reading !== "ニチ" + suffix && token.reading !== "カ" + suffix) {
        return undefined;
    }
    var is_ordinal = before_number !== undefined && before_number.surface_form === "第";  // 第2日 is ダイニニチ
    var readings = is_ordinal ? [readNumber(digits), "ニチ"] : readDay(digits);
    return [readings[0], readings[1] + suffix];
}

/**
 * Correct readings which depend on the words before and after them
 * @param {Array} tokens Tokens of SudachiTokenizer
 * @param {number} first Index of the first token to correct. The preceding ones are neither changed nor considered
 */
function correctReadings(tokens, first) {
    var is_after_digits = false;
    var is_after_number = false;
    for (var i = first; i < tokens.length; i++) {
        var token = tokens[i];
        var previous = i > first ? tokens[i - 1] : undefined;
        var before_previous = i > first + 1 ? tokens[i - 2] : undefined;
        var digits = getDigits(token);
        var first_character = token.surface_form.charCodeAt(0);
        if (is_after_number) {
            correctCounter(previous, token, before_previous, tokens[i + 1], tokens[i + 2]);
        }
        if (digits !== undefined) {
            correctDigit(token, digits, tokens[i + 1]);
        } else if (RULE_CHARACTERS.has(first_character)) {
            correctNumberWord(token, previous, tokens[i + 1]);
            var rule = is_after_digits ? undefined : RULES.get(token.surface_form);
            var reading = rule && rule(token, previous, tokens[i + 1], tokens[i + 2], before_previous);
            token.reading = reading || token.reading;
        }
        is_after_digits = digits !== undefined;
        is_after_number = is_after_digits || NUMBER_CHARACTERS.has(first_character);
    }
}

module.exports = correctReadings;
