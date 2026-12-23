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
var BrowserDictionaryLoader = require("../../src/loader/BrowserDictionaryLoader");
var DictionaryLoader = require("../../src/loader/DictionaryLoader");
var Tokenizer = require("../../src/Tokenizer");
var zlib = require("zlib");

describe("BrowserDictionaryLoader", function () {
    this.timeout(5 * 60 * 1000); // 5 min

    var names = ["XMLHttpRequest", "DecompressionStream"];
    var originals = {};
    var urls;
    var respond;  // function (url) -> { status, statusText, response }

    beforeEach(function () {
        names.forEach(function (name) {
            originals[name] = global[name];
        });
        urls = [];
        global.XMLHttpRequest = function () {};
        global.XMLHttpRequest.prototype.open = function (method, url) {
            this.url = url;
        };
        global.XMLHttpRequest.prototype.send = function () {
            var xhr = this;
            urls.push(xhr.url);
            setTimeout(function () {
                var result = respond(xhr.url);
                if (result == null) {
                    return xhr.onerror({ type: "error" });
                }
                xhr.status = result.status;
                xhr.statusText = "";  // as HTTP/2
                xhr.response = result.response;
                xhr.onload();
            }, 0);
        };
    });
    afterEach(function () {
        names.forEach(function (name) {
            global[name] = originals[name];
        });
    });

    function file(url, transform) {
        var buffer = fs.readFileSync("dict/" + url.split("/").pop());
        buffer = transform ? transform(buffer) : buffer;
        return { status: 200, response: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.length) };
    }

    function expectToTokenize(done) {
        new BrowserDictionaryLoader("https://example.com/dict").load(function (err, dic) {
            if (err) {
                return done(err);
            }
            expect(urls).to.include("https://example.com/dict/base.dat.gz");
            expect(new Tokenizer(dic).tokenize("すもももももももものうち")).to.have.length(7);
            done();
        });
    }

    it("decompresses by DecompressionStream", function (done) {
        if (typeof DecompressionStream === "undefined") {
            return this.skip();
        }
        respond = function (url) {
            return file(url);
        };
        expectToTokenize(done);
    });

    it("decompresses without DecompressionStream", function (done) {
        global.DecompressionStream = undefined;
        respond = function (url) {
            return file(url);
        };
        expectToTokenize(done);
    });

    it("accepts files which are already decompressed by the browser", function (done) {
        respond = function (url) {
            return file(url, zlib.gunzipSync);
        };
        expectToTokenize(done);
    });

    it("calls back once with an error if files are not found", function (done) {
        var count = 0;
        respond = function () {
            return { status: 404, response: new ArrayBuffer(0) };
        };
        new BrowserDictionaryLoader("/dict/").load(function (err) {
            count++;
            expect(err).to.be.an.instanceof(Error);
            expect(err.message).to.include("404");
        });
        setTimeout(function () {
            expect(count).to.eql(1);
            done();
        }, 50);
    });

    it("calls back with an error if the network is down", function (done) {
        respond = function () {
            return null;
        };
        new BrowserDictionaryLoader("/dict/").load(function (err) {
            expect(err).to.be.an.instanceof(Error);
            done();
        });
    });
});

describe("DictionaryLoader path", function () {
    it("does not break URL", function () {
        ["https://example.com/a", "https://example.com/a/", "//example.com/a", "", "C:\\dict\\"].forEach(function (path) {
            var loader = new DictionaryLoader(path);
            var files = [];
            loader.loadArrayBuffer = function (name) {
                files.push(name);
            };
            loader.load(function () {});
            expect(files[0]).to.eql({
                "https://example.com/a": "https://example.com/a/base.dat.gz",
                "https://example.com/a/": "https://example.com/a/base.dat.gz",
                "//example.com/a": "//example.com/a/base.dat.gz",
                "": "base.dat.gz",
                "C:\\dict\\": "C:\\dict\\base.dat.gz"
            }[path]);
        });
    });
});
