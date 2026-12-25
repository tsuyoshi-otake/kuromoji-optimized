"use strict";

const { expect } = require("chai");
const ConnectionTable = require("../../src/sudachi/ConnectionTable");
const SudachiDecoder = require("../../src/sudachi/SudachiDecoder");
const SudachiDictionaryReader = require("../../src/sudachi/SudachiDictionaryReader");
const buildDictionary = require("./buildDictionary");

const VERB = "動詞,一般,*,*,五段-カ行,終止形-一般";
const WORDS = [
    { surface: "あ", reading: "ア" },
    { surface: "い", reading: "イ" },
    { surface: "𠮷", reading: "ヨシ" },
    // Two or more words of the same surface form
    { surface: "かく", headword: "書く", reading: "カク1", pos: VERB, cost: 10 },
    { surface: "かく", headword: "描く", reading: "カク2", pos: VERB, normalized: "書く", cost: -20 },
    { surface: "かく", headword: "各", reading: "カク3", cost: 32767 },
    { surface: "かい", headword: "書い", reading: "カイ", basic: "書く", normalized: "書く" },
    { surface: "えがい", headword: "描い", reading: "エガイ", basic: "描く", normalized: "書く" },
    { surface: "ちがい", headword: "違い", reading: "チガイ", basic: "書く", normalized: "各" },
    // A units are the same as B, those made by splitting B, others, only in one of the modes
    { surface: "あい", reading: "アイ", b: ["あ", "い"], a: ["あ", "い"] },
    { surface: "あい𠮷", reading: "アイヨシ", b: ["あい", "𠮷"], a: ["あ", "い", "𠮷"] },
    { surface: "𠮷あい", reading: "ヨシアイ", b: ["𠮷", "あい"], a: ["𠮷", "あい"] },
    { surface: "いあ", reading: "イア", a: ["い", "あ"] },
    { surface: "いい", reading: "イイ", b: ["い", "い"] },
    { surface: "ああ", reading: "アア", b: ["参照", "隠し"], a: ["隠し", "参照"] },
    // Words which can not be found
    { surface: "隠し", reading: "カクシ", hidden: true },
    { headword: "参照", reading: "サンショウ", basic: "孫", normalized: "孫" },
    { headword: "孫", reading: "マゴ" }
];

function createSource(buffer) {
    return {
        size: buffer.byteLength,
        read: (start, size) => Promise.resolve(new Uint8Array(buffer, start, size))
    };
}

const read = (words) => new SudachiDictionaryReader(createSource(buildDictionary(words))).read();

