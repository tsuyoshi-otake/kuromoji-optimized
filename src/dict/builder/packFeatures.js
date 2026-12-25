"use strict";

var fs = require("fs");
var zlib = require("zlib");
var PackedFeatures = require("../PackedFeatures");

// 実行時は展開したバッファをそのまま参照できるよう、配布前に品詞表と語の位置を作る。
function packFeatures(input) {
    var tags = new Map();
    var words = Buffer.allocUnsafe(input.length);
    var offsets = [];
    var length = 0;
    for (var start = 0; start < input.length;) {
        var end = input.indexOf(0, start);
        if (end < 0) {
            throw new Error("IPADIC の語が途中で切れています");
        }
        var fields = input.toString("utf8", start, end).split(",");
        if (fields.length !== 10 || !fields[7] || !fields[9]) {
            throw new Error("IPADIC の標準形式と一致しない語があります");
        }
        var tag = fields.slice(1, 7).join(",");
        if (!tags.has(tag)) {
            tags.set(tag, tags.size);
        }
        offsets.push(length);
        words.writeUInt16LE(tags.get(tag), length);
        length += 2;
        var row = fields[0] + "," + fields[8];
        var pronunciation = fields[8] === fields[9] ? "" : fields[9];
        if (fields[0] !== fields[7] || pronunciation) {
            row += "," + (fields[0] === fields[7] ? "" : fields[7]);
        }
        if (pronunciation) {
            row += "," + pronunciation;
        }
        length += words.write(row, length, "utf8");
        start = end + 1;
    }
    var table = Buffer.from(Array.from(tags.keys()).join("\0") + "\0");
    var header = Buffer.allocUnsafe(16 + 4 * (offsets.length + 1));
    header.writeUInt32LE(PackedFeatures.MAGIC, 0);
    header.writeUInt32LE(input.length, 4);
    header.writeUInt32LE(offsets.length, 8);
    header.writeUInt32LE(tags.size, 12);
    offsets.push(length);
    for (var i = 0; i < offsets.length; i++) {
        header.writeUInt32LE(header.length + table.length + offsets[i], 16 + 4 * i);
    }
    return Buffer.concat([header, table, words.subarray(0, length)]);
}

if (require.main === module) {
    var input = zlib.gunzipSync(fs.readFileSync(process.argv[2]));
    var packed = packFeatures(input);
    if (!input.equals(new PackedFeatures(packed).unpack().buffer)) {
        throw new Error("品詞データを元の辞書と照合できませんでした");
    }
    fs.writeFileSync(process.argv[3], zlib.gzipSync(packed));
}

module.exports = packFeatures;
