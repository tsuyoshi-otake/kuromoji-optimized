"use strict";

const { expect } = require("chai");
const readNumber = require("../../src/sudachi/readNumber");
const readDay = require("../../src/sudachi/readDay");
const NumericParser = require("../../src/sudachi/NumericParser");

describe("readNumber", () => {
    Object.entries({
        "0": "ゼロ", "7": "ナナ", "10": "ジュウ", "15": "ジュウゴ", "20": "ニジュウ", "100": "ヒャク", "300": "サンビャク",
        "600": "ロッピャク", "800": "ハッピャク", "1000": "セン", "3000": "サンゼン", "8000": "ハッセン", "1234": "センニヒャクサンジュウヨン",
        "2007": "ニセンナナ", "10000": "イチマン", "10000000": "イッセンマン", "11000000": "センヒャクマン", "100000000": "イチオク",
        "1000000000000": "イッチョウ", "8000000000000": "ハッチョウ", "10000000000000": "ジュッチョウ",
        "007": "ゼロゼロナナ", "00": "ゼロゼロ", "12345678901234567": "イチニサンヨンゴロクナナハチキュウゼロイチニサンヨンゴロクナナ",
        "0.5": "レイテンゴ", "3.14": "サンテンイチヨン"
    }).forEach(([number, reading]) => {
        it(`${number} is ${reading}`, () => {
            expect(readNumber(number)).to.equal(reading);
        });
    });
});

describe("readDay", () => {
    Object.entries({
        "1": "イチ/ニチ", "2": "フツ/カ", "3": "ミッ/カ", "4": "ヨッ/カ", "5": "イツ/カ", "6": "ムイ/カ", "7": "ナノ/カ", "8": "ヨウ/カ",
        "9": "ココノ/カ", "10": "トオ/カ", "11": "ジュウイチ/ニチ", "14": "ジュウヨッ/カ", "17": "ジュウシチ/ニチ", "19": "ジュウク/ニチ",
        "20": "ハツ/カ", "21": "ニジュウイチ/ニチ", "24": "ニジュウヨッ/カ", "27": "ニジュウシチ/ニチ", "29": "ニジュウク/ニチ",
        "31": "サンジュウイチ/ニチ", "100": "ヒャク/ニチ", "104": "ヒャクヨッ/カ", "365": "サンビャクロクジュウゴ/ニチ",
        "01": "イチ/ニチ", "05": "イツ/カ", "007": "ゼロゼロナナ/ニチ", "2.5": "ニテンゴ/ニチ", "1.4": "イチテンヨン/ニチ"
    }).forEach(([number, reading]) => {
        it(`${number}日 is ${reading}`, () => {
            expect(readDay(number).join("/")).to.equal(reading);
        });
    });
});

describe("NumericParser", () => {
    function parse(text) {
        const parser = new NumericParser();
        return Array.from(text).every((ch) => parser.append(ch)) && parser.done() ? parser.getNormalized() : parser.error;
    }

    Object.entries({
        "1000": "1000", "1,000": "1000", "1,234,567.80": "1234567.8", "〇": "0", "十": "10", "二十三": "23", "六三四": "634",
        "千五百": "1500", "一億二千三百万": "123000000", "1.5千": "1500", "2.5万": "25000", "3兆2160億": "3216000000000",
        "007": "007", "1.0": "1"
    }).forEach(([text, number]) => {
        it(`${text} is ${number}`, () => {
            expect(parse(text)).to.equal(number);
        });
    });

    Object.entries({
        "1,00": ",", "1234,567": ",", ",1": ",", "0,123": ",", ".5": ".", "5.": ".", "1.2.3": ".", "十千": null, "万": null, "億万": null
    }).forEach(([text, error]) => {
        it(`${text} is not a number`, () => {
            expect(parse(text)).to.equal(error);
        });
    });
});
