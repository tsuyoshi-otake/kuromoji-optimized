"use strict";

// Makes a small binary dictionary of Sudachi (format version 1) for tests

const PAGE = 4096;
// Unknown words in characters.js have IDs of the real dictionary
const MATRIX_SIZE = 5981;
// All connections cost 0, except for those to this left_id
const COSTLY_LEFT_ID = 2;
const COSTLY_CONNECTION = 7000;

function varint(value) {
    const bytes = [];
    while (value >= 0x80) {
        bytes.push(value % 0x80 | 0x80);
        value = Math.floor(value / 0x80);
    }
    bytes.push(value);
    return Buffer.from(bytes);
}

function lengthPrefixed(string) {
    const bytes = Buffer.from(string, "latin1");
    return Buffer.concat([varint(bytes.length), bytes]);
}

// Double array of darts-clone. Each node has its own area of 256 units for children, so it is large but simple.
function buildTrie(entries) {
    const root = { children: new Map() };
    for (const [key, value] of entries) {
        let node = root;
        for (const byte of Buffer.from(key, "utf8")) {
            if (!node.children.has(byte)) {
                node.children.set(byte, { children: new Map() });
            }
            node = node.children.get(byte);
        }
        node.value = value;
    }
    const units = [];
    let areas = 1;
    (function put(node, at, label) {
        const base = 0x100 * areas++;
        units[at] = (((at ^ base) << 10) | (node.value === undefined ? 0 : 0x100) | label) >>> 0;
        if (node.value !== undefined) {
            units[base] = (0x80000000 | node.value) >>> 0;
        }
        node.children.forEach((child, byte) => put(child, base ^ byte, byte));
    })(root, 0, 0);
    return Buffer.from(Uint32Array.from({ length: 0x100 * areas }, (_, i) => units[i] || 0).buffer);
}

/**
 * @param {Array.<Object>} words { surface, headword, reading, normalized, basic, pos, cost, a, b, hidden, is_costly }
 *   normalized, basic, a and b refer to headwords of other words.
 *   Words without surface are not in the index, and only referred to by other words.
 *   is_costly makes connections from any preceding word expensive.
 * @returns {ArrayBuffer}
 */