describe("SudachiDictionaryReader", () => {
    let dictionary;
    let decoder;
    let word_ids;  // headword -> word_id

    before(async () => {
        dictionary = await read(WORDS);
        decoder = new SudachiDecoder(dictionary);
        word_ids = new Map(Array.from(dictionary.word_kinds, (_, word_id) => [dictionary.getHeadword(word_id), word_id]));
    });

    it("keeps all words", () => {
        expect(Array.from(word_ids.keys())).to.have.members(WORDS.map((word) => word.headword || word.surface));
        expect(dictionary.word_kinds.length).to.equal(WORDS.length);
    });

    it("keeps all values of words", () => {
        WORDS.forEach((word) => {
            const headword = word.headword || word.surface;
            const word_id = word_ids.get(headword);
            expect(dictionary.getReading(word_id)).to.equal(word.reading);
            expect(dictionary.getBasicForm(word_id)).to.equal(word.basic || headword);
            expect(dictionary.getNormalizedForm(word_id)).to.equal(word.normalized || headword);
            expect(dictionary.word_costs[word_id]).to.equal(word.cost || 0);
            expect(dictionary.parts_of_speech[dictionary.getPosId(word_id)].join(","))
                .to.equal(word.pos || "名詞,普通名詞,一般,*,*,*");
        });
    });

    it("keeps units of words", () => {
        WORDS.forEach((word) => {
            [["A", word.a], ["B", word.b]].forEach(([mode, units]) => {
                const actual = dictionary.getUnits(word_ids.get(word.headword || word.surface), mode);
                expect(actual).to.deep.equal((units || []).map((headword) => {
                    const surface = WORDS.find((unit) => (unit.headword || unit.surface) === headword).surface || "";
                    return { word_id: word_ids.get(headword), bytes: Buffer.byteLength(surface) };
                }), word.reading + " " + mode);
            });
        });
    });

    it("finds only words in the index", () => {
        const find = (surface) => decoder.findWords(surface).map((word) => word.reading);
        expect(find("かく")).to.deep.equal(["カク1", "カク2", "カク3"]);
        expect(find("かい")).to.deep.equal(["カイ"]);
        expect(find("か")).to.deep.equal([]);
        expect(find("隠し")).to.deep.equal([]);
        expect(find("参照")).to.deep.equal([]);
    });

    it("finds more words of the same surface form than the work area", async () => {
        const words = Array.from({ length: 200 }, (_, i) => ({ surface: "あ", headword: "あ" + i, cost: i === 10 ? -1 : 0 }));
        const many = new SudachiDecoder(await read(words));
        expect(many.findWords("あ")).to.have.length(200);
        const input = { codes: Uint16Array.of(0x3042), length: 1, can_start: [1], can_start_unknown: [0] };
        expect(many.decode(input)).to.equal(1);
        expect(many.dictionary.getHeadword(many.path_info[0])).to.equal("あ10");
    });

    it("rejects a reference to nothing", async () => {
        const buffer = buildDictionary([{ surface: "あ" }]);
        const entries = Buffer.from(buffer).indexOf(Buffer.from([1, 0, 1, 0, 0, 0]), 4096 + 2 * 5981 * 5981);
        expect(entries).to.be.above(0);
        new DataView(buffer).setInt32(entries + 16, 0x7FFFFFF, true);
        const err = await new SudachiDictionaryReader(createSource(buffer)).read().then(() => null, (e) => e);
        expect(err).to.be.an("error");
        expect(err.message).to.contain("broken");
    });
});

describe("ConnectionTable", () => {
    // Linear congruential generator, to be reproducible
    let seed = 1;
    const random = (limit) => (seed = seed * 48271 % 0x7FFFFFFF) % limit;

    it("keeps costs of all IDs in use, and shares the same rows and columns", () => {
        for (let trial = 0; trial < 50; trial++) {
            const left_size = 1 + random(30);
            const right_size = 1 + random(30);
            const rows = Array.from({ length: left_size }, () => random(6));
            const columns = Array.from({ length: right_size }, () => random(6));
            const values = Array.from({ length: 36 }, () => random(3) * 32767 - 32767);
            const matrix = new Int16Array(left_size * right_size);
            matrix.forEach((_, i) => {
                matrix[i] = values[rows[Math.floor(i / right_size)] * 6 + columns[i % right_size]];
            });
            const used_lefts = Uint8Array.from(rows, () => random(2));
            const used_rights = Uint8Array.from(columns, () => random(2));

            const table = new ConnectionTable(matrix, right_size, used_lefts, used_rights);
            expect(table.getConnection(0, 0)).to.equal(0);
            expect(table.right_size).to.be.at.most(6);
            expect(table.costs.length).to.be.at.most(36);
            for (let left_id = 0; left_id < left_size; left_id++) {
                for (let right_id = 0; right_id < right_size; right_id++) {
                    if ((left_id === 0 || used_lefts[left_id] === 1) && (right_id === 0 || used_rights[right_id] === 1)) {
                        const connection = table.getConnection(left_id, right_id);
                        expect(table.costs[(connection & 0xFFFF) * table.right_size + (connection >>> 16)])
                            .to.equal(matrix[left_id * right_size + right_id]);
                    }
                }
            }
        }
    });
});
