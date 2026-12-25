"use strict";

// Compares tokens with SudachiPy 0.7.0. The real dictionary is not in this repository, so this runs only if it is given:
//   SUDACHI_DIC=path/to/system_core.dic npm test
// Expected tokens are made with SudachiDict core 20260723, without IgnoreYomiganaPlugin which this package does not have.

const { expect } = require("chai");
const kuromoji = require("../../src/kuromoji");
const golden = require("../resource/sudachi-golden.json");

const DIC_PATH = process.env.SUDACHI_DIC;
const DIC_VERSION = "20260904174112-8d87ca8a";
// See PREFERRED_READINGS in SudachiTokenizer.js
const REPLACED = ["私", "明日"];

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
                token.word_type === "KNOWN" && !REPLACED.includes(token.surface_form) ? token.reading : null,
                token.normalized_form
            ]);
            expect(tokens).to.deep.equal(A.map(([surface_form, pos, reading, normalized_form]) =>
                [surface_form, pos, REPLACED.includes(surface_form) ? null : reading, normalized_form]));
        });
    });

    it("mode C", () => {
        golden.forEach(({ text, C }) => {
            expect(tokenizers.C.tokenize(text).map((token) => token.surface_form)).to.deep.equal(C);
        });
    });
});