module.exports = function buildDictionary(words, version) {
    const parts_of_speech = [];
    const pos_ids = new Map();
    const addPos = (pos) => {
        if (!pos_ids.has(pos)) {
            pos_ids.set(pos, parts_of_speech.length);
            parts_of_speech.push(pos.split(","));
        }
        return pos_ids.get(pos);
    };

    // Strings, whose pointers have length in upper bits
    let strings = "";
    const addString = (string) => {
        const bits = string.length <= 20 ? 0 : Math.floor(Math.log2(string.length - 19));
        strings = strings.padEnd(Math.ceil(strings.length / (1 << bits)) * (1 << bits), "\0");
        const start = strings.length;
        strings += string;
        if (bits === 0) {
            return (string.length << 27 | start) >>> 0;
        }
        return ((20 + bits) * 0x8000000 + ((string.length - 19 - (1 << bits)) << 27 - bits) + (start >> bits)) >>> 0;
    };

    const ids = new Map();
    let next = 4;  // Units of 8 bytes
    words.forEach((word) => {
        word.id = next;
        ids.set(word.headword || word.surface, next);
        next += Math.ceil((32 + 4 * ((word.a || []).length + (word.b || []).length)) / 8);
    });
    const entries = Buffer.alloc(next * 8);
    const refer = (headword, word) => headword === undefined ? word.id : ids.get(headword);
    const same = (word) => word.a && word.b && word.a.join() === word.b.join();
    words.forEach((word) => {
        const at = word.id * 8;
        const connection_id = word.hidden || word.surface === undefined ? -1 : 1;
        entries.writeInt16LE(word.is_costly ? COSTLY_LEFT_ID : connection_id, at);
        entries.writeInt16LE(connection_id, at + 2);
        entries.writeInt16LE(word.cost || 0, at + 4);
        entries.writeInt16LE(addPos(word.pos || "名詞,普通名詞,一般,*,*,*"), at + 6);
        entries.writeUInt32LE(addString(word.headword || word.surface), at + 8);
        entries.writeUInt32LE(addString(word.reading || ""), at + 12);
        entries.writeInt32LE(refer(word.normalized, word), at + 16);
        entries.writeInt32LE(refer(word.basic, word), at + 20);
        entries.writeUInt16LE(Buffer.byteLength(word.surface || ""), at + 24);
        const b = word.b || [];
        const a = same(word) ? [] : word.a || [];
        entries[at + 27] = b.length;
        entries[at + 28] = same(word) ? 255 : a.length;
        b.concat(a).forEach((headword, i) => entries.writeInt32LE(ids.get(headword), at + 32 + 4 * i));
    });

    // The first position is not used, as in the real one
    const pointers = [Buffer.from([0])];
    let pointers_size = 1;
    const leaves = [];
    new Set(words.map((word) => word.surface).filter((surface) => surface !== undefined)).forEach((surface) => {
        const same_words = words.filter((word) => word.surface === surface);
        const bytes = [varint(same_words.length)];
        same_words.reduce((last, word) => {
            bytes.push(varint(word.id - last));
            return word.id;
        }, 0);
        leaves.push([surface, pointers_size]);
        pointers.push(...bytes);
        pointers_size += Buffer.concat(bytes).length;
    });

    ["名詞,数詞,*,*,*,*", "補助記号,一般,*,*,*,*", "空白,*,*,*,*,*", "名詞,普通名詞,サ変可能,*,*,*",
        "名詞,固有名詞,一般,*,*,*", "名詞,固有名詞,人名,一般,*,*", "名詞,固有名詞,地名,一般,*,*",
        "感動詞,一般,*,*,*,*", "名詞,普通名詞,一般,*,*,*"].forEach(addPos);
    const pos = [parts_of_speech.length];
    parts_of_speech.forEach((fields) => fields.forEach((field) => {
        pos.push(field.length, ...Array.from(field, (ch) => ch.charCodeAt(0)));
    }));

    const matrix = Buffer.alloc(4 + 2 * MATRIX_SIZE * MATRIX_SIZE);
    matrix.writeInt16LE(MATRIX_SIZE, 0);
    matrix.writeInt16LE(MATRIX_SIZE, 2);
    for (let right_id = 0; right_id < MATRIX_SIZE; right_id++) {
        matrix.writeInt16LE(COSTLY_CONNECTION, 4 + 2 * (COSTLY_LEFT_ID * MATRIX_SIZE + right_id));
    }

    const blocks = {
        ConnMatrix: matrix,
        POS: Buffer.from(Uint16Array.from(pos).buffer),
        WordPointers: Buffer.concat(pointers),
        TrieIndex: buildTrie(leaves),
        Strings: Buffer.from(strings, "utf16le"),
        Entries: entries
    };
    const fixed = Buffer.alloc(40);
    fixed.write("SudachiBinaryDic", "latin1");
    fixed.writeUInt32LE(version || 1, 16);
    const header = [fixed, lengthPrefixed("test"), lengthPrefixed("test-1"), lengthPrefixed(""),
        varint(words.length), varint(words.length), varint(Object.keys(blocks).length)];
    let position = PAGE;
    const starts = {};
    Object.keys(blocks).forEach((name) => {
        starts[name] = position;
        header.push(lengthPrefixed(name), varint(position), varint(blocks[name].length));
        position = Math.ceil((position + blocks[name].length) / PAGE) * PAGE;
    });
    const file = new Uint8Array(position);
    file.set(Buffer.concat(header));
    Object.keys(blocks).forEach((name) => file.set(blocks[name], starts[name]));
    return file.buffer;
};
