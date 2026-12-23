"use strict";

// Build binary dictionary files (dict/*.dat.gz) from mecab-ipadic.
//
// Note that word_id depends on the order of words. This script always generates the same files, but
// word_id differs from the files in the repository, which are the same as the original kuromoji.js.

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const IPADic = require("mecab-ipadic-seed");
const kuromoji = require("../src/kuromoji.js");

const DICT_DIR = process.argv[2] || path.join(__dirname, "..", "dict");

function write(name, array) {
    const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    const gzipped = zlib.gzipSync(bytes, { level: 9, memLevel: 9 });
    fs.writeFileSync(path.join(DICT_DIR, name + ".dat.gz"), gzipped);
    console.log(`${name}.dat.gz: ${bytes.length} -> ${gzipped.length} bytes`);
}

// IPADic#readTokenInfo reads files concurrently, so the order of words changes every time
async function readTokenInfo(seed, callback) {
    for (const reader of seed.tokenInfoDictionaries.readers) {
        await reader.read(callback);
    }
}

async function main() {
    const seed = new IPADic();
    const builder = kuromoji.dictionaryBuilder();

    console.log("Reading seed dictionary ...");
    await Promise.all([
        readTokenInfo(seed, (line) => builder.addTokenInfoDictionary(line)),
        seed.readMatrixDef((line) => builder.putCostMatrixLine(line)),
        seed.readUnkDef((line) => builder.putUnkDefLine(line)),
        seed.readCharDef((line) => builder.putCharDefLine(line))
    ]);

    console.log("Building binary dictionary ...");
    const dic = builder.build();
    const known = dic.token_info_dictionary;
    const unknown = dic.unknown_dictionary;
    const char_def = unknown.character_definition;

    fs.mkdirSync(DICT_DIR, { recursive: true });
    write("base", dic.trie.bc.getBaseBuffer());
    write("check", dic.trie.bc.getCheckBuffer());
    write("tid", known.dictionary.buffer);
    write("tid_pos", known.pos_buffer.buffer);
    write("tid_map", known.targetMapToBuffer());
    write("cc", dic.connection_costs.buffer);
    write("unk", unknown.dictionary.buffer);
    write("unk_pos", unknown.pos_buffer.buffer);
    write("unk_map", unknown.targetMapToBuffer());
    write("unk_char", char_def.character_category_map);
    write("unk_compat", char_def.compatible_category_map);
    write("unk_invoke", char_def.invoke_definition_map.toBuffer());
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
