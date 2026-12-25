"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const zlib = require("zlib");
const { expect } = require("chai");
const kuromoji = require("../../src/kuromoji");
const buildDictionary = require("./buildDictionary");

const NUMERAL = "名詞,数詞,*,*,*,*";
const SYMBOL = "補助記号,一般,*,*,*,*";
const LONG_WORD = "とてもとてもとてもとてもとてもとてもとてもとてもながいなまえ";
const WORDS = [
    { surface: "東京", reading: "トウキョウ", pos: "名詞,固有名詞,地名,一般,*,*" },
    { surface: "都", reading: "ト" },
    { surface: "庁", reading: "チョウ" },
    { surface: "都庁", reading: "トチョウ", b: ["都", "庁"], a: ["都", "庁"] },
    { surface: "東京都庁", reading: "トウキョウトチョウ", b: ["東京", "都庁"], a: ["東京", "都", "庁"], cost: -100 },
    { surface: "株式", reading: "カブシキ" },
    { surface: "会社", reading: "ガイシャ" },
    { surface: "株式会社", reading: "カブシキガイシャ", b: ["株式", "会社"], a: ["株式", "会社"], cost: -100 },
    { surface: "行く", reading: "イク", pos: "動詞,非自立可能,*,*,五段-カ行,終止形-一般" },
    { surface: "行っ", reading: "イッ", normalized: "行く", basic: "行く", pos: "動詞,非自立可能,*,*,五段-カ行,連用形-促音便" },
    { surface: "た", reading: "タ", pos: "助動詞,*,*,*,助動詞-タ,終止形-一般" },
    { surface: "たー", reading: "ター", basic: "た", normalized: "た", pos: "助動詞,*,*,*,助動詞-タ,終止形-一般", cost: -10 },
    { surface: "iphone", headword: "iPhone", reading: "アイフォーン" },
    { surface: "i", reading: "アイ", cost: -1000 },
    { surface: "ガンダム", reading: "ガンダム" },
    { surface: "パン", reading: "パン" },
    { surface: "ネ", reading: "ネ", cost: 1000 },
    { surface: "ジ", reading: "ジ", cost: 1000 },
    { surface: "ネジ", reading: "ネジ", normalized: "猫", pos: "名詞,固有名詞,一般,*,*,*", cost: 5000 },
    { surface: "ネネ", reading: "ネネ", cost: 5000, is_costly: true },
    { surface: "〇", reading: "マル", pos: SYMBOL },
    { surface: "猫", reading: "ネコ" },
    { surface: "々", reading: "", pos: SYMBOL },
    { surface: "人", reading: "ニン", pos: "接尾辞,名詞的,助数詞,*,*,*" },
    { surface: "日", reading: "ニチ", cost: 1 },
    { surface: "日", reading: "カ", cost: 2 },
    { surface: "日間", reading: "カカン" },
    { surface: "曜", reading: "ヨウ" },
    { surface: "第", reading: "ダイ" },
    { surface: "𠮷", reading: "ヨシ" },
    { surface: "ⅲ", headword: "Ⅲ", reading: "サン" },
    { surface: ",", reading: ",", pos: SYMBOL },
    { surface: ".", reading: ".", pos: SYMBOL },
    { surface: "。", reading: "。", pos: "補助記号,句点,*,*,*,*" },
    { surface: "私", headword: "私", reading: "ワタクシ", pos: "代名詞,*,*,*,*,*", cost: 1 },
    { surface: "私", headword: "私", reading: "ワタシ", pos: "代名詞,*,*,*,*,*", cost: 2 },
    { surface: "隠し", reading: "カクシ", hidden: true },
    { surface: "nato", headword: "NATO", reading: "ナトー", normalized: "北大西洋条約機構" },
    { headword: "北大西洋条約機構", reading: "キタタイセイヨウジョウヤクキコウ" },
    { surface: LONG_WORD, reading: LONG_WORD }
].concat(Array.from("0123456789", (digit) => ({ surface: digit, reading: digit, pos: NUMERAL })))
    .concat(Array.from("一二三十百万", (digit) => ({ surface: digit, reading: digit, pos: NUMERAL })));

const DIC_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "kuromoji-sudachi-")), "system.dic");

