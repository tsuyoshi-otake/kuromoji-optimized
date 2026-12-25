"use strict";

// Compares tokens with SudachiPy 0.7.0. The real dictionary is not in this repository, so this runs only if it is given:
//   SUDACHI_DIC=path/to/system_core.dic npm test
// Expected tokens are made with SudachiDict core 20260723, without IgnoreYomiganaPlugin which this package does not have.

const { expect } = require("chai");
const kuromoji = require("../../src/kuromoji");
const correctReadings = require("../../src/sudachi/correctReadings");
const golden = require("../resource/sudachi-golden.json");

const DIC_PATH = process.env.SUDACHI_DIC;
const DIC_VERSION = "20260904174112-8d87ca8a";
// Readings which are different on purpose, besides those of correctReadings(). See PREFERRED_READINGS in SudachiTokenizer.js
const REPLACED = ["私", "明日"];

/**
 * @param {Array.<Array>} tokens Tokens of SudachiPy: [surface form, part of speech, reading or null if unknown, normalized form]
 * @returns {Array.<Array>} The same, with the readings which this package gives on purpose
 */
function withCorrectedReadings(tokens) {
    const corrected = tokens.map(([surface_form, pos, reading, normalized_form]) => {
        const [pos0, pos_detail_1, pos_detail_2, , , conjugated_form] = pos.split(",");
        return { surface_form, pos: pos0, pos_detail_1, pos_detail_2, conjugated_form, reading, normalized_form };
    });
    correctReadings(corrected, 0);
    return tokens.map(([surface_form, pos, reading, normalized_form], i) =>
        [surface_form, pos, reading === null ? null : corrected[i].reading, normalized_form]);
}

function withoutReplacedReadings(tokens) {
    return tokens.map((token) => REPLACED.includes(token[0]) ? [token[0], token[1], null, token[3]] : token);
}

(DIC_PATH ? describe : describe.skip)("Compatibility with SudachiPy", function () {
    this.timeout(60 * 1000);
    const tokenizers = {};

    before(function (done) {
        kuromoji.builder({ sudachiDicPath: DIC_PATH, splitMode: "A" }).build((err, a) => {
            if (err) {
                return done(err);
            }
            if (a.dictionary.version !== DIC_VERSION) {
                console.log("      Skipped, since the dictionary is not " + DIC_VERSION);
                return this.skip();
            }
            tokenizers.A = a;
            kuromoji.builder({ sudachiDicPath: DIC_PATH, splitMode: "C" }).build((err2, c) => {
                tokenizers.C = c;
                done(err2);
            });
        });
    });

    it("mode A", () => {
        golden.forEach(({ text, A }) => {
            const tokens = tokenizers.A.tokenize(text).map((token) => [
                token.surface_form,
                [token.pos, token.pos_detail_1, token.pos_detail_2, token.pos_detail_3, token.conjugated_type,
                    token.conjugated_form].join(","),
                token.word_type === "KNOWN" ? token.reading : null,
                token.normalized_form
            ]);
            expect(withoutReplacedReadings(tokens)).to.deep.equal(withoutReplacedReadings(withCorrectedReadings(A)));
        });
    });

    it("mode C", () => {
        golden.forEach(({ text, C }) => {
            expect(tokenizers.C.tokenize(text).map((token) => token.surface_form)).to.deep.equal(C);
        });
    });
});
