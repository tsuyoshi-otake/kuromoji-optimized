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


var expect = require("chai").expect;
var TokenInfoDictionary = require("../../src/dict/TokenInfoDictionary");

describe("TokenInfoDictionary", function () {
    var dictionary;

    beforeEach(function () {
        dictionary = new TokenInfoDictionary();
        dictionary.buildDictionary([
            ["東京", "1", "2", "-300", "名詞", "固有名詞"],
            ["都", "4", "5", "600", "名詞", "接尾"],
            ["東京", "7", "8", "900", "名詞", "一般"]
        ]);
        dictionary.addMapping(5, 0);
        dictionary.addMapping(5, 20);
        dictionary.addMapping(2, 10);
        dictionary.addMapping(-1, 10);  // Missing in the trie
    });

    it("does not leave unused area in buffers", function () {
        expect(dictionary.dictionary.buffer).to.have.length(30);
        expect(dictionary.dictionary.buffer.buffer.byteLength).to.eql(30);
        expect(dictionary.pos_buffer.buffer.buffer.byteLength).to.eql(dictionary.pos_buffer.position);
    });

    it("packs words for each key", function () {
        var index = dictionary.getWordIndex();
        var at = index.find(5);
        expect(Array.from(index.data.slice(at, at + 7))).to.eql([2, 0, 1 | 2 << 16, -300, 20, 7 | 8 << 16, 900]);
        expect(index.find(3)).to.eql(0);
        expect(index.find(100)).to.eql(0);
    });

    it("keeps target_map after loading", function () {
        var loaded = new TokenInfoDictionary();
        loaded.loadDictionary(dictionary.dictionary.buffer);
        loaded.loadPosVector(dictionary.pos_buffer.buffer);
        loaded.loadTargetMap(dictionary.targetMapToBuffer());
        expect(loaded.target_map).to.eql({ 2: [10], 5: [0, 20] });
        loaded.addMapping(2, 20);
        expect(loaded.target_map[2]).to.eql([10, 20]);
        var index = loaded.getWordIndex();
        expect(index.data[index.find(2)]).to.eql(2);
    });

    it("getFeaturesArray", function () {
        expect(dictionary.getFeatures(10)).to.eql("都,名詞,接尾");
        expect(dictionary.getFeaturesArray(10)).to.eql(["都", "名詞", "接尾"]);
        expect(dictionary.getFeaturesArray(10)).to.equal(dictionary.getFeaturesArray(10));  // Cached
        expect(dictionary.getFeaturesArray(20)).to.eql(["東京", "名詞", "一般"]);
    });
});
