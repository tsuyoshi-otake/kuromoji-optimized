/*
 * Copyright 2014 Takuya Asano
 * Copyright 2010-2014 Atilika Inc. and contributors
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


var fs = require("fs");
var expect = require("chai").expect;
var original = require("kuromoji");  // The original kuromoji.js 0.1.2
var kuromoji = require("../src/kuromoji");
var Tokenizer = require("../src/Tokenizer");

var LINES = fs.readFileSync("test/resource/wagahai.txt", "utf-8").split("\n").filter(Boolean);

function surfaces(tokens) {
    return tokens.map(function (token) {
        return token.surface_form;
    });
}

function positions(tokens) {
    return tokens.map(function (token) {
        return token.word_position;
    });
}

// Every character is in just one token, and positions are correct
function expectConsistent(text, tokens) {
    var position = 1;
    tokens.forEach(function (token) {
        expect(token.word_position).to.eql(position);
        position += Array.from(token.surface_form).length;
    });
    expect(surfaces(tokens).join("")).to.eql(text);
}

describe("Compatibility", function () {
    this.timeout(5 * 60 * 1000); // 5 min

    var expected = null;  // The original
    var tokenizer = null;

    before(function (done) {
        original.builder({ dicPath: "node_modules/kuromoji/dict/" }).build(function (err, _expected) {
            expected = _expected;
            kuromoji.builder({ dicPath: "dict/" }).build(function (err2, _tokenizer) {
                tokenizer = _tokenizer;
                done(err || err2);
            });
        });
    });

    it("gives the same tokens as the original for ordinary text", function () {
        LINES.forEach(function (line) {
            // Compare JSON to ignore whether reading of unknown words is missing or undefined
            expect(JSON.stringify(tokenizer.tokenize(line))).to.eql(JSON.stringify(expected.tokenize(line)));
        });
    });

    it("gives the same tokens as the original for a mixture of characters", function () {
        [
            "ＡＢＣ123 kuromoji.js v0.1.2 https://example.com/?q=%E3%81%82",
            "データベース・サーバーへＣｏｎｎｅｃｔ！？　全角スペース　",
            "ｶﾀｶﾅ ελληνικά Кириллица 한국어 café",
            "☆★♪〜ーーー！！！\t\r\n改行\n\n"
        ].forEach(function (text) {
            expect(JSON.stringify(tokenizer.tokenize(text))).to.eql(JSON.stringify(expected.tokenize(text)));
        });
    });

    it("gives the same path as the lattice", function () {
        LINES.concat("寿司🍣とビール🍺が好き", "😀😀😀𠮷野家").forEach(function (line) {
            var path = [];
            Tokenizer.splitByPunctuation(line).forEach(function (sentence) {
                path = path.concat(tokenizer.viterbi_searcher.search(tokenizer.getLattice(sentence)));
            });
            var tokens = tokenizer.tokenize(line);
            expect(surfaces(tokens)).to.eql(surfaces(path));
            expect(tokens.map(function (token) {
                return token.word_id;
            })).to.eql(path.map(function (node) {
                return node.name;
            }));
        });
    });

    it("works with dictionary files of the original, and vice versa", function (done) {
        kuromoji.builder({ dicPath: "node_modules/kuromoji/dict/" }).build(function (err, a) {
            original.builder({ dicPath: "dict/" }).build(function (err2, b) {
                LINES.slice(0, 20).forEach(function (line) {
                    var json = JSON.stringify(tokenizer.tokenize(line));
                    expect(JSON.stringify(a.tokenize(line))).to.eql(json);
                    expect(JSON.stringify(b.tokenize(line))).to.eql(json);
                });
                done(err || err2);
            });
        });
    });

    it("tokenizes text after a surrogate pair", function () {
        expect(surfaces(tokenizer.tokenize("寿司🍣とビール🍺が好き")))
            .to.eql(["寿司", "🍣", "と", "ビール", "🍺", "が", "好き"]);
        expect(positions(tokenizer.tokenize("寿司🍣とビール🍺が好き"))).to.eql([1, 3, 4, 5, 8, 9, 10]);
    });

    it("does not lose text after consecutive surrogate pairs", function () {
        var tokens = tokenizer.tokenize("😀🍣🍺東京、😀😀大阪");
        expect(surfaces(tokens)).to.eql(["😀🍣🍺", "東京", "、", "😀😀", "大阪"]);
        expect(positions(tokens)).to.eql([1, 4, 6, 7, 9]);
    });

    it("returns correct positions after an unknown word which ends with punctuation", function () {
        var text = "危ない／\\、気を付けて。東京";
        var tokens = tokenizer.tokenize(text);
        expect(surfaces(tokens)).to.include("／\\、");
        expectConsistent(text, tokens);

        tokens = [];
        Tokenizer.splitByPunctuation(text).forEach(function (sentence) {
            tokenizer.tokenizeForSentence(sentence, tokens);
        });
        expectConsistent(text, tokens);
    });

    it("does not throw on lone surrogates and NUL", function () {
        ["\ud83d今日", "今日\ud83d", "\udf63\ud83d", "a\0b東京", "\0"].forEach(function (text) {
            expectConsistent(text, tokenizer.tokenize(text));
        });
    });

    it("tokenizes a very long run of characters in the same class in linear time", function () {
        this.timeout(5000);  // This used to run out of memory
        ["a", "ア", "1", "😀"].forEach(function (ch) {
            var tokens = tokenizer.tokenize(ch.repeat(200000));
            expect(tokens).to.have.length(1);
            expect(tokens[0].surface_form).to.have.length(200000 * ch.length);
        });
    });

    it("tokenizes a very long sentence without punctuation", function () {
        var text = "薔薇\n鬱\n".repeat(100000);
        var tokens = tokenizer.tokenize(text);
        expectConsistent(text, tokens);
        // The work area shrinks after that
        expect(tokenizer.viterbi_decoder.node_info.length).to.be.at.most(1 << 18);
        expect(surfaces(tokenizer.tokenize("東京都に住む"))).to.eql(["東京", "都", "に", "住む"]);
    });
});
