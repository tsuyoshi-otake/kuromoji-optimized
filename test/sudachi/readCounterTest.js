"use strict";

const { expect } = require("chai");
const readCounter = require("../../src/sudachi/readCounter");

const NUMBERS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "100", "1000", "10000", "何", "数"];

describe("readCounter", () => {
    // Readings after 1, 2, ... 10, 100, 1000, 10000, 何 and 数. "-" is what is left to the dictionary.
    Object.entries({
        "本": "イッポン ニホン サンボン ヨンホン ゴホン ロッポン ナナホン ハッポン キュウホン ジュッポン ヒャッポン センボン イチマンボン ナンボン スウホン",
        "匹": "イッピキ ニヒキ サンビキ ヨンヒキ ゴヒキ ロッピキ ナナヒキ ハッピキ キュウヒキ ジュッピキ ヒャッピキ センビキ イチマンビキ ナンビキ スウヒキ",
        "杯": "イッパイ ニハイ サンバイ ヨンハイ ゴハイ ロッパイ ナナハイ ハッパイ キュウハイ ジュッパイ ヒャッパイ センバイ イチマンバイ ナンバイ スウハイ",
        "分": "イップン ニフン サンプン ヨンプン ゴフン ロップン ナナフン ハップン キュウフン ジュップン ヒャップン センプン イチマンプン ナンプン スウフン",
        "泊": "イッパク ニハク サンパク ヨンハク ゴハク ロッパク ナナハク ハッパク キュウハク ジュッパク ヒャッパク センパク イチマンパク ナンパク スウハク",
        "版": "イッパン ニハン サンパン ヨンハン ゴハン ロッパン ナナハン ハッパン キュウハン ジュッパン ヒャッパン センパン イチマンパン ナンパン スウハン",
        "回": "イッカイ ニカイ サンカイ ヨンカイ ゴカイ ロッカイ ナナカイ ハッカイ キュウカイ ジュッカイ ヒャッカイ センカイ イチマンカイ ナンカイ スウカイ",
        "階": "イッカイ ニカイ サンガイ ヨンカイ ゴカイ ロッカイ ナナカイ ハッカイ キュウカイ ジュッカイ ヒャッカイ センカイ イチマンカイ ナンガイ スウカイ",
        "軒": "イッケン ニケン サンゲン ヨンケン ゴケン ロッケン ナナケン ハッケン キュウケン ジュッケン ヒャッケン センケン イチマンケン ナンゲン スウケン",
        "箇月": "イッカゲツ ニカゲツ サンカゲツ ヨンカゲツ ゴカゲツ ロッカゲツ ナナカゲツ ハッカゲツ キュウカゲツ ジュッカゲツ ヒャッカゲツ センカゲツ イチマンカゲツ ナンカゲツ スウカゲツ",
        "歳": "イッサイ ニサイ サンサイ ヨンサイ ゴサイ ロクサイ ナナサイ ハッサイ キュウサイ ジュッサイ ヒャクサイ センサイ イチマンサイ ナンサイ スウサイ",
        "点": "イッテン ニテン サンテン ヨンテン ゴテン ロクテン ナナテン ハッテン キュウテン ジュッテン ヒャクテン センテン イチマンテン ナンテン スウテン",
        "つ": "ヒトツ フタツ ミッツ ヨッツ イツツ ムッツ ナナツ ヤッツ ココノツ - - - - - -",
        "話": "イチワ ニワ サンワ ヨンワ ゴワ ロクワ ナナワ ハチワ キュウワ ジュウワ ヒャクワ センワ イチマンワ ナンワ スウワ",
        "口": "ヒトクチ フタクチ サンクチ ヨンクチ ゴクチ ロククチ ナナクチ ハチクチ キュウクチ ジュウクチ ヒャククチ センクチ イチマンクチ ナンクチ スウクチ",
        "桁": "ヒトケタ フタケタ - - - - - - - - - - - - -",
        "皿": "ヒトサラ フタサラ - - - - - - - - - - - - -",
        "年": "- - - ヨネン - - - - - - - - - - -",
        "時": "- - - ヨジ - - シチジ - クジ - - - - - -",
        "月": "- - - シガツ - - シチガツ - クガツ - - - - - -"
    }).forEach(([counter, readings]) => {
        it(counter, () => {
            expect(NUMBERS.map((number) => {
                const reading = readCounter(number, counter);
                return reading === undefined ? "-" : reading.join("");
            }).join(" ")).to.equal(readings);
        });
    });

    it("depends on the last digit", () => {
        const read = (number, counter) => readCounter(number, counter).join("/");
        expect(read("21", "回")).to.equal("ニジュウイッ/カイ");
        expect(read("30", "分")).to.equal("サンジュッ/プン");
        expect(read("45", "分")).to.equal("ヨンジュウゴ/フン");
        expect(read("10", "分間")).to.equal("ジュッ/プンカン");
        expect(read("4", "分間")).to.equal("ヨン/プンカン");
        expect(read("300", "本")).to.equal("サンビャッ/ポン");
        expect(read("1.5", "本")).to.equal("イチテンゴ/ホン");
        expect(read("2024", "年")).to.equal("ニセンニジュウヨ/ネン");
        expect(read("数十", "本")).to.equal("スウジュッ/ポン");
        expect(read("数千", "匹")).to.equal("スウセン/ビキ");
        expect(read("何十", "回")).to.equal("ナンジュッ/カイ");
        expect(read("何百", "社")).to.equal("ナンビャク/シャ");
        expect(read("何百", "回")).to.equal("ナンビャッ/カイ");
        expect(read("何万", "本")).to.equal("ナンマン/ボン");
        expect(read("万", "本")).to.equal("マン/ボン");
        expect(read("19", "時")).to.equal("ジュウク/ジ");
        expect(read("24", "時間")).to.equal("ニジュウヨ/ジカン");
    });

    it("gives nothing if there is no sound change to consider", () => {
        expect(readCounter("14", "月")).to.equal(undefined);
        expect(readCounter("1.4", "時間")).to.equal(undefined);
        expect(readCounter("3", "円")).to.equal(undefined);
        expect(readCounter("3", "constructor")).to.equal(undefined);
        ["", "何者", "数学", "何何", "__proto__"].forEach((word) => expect(readCounter(word, "回"), word).to.equal(undefined));
    });
});