function build(option) {
    return new Promise((resolve, reject) => {
        kuromoji.builder(option).build((err, tokenizer) => err ? reject(err) : resolve(tokenizer));
    });
}

const surfaces = (tokens) => tokens.map((token) => token.surface_form);
const readings = (tokens) => tokens.map((token) => token.reading);
const normalized = (tokens) => tokens.map((token) => token.normalized_form);

describe("SudachiTokenizer", function () {
    this.timeout(60 * 1000);
    let tokenizer;

    before(async () => {
        fs.writeFileSync(DIC_PATH, new Uint8Array(buildDictionary(WORDS)));
        tokenizer = await build({ sudachiDicPath: DIC_PATH });
    });

    after(() => {
        fs.rmSync(path.dirname(DIC_PATH), { recursive: true });
    });

    it("returns tokens which have the same properties as IPADIC", () => {
        expect(tokenizer.tokenize("行った")).to.deep.equal([{
            word_id: tokenizer.decoder.findWords("行っ")[0].word_id,
            word_type: "KNOWN",
            word_position: 1,
            surface_form: "行っ",
            pos: "動詞",
            pos_detail_1: "非自立可能",
            pos_detail_2: "*",
            pos_detail_3: "*",
            conjugated_type: "五段-カ行",
            conjugated_form: "連用形-促音便",
            basic_form: "行く",
            reading: "イッ",
            pronunciation: undefined,
            normalized_form: "行く"
        }, {
            word_id: tokenizer.decoder.findWords("た")[0].word_id,
            word_type: "KNOWN",
            word_position: 3,
            surface_form: "た",
            pos: "助動詞",
            pos_detail_1: "*",
            pos_detail_2: "*",
            pos_detail_3: "*",
            conjugated_type: "助動詞-タ",
            conjugated_form: "終止形-一般",
            basic_form: "た",
            reading: "タ",
            pronunciation: undefined,
            normalized_form: "た"
        }]);
    });

    it("splits compound words by splitMode", async () => {
        expect(surfaces(tokenizer.tokenize("東京都庁"))).to.deep.equal(["東京", "都", "庁"]);
        const b = await build({ sudachiDicPath: DIC_PATH, splitMode: "B" });
        expect(surfaces(b.tokenize("東京都庁"))).to.deep.equal(["東京", "都庁"]);
        const c = await build({ sudachiDicPath: DIC_PATH, splitMode: "C" });
        expect(readings(c.tokenize("東京都庁"))).to.deep.equal(["トウキョウトチョウ"]);
    });

    it("looks up normalized text, and returns the original one", () => {
        const text = "ＩＰＨＯＮＥとｶﾞﾝﾀﾞﾑはﾟん";
        const tokens = tokenizer.tokenize(text);
        expect(surfaces(tokens).join("")).to.equal(text);
        expect(tokens[0]).to.include({ surface_form: "ＩＰＨＯＮＥ", basic_form: "iPhone", word_type: "KNOWN" });
        expect(tokens.find((token) => token.surface_form === "ｶﾞﾝﾀﾞﾑ")).to.include({ reading: "ガンダム", word_position: 8 });
        expect(surfaces(tokenizer.tokenize("ハ\u309Aン"))).to.deep.equal(["ハ\u309Aン"]);
        expect(readings(tokenizer.tokenize("Ⅲ"))).to.deep.equal(["サン"]);
    });

    it("does not split in the middle of a character of the original text", () => {
        expect(surfaces(tokenizer.tokenize("㍿"))).to.deep.equal(["㍿"]);
        expect(readings(tokenizer.tokenize("㍿"))).to.deep.equal(["カブシキガイシャ"]);
        expect(surfaces(tokenizer.tokenize("株式会社"))).to.deep.equal(["株式", "会社"]);
        expect(surfaces(tokenizer.tokenize("…½"))).to.deep.equal(["…", "½"]);
    });

    it("regards successive prolonged sound marks as one", () => {
        expect(surfaces(tokenizer.tokenize("行ったーー〜"))).to.deep.equal(["行っ", "たーー〜"]);
    });

    it("does not split successive letters", () => {
        expect(surfaces(tokenizer.tokenize("iq東京"))).to.deep.equal(["iq", "東京"]);
    });

    it("does not start an unknown word with 々", () => {
        expect(surfaces(tokenizer.tokenize("猫々"))).to.deep.equal(["猫", "々"]);
    });

    it("joins numbers and gives their readings", () => {
        const tokens = tokenizer.tokenize("１，２３４人");
        expect(surfaces(tokens)).to.deep.equal(["１，２３４", "人"]);
        expect(tokens[0]).to.include({ word_id: -1, word_type: "UNKNOWN", pos: "名詞", pos_detail_1: "数詞",
            reading: "センニヒャクサンジュウヨ", normalized_form: "1234" });  // ヨニン
        expect(tokens[1].word_position).to.equal(6);
        expect(normalized(tokenizer.tokenize("二十三万人"))).to.deep.equal(["230000", "人"]);
    });

    it("joins short katakana words into a word in the dictionary if there is", () => {
        expect(tokenizer.tokenize("ネジ")).to.have.length(1);
        expect(tokenizer.tokenize("ネジ")[0]).to.include({ word_type: "KNOWN", reading: "ネジ", normalized_form: "猫",
            pos_detail_1: "固有名詞" });
        expect(tokenizer.tokenize("ジネ")).to.have.length(1);
        expect(tokenizer.tokenize("ジネ")[0]).to.include({ word_type: "UNKNOWN", reading: undefined, normalized_form: "ジネ" });
    });

    it("compares costs of the words themselves, without connections, when it joins katakana words", () => {
        // An unknown word has the lower total cost
        expect(tokenizer.tokenize("ネネ")).to.have.length(1);
        expect(tokenizer.tokenize("ネネ")[0]).to.include({ word_type: "KNOWN", reading: "ネネ" });
    });

    it("searches for another number after what is not a number", () => {
        // The same as SudachiPy, which skips the word after 〇
        expect(surfaces(tokenizer.tokenize("〇123円"))).to.deep.equal(["〇", "1", "23", "円"]);
    });

    it("does not join punctuation which is not a part of a number", () => {
        expect(surfaces(tokenizer.tokenize("12."))).to.deep.equal(["12", "."]);
        expect(surfaces(tokenizer.tokenize("1,23円"))).to.deep.equal(["1", ",", "2", "3", "円"]);
        expect(surfaces(tokenizer.tokenize("1.2.3"))).to.deep.equal(["1", ".", "2", ".", "3"]);
        expect(surfaces(tokenizer.tokenize(","))).to.deep.equal([","]);
    });

    it("prefers everyday readings", () => {
        expect(readings(tokenizer.tokenize("私"))).to.deep.equal(["ワタシ"]);
    });

    it("gives readings of 日 and the number before it which agree with each other", () => {
        const read = (text) => readings(tokenizer.tokenize(text)).join("/");
        expect(read("2日")).to.equal("フツ/カ");
        expect(read("１０日")).to.equal("トオ/カ");
        expect(read("二十日")).to.equal("ハツ/カ");
        expect(read("15日")).to.equal("ジュウゴ/ニチ");
        expect(read("3日間")).to.equal("ミッ/カカン");
        expect(read("15日間")).to.equal("ジュウゴ/ニチカン");
        expect(read("第2日")).to.equal("ダイ/ニ/ニチ");
        expect(read("第3日間")).to.equal("ダイ/サン/ニチカン");
        // Only readings are changed
        expect(tokenizer.tokenize("2日")[1]).to.include({ word_id: tokenizer.decoder.findWords("日")[0].word_id,
            word_type: "KNOWN", surface_form: "日", normalized_form: "日" });
    });

    it("does not change readings of 日 which is not after a number", () => {
        expect(readings(tokenizer.tokenize("日曜"))).to.deep.equal(["ニチ", "ヨウ"]);
        expect(readings(tokenizer.tokenize("2人日"))).to.deep.equal(["2", "ニン", "ニチ"]);
        expect(readings(tokenizer.tokenize("2 日"))[2]).to.equal("ニチ");
        expect(readings(tokenizer.tokenize("2人"))).to.deep.equal(["2", "ニン"]);
    });

    it("does not find words which are only referred to by other words", () => {
        expect(tokenizer.tokenize("隠し")[0].word_type).to.equal("UNKNOWN");
    });

    it("reads words which are not in the index", () => {
        expect(normalized(tokenizer.tokenize("NATO"))).to.deep.equal(["北大西洋条約機構"]);
        expect(tokenizer.tokenize("北大西洋条約機構").every((token) => token.word_type === "UNKNOWN")).to.equal(true);
    });

    it("regards successive spaces including newlines as one word, wherever long text is divided", () => {
        expect(surfaces(tokenizer.tokenize("東京\n\u3000都庁"))).to.deep.equal(["東京", "\n\u3000", "都", "庁"]);
        for (let length = 4090; length <= 4098; length++) {
            const tokens = tokenizer.tokenize("猫".repeat(length) + " \n\u3000 都庁。東京");
            expect(surfaces(tokens.slice(length))).to.deep.equal([" \n\u3000 ", "都", "庁", "。", "東京"]);
        }
    });

    it("reads long strings", () => {
        expect(LONG_WORD.length).to.be.above(20);
        expect(tokenizer.tokenize(LONG_WORD)[0]).to.include({ surface_form: LONG_WORD, reading: LONG_WORD });
    });

    it("counts a surrogate pair as one character", () => {
        const tokens = tokenizer.tokenize("𠮷😀東京");
        expect(surfaces(tokens)).to.deep.equal(["𠮷", "😀", "東京"]);
        expect(tokens.map((token) => token.word_position)).to.deep.equal([1, 2, 3]);
    });

    it("does not lose any text", () => {
        ["", "\n", " \n\n東京\r\n", "\uD83D", "\uDE00東京\uD83D", "\u0000東\u0000京", "\u200D\u3099ー", "ァ", "e\u0301\uFE0F",
            "東京。".repeat(3000), "行".repeat(10000), "1".repeat(10000), "ア".repeat(5000) + "\n" + "a".repeat(5000)
        ].forEach((text) => {
            const tokens = tokenizer.tokenize(text);
            expect(surfaces(tokens).join("") === text).to.equal(true, JSON.stringify(text.slice(0, 20)));
            expect(tokens.every((token) => token.surface_form !== "")).to.equal(true);
        });
    });

    it("releases a large work area", () => {
        tokenizer.tokenize("行".repeat(100000));
        expect(tokenizer.decoder.node_info.length).to.be.at.most(1 << 18);
        expect(tokenizer.input.codes.length).to.be.at.most(1 << 18);
    });

    it("joins katakana words after the lattice of a very long sentence is released", () => {
        const text = "ネジ1".repeat(15000);
        const tokens = tokenizer.tokenize(text);
        expect(tokens).to.have.length(30000);
        expect(surfaces(tokens).join("") === text).to.equal(true);
    });

    it("loads a gzipped dictionary", async () => {
        const gzipped = DIC_PATH + ".gz";
        fs.writeFileSync(gzipped, zlib.gzipSync(fs.readFileSync(DIC_PATH), { level: 1 }));
        expect(surfaces((await build({ sudachiDicPath: gzipped })).tokenize("東京都庁"))).to.have.length(3);
    });

    it("passes an error to the callback if the dictionary is not valid", async () => {
        const invalid = path.join(path.dirname(DIC_PATH), "invalid.dic");
        const expectError = async (content, message) => {
            fs.writeFileSync(invalid, new Uint8Array(content));
            const err = await build({ sudachiDicPath: invalid }).then(() => null, (e) => e);
            expect(err).to.be.an("error");
            expect(err.message).to.contain(message);
        };
        await expectError(new ArrayBuffer(0), "Not a binary dictionary");
        await expectError(new ArrayBuffer(4096), "Not a binary dictionary");
        await expectError(buildDictionary(WORDS, 2), "Unsupported format version");
        await expectError(buildDictionary(WORDS).slice(0, 8192), "broken");
        const missing = await build({ sudachiDicPath: invalid + ".none" }).then(() => null, (e) => e);
        expect(missing.code).to.equal("ENOENT");
    });

    it("rejects an unknown splitMode", () => {
        expect(() => kuromoji.builder({ sudachiDicPath: DIC_PATH, splitMode: "D" })).to.throw("splitMode");
    });
});
