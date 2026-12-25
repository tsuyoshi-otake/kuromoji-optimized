"use strict";

var fs = require("fs");
var zlib = require("zlib");
var expect = require("chai").expect;
var PackedFeatures = require("../../src/dict/PackedFeatures");
var packFeatures = require("../../src/dict/builder/packFeatures");
var TokenInfoDictionary = require("../../src/dict/TokenInfoDictionary");
var NodeDictionaryLoader = require("../../src/loader/NodeDictionaryLoader");

describe("IPADIC の圧縮品詞表", function () {
    this.timeout(30000);
    var rows = [
        "東京,名詞,固有名詞,地域,一般,*,*,東京,トウキョウ,トーキョー",
        "読ん,動詞,自立,*,*,五段・マ行,連用タ接続,読む,ヨン,ヨン",
        "走っ,動詞,自立,*,*,五段・ラ行,連用タ接続,走る,ハシッ,ハシッ",
        "本,名詞,一般,*,*,*,*,本,ホン,ホン",
        "言う,動詞,自立,*,*,五段・ワ行促音便,基本形,いう,イウ,ユー"
    ];
    var bytes = Buffer.from(rows.join("\0") + "\0");

    it("表層形・基本形と読み・発音の一致、不一致を独立して復元する", function () {
        var packed = packFeatures(bytes);
        var unaligned = Buffer.concat([Buffer.from([1]), packed]).subarray(1);
        var features = new PackedFeatures(unaligned);
        rows.forEach(function (row, i) {
            expect(features.get(i)).to.eql(row.split(","));
        });
        expect(bytes.equals(features.unpack().buffer)).to.equal(true);
    });

    it("破損データと対象外の辞書形式を報告する", function () {
        var packed = packFeatures(bytes);
        expect(function () { new PackedFeatures(packed.subarray(0, packed.length - 1)); }).to.throw();
        packed.writeUInt32LE(1, 20);
        expect(function () { new PackedFeatures(packed); }).to.throw();
        expect(function () { packFeatures(Buffer.from("本,名詞\0")); }).to.throw();
        expect(function () { packFeatures(bytes.subarray(0, bytes.length - 1)); }).to.throw();
    });

    it("辞書と圧縮品詞表の語数の不一致をコールバックで通知する", function (done) {
        var loader = new NodeDictionaryLoader("dict");
        loader.loadFeatures = function (file, callback) {
            callback(null, new PackedFeatures(packFeatures(bytes)));
        };
        loader.load(function (err) {
            expect(err.message).to.include("語数");
            done();
        });
    });

    it("実辞書の全語を照合し、キャッシュ入替と従来のバイト列へのアクセスを維持する", function () {
        var source = zlib.gunzipSync(fs.readFileSync("dict/tid_pos.dat.gz"));
        var dictionary = zlib.gunzipSync(fs.readFileSync("dict/tid.dat.gz"));
        var packed = new PackedFeatures(packFeatures(source));
        expect(packed.bytes.length).to.be.below(source.length / 2);
        expect(packed.count * 10).to.equal(dictionary.length);
        var loaded = new TokenInfoDictionary().loadDictionary(dictionary).loadPosVector(packed);
        var first = loaded.getFeaturesArray(0);
        for (var i = 0; i < dictionary.length; i += 10) {
            var offset = dictionary.readUInt32LE(i + 6);
            var original = source.toString("utf8", offset, source.indexOf(0, offset));
            if (loaded.getFeaturesArray(i).join(",") !== original) {
                throw new Error("特徴の差分が生じた語 ID " + i);
            }
        }
        expect(loaded.getFeaturesArray(0)).to.eql(first);
        expect(loaded.getFeatures("0")).to.equal(first.join(","));
        expect(loaded._packed).to.equal(packed);
        expect(source.equals(loaded.pos_buffer.buffer)).to.equal(true);
        expect(loaded._packed).to.equal(null);
        expect(loaded.getFeatures(0)).to.equal(first.join(","));
    });
});
