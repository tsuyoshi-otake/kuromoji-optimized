"use strict";

// Compares tokens with SudachiPy 0.7.0. The real dictionary is not in this repository, so this runs only if it is given:
//   SUDACHI_DIC=path/to/system_core.dic npm test
// Expected tokens are made with SudachiDict core 20260723, without IgnoreYomiganaPlugin which this package does not have.

const { expect } = require("chai");
const kuromoji = require("../../src/kuromoji");
const golden = require("../resource/sudachi-golden.json");

const DIC_PATH = process.env.SUDACHI_DIC;
const DIC_VERSION = "20260904174112-8d87ca8a";
// Readings which are different on purpose. See PREFERRED_READINGS and correctDayReadings() in SudachiTokenizer.js
const REPLACED = ["私", "明日"];
const isDay = (token) => token !== undefined && ["日", "日間"].includes(token[3]);
const isNumber = (token) => token !== undefined && token[1].startsWith("名詞,数詞,");

/**
 * @param {Array.<Array>} tokens [surface form, part of speech, reading, normalized form]
 */
function withoutReplacedReadings(tokens) {
    return tokens.map((token, i) => {
        const is_replaced = REPLACED.includes(token[0]) || isDay(token) && isNumber(tokens[i - 1]) ||
            isNumber(token) && isDay(tokens[i + 1]);
        return is_replaced ? [token[0], token[1], null, token[3]] : token;
    });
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
            expect(withoutReplacedReadings(tokens)).to.deep.equal(withoutReplacedReadings(A));
        });
    });

    it("mode C", () => {
        golden.forEach(({ text, C }) => {
            expect(tokenizers.C.tokenize(text).map((token) => token.surface_form)).to.deep.equal(C);
        });
    });
});
