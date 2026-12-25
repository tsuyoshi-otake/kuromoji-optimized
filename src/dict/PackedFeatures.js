"use strict";

var ByteBuffer = require("../util/ByteBuffer");

// IPADIC の品詞表を共有し、基本形と表層形、発音と読みが同一なら一度だけ格納する。
// ヘッダーは識別子・元のバイト数・語数・品詞数。続いて各語の位置、品詞表、各語のデータ。
// 語の位置は tid.dat と同じ順序。元の辞書の語 ID や接続コストは変更しない。
function PackedFeatures(bytes) {
    this.bytes = bytes;
    var view = this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.size = view.getUint32(4, true);
    this.count = view.getUint32(8, true);
    var tagCount = view.getUint32(12, true);
    var start = 16 + 4 * (this.count + 1);
    if (view.getUint32(0, true) !== PackedFeatures.MAGIC || start > bytes.length || !this.count ||
        !tagCount || tagCount > 65536 || view.getUint32(start - 4, true) !== bytes.length) {
        throw new Error("IPADIC の圧縮品詞表が不正です");
    }
    var tags = this.tags = [];
    for (var i = 0; i < tagCount; i++) {
        var end = bytes.indexOf(0, start);
        if (end === -1) {
            throw new Error("IPADIC の品詞表が途中で切れています");
        }
        var tag = decoder.decode(bytes.subarray(start, end)).split(",");
        if (tag.length !== 6) {
            throw new Error("IPADIC の品詞数が不正です");
        }
        tags.push(tag);
        start = end + 1;
    }
    if (view.getUint32(16, true) !== start) {
        throw new Error("IPADIC の語の開始位置が不正です");
    }
    // 不正な参照を遅延デコード時に持ち越さず、読み込みの完了前に検出する。
    for (var j = 0; j < this.count; j++) {
        var next = view.getUint32(20 + j * 4, true);
        if (next < start + 3 || next > bytes.length || view.getUint16(start, true) >= tagCount) {
            throw new Error("IPADIC の語の位置または品詞が不正です");
        }
        start = next;
    }
}

var decoder = new TextDecoder("utf-8");
PackedFeatures.MAGIC = 0x014150ff;

PackedFeatures.prototype.get = function (index) {
    var start = this.view.getUint32(16 + index * 4, true);
    var end = this.view.getUint32(20 + index * 4, true);
    var tag = this.tags[this.view.getUint16(start, true)];
    var word = decoder.decode(this.bytes.subarray(start + 2, end)).split(",");
    return [word[0], tag[0], tag[1], tag[2], tag[3], tag[4], tag[5],
        word[2] || word[0], word[1], word[3] || word[1]];
};

// 互換用。外部から pos_buffer 自体を参照した場合だけ元の並びに戻す。
PackedFeatures.prototype.unpack = function () {
    var result = new ByteBuffer(this.size);
    for (var i = 0; i < this.count; i++) {
        result.putString(this.get(i).join(","));
    }
    result.position = 0;
    return result;
};

module.exports = PackedFeatures;
