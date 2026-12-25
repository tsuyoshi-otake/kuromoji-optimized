/*
 * Copyright 2026 kuromoji-optimized contributors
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

"use strict";

var SudachiDictionary = require("./SudachiDictionary");
var SudachiMatcher = require("./SudachiMatcher");
var ConnectionTable = require("./ConnectionTable");
var characters = require("./characters");
var DetailsWriter = SudachiDictionary.DetailsWriter;
var LAST_WORD = SudachiDictionary.LAST_WORD;
var NO_WORD = SudachiMatcher.NO_WORD;

var MAGIC = "SudachiBinaryDic";
var SUPPORTED_VERSION = 1;
var HEADER_SIZE = 4096;

// Words are referred to by their position in Entries block, divided by this
var ENTRY_UNIT = 8;
var MIN_ENTRY_SIZE = 32;

// Number of units for A is stored as this value if they are the same as B
var SAME_AS_B = 255;

var IS_LEAF = 0x80000000;

/**
 * SudachiDictionaryReader converts system.dic (binary dictionary of Sudachi, format version 1) to SudachiDictionary.
 * Blocks are read one after another, and those to be converted are released soon, to use less memory.
 *
 * @param {Object} source
 * @param {number} source.size File size
 * @param {function(number, number): Promise.<Uint8Array>} source.read Read a part of the file: function (start, size).
 *   The array may be a view of a larger buffer. The reader modifies its content, so others must not use it.
 * @constructor
 */
function SudachiDictionaryReader(source) {
    this.source = source;
    this.header = null;
    this.fields = {};  // Of SudachiDictionary
}

/**
 * @returns {Promise.<SudachiDictionary>}
 */
SudachiDictionaryReader.prototype.read = function () {
    var self = this;
    var fields = this.fields;
    var kinds;
    return this.source.read(0, Math.min(HEADER_SIZE, this.source.size)).then(function (bytes) {
        self.header = readHeader(bytes, self.source.size);
        fields.version = self.header.reference;
        return self._readBlock("POS");
    }).then(function (bytes) {
        fields.parts_of_speech = readPartsOfSpeech(viewAs(Uint16Array, bytes));
        return self._readBlock("TrieIndex");
    }).then(function (bytes) {
        fields.trie = viewAs(Uint32Array, detach(bytes));
        return self._readBlock("WordPointers");
    }).then(function (word_pointers) {
        return self._readBlock("Entries").then(function (bytes) {
            var entries = new Entries(bytes);
            var words = self._numberWords(entries, word_pointers);
            release(word_pointers);
            kinds = self._convertEntries(entries, words);
            release(bytes);
        });
    }).then(function () {
        return self._readBlock("ConnMatrix");
    }).then(function (bytes) {
        self._convertConnections(viewAs(Int16Array, bytes), kinds);
        release(bytes);
        return self._readBlock("Strings");
    }).then(function (bytes) {
        fields.strings = viewAs(Uint16Array, detach(bytes));
        return new SudachiDictionary(fields);
    });
};

SudachiDictionaryReader.prototype._readBlock = function (name) {
    var block = this.header.blocks[name];
    return this.source.read(block.start, block.size);
};

function viewAs(TypedArray, bytes) {
    return new TypedArray(bytes.buffer, bytes.byteOffset, bytes.length / TypedArray.BYTES_PER_ELEMENT);
}

function hasOwnBuffer(bytes) {
    return bytes.length === bytes.buffer.byteLength;
}

/**
 * @returns {Uint8Array} The same content which does not retain a larger buffer
 */
function detach(bytes) {
    return hasOwnBuffer(bytes) ? bytes : bytes.slice();
}

/**
 * Free memory without waiting for garbage collection if possible, since blocks are large. The array becomes empty.
 */
function release(bytes) {
    if (hasOwnBuffer(bytes) && typeof bytes.buffer.transfer === "function") {
        bytes.buffer.transfer(0);
    }
}

function ByteReader(bytes, position) {
    this.bytes = bytes;
    this.position = position;
}

ByteReader.prototype.readInteger = function () {
    var value = 0;
    var unit = 1;
    var byte;
    do {
        byte = this.bytes[this.position++];
        value += (byte & 0x7F) * unit;
        unit *= 0x80;
    } while (byte >= 0x80);
    return value;
};

ByteReader.prototype.readString = function () {
    var length = this.readInteger();
    var string = "";
    for (var i = 0; i < length; i++) {
        string += String.fromCharCode(this.bytes[this.position++]);
    }
    return string;
};

function readHeader(bytes, file_size) {
    if (String.fromCharCode.apply(null, bytes.subarray(0, MAGIC.length)) !== MAGIC) {
        throw new Error("Not a binary dictionary of Sudachi, or its format is not supported");
    }
    // 64 bit integers: version, creation time, flags
    var version = bytes[MAGIC.length];
    if (version !== SUPPORTED_VERSION) {
        throw new Error("Unsupported format version of Sudachi dictionary: " + version);
    }
    var reader = new ByteReader(bytes, MAGIC.length + 24);
    var header = { signature: reader.readString(), reference: reader.readString(), comment: reader.readString() };
    reader.readInteger();  // Number of words in the trie
    reader.readInteger();  // Number of all words
    header.blocks = {};
    for (var count = reader.readInteger(); count > 0; count--) {
        var name = reader.readString();
        header.blocks[name] = { start: reader.readInteger(), size: reader.readInteger() };
    }
    ["ConnMatrix", "POS", "WordPointers", "TrieIndex", "Strings", "Entries"].forEach(function (required) {
        var block = header.blocks[required];
        if (block === undefined || block.start + block.size > file_size) {
            throw new Error("Sudachi dictionary is broken: " + required);
        }
    });
    return header;
}

function readPartsOfSpeech(shorts) {
    var at = 1;
    var parts_of_speech = [];
    for (var count = shorts[0]; count > 0; count--) {
        var fields = [];
        for (var i = 0; i < 6; i++) {
            var length = shorts[at++];
            fields.push(String.fromCharCode.apply(null, shorts.subarray(at, at + length)));
            at += length;
        }
        parts_of_speech.push(fields);
    }
    return parts_of_speech;
}

/**
 * Entries block. Each entry consists of
 *   left_id, right_id, cost, part of speech (short),
 *   headword, reading (string pointers), normalized form, basic form (entries),
 *   length in UTF-8 (short), number of units for C, B and A, and others (byte), and units (entries)
 */
function Entries(bytes) {
    this.shorts = viewAs(Int16Array, bytes);
    this.ints = viewAs(Int32Array, bytes);
    this.bytes = bytes;
    this.is_numbered = new Uint8Array(Math.ceil(bytes.length / ENTRY_UNIT / 8));  // 1 bit for each entry
}

/**
 * Give a word_id to the entry. It is stored in place of the headword, not to make a large table.
 * @returns {boolean} false if the entry already has a word_id
 */
Entries.prototype.setWordId = function (entry, word_id) {
    if (!(entry > 0 && (entry * ENTRY_UNIT + MIN_ENTRY_SIZE) <= this.bytes.length)) {
        throw new Error("Sudachi dictionary is broken: no word at " + entry);
    }
    var bit = 1 << (entry & 7);
    if ((this.is_numbered[entry >> 3] & bit) !== 0) {
        return false;
    }
    this.is_numbered[entry >> 3] |= bit;
    this.ints[entry * 2 + 2] = word_id;
    return true;
};

Entries.prototype.getWordId = function (entry) {
    return this.ints[entry * 2 + 2];
};

/**
 * @returns {number} String pointer. It is lost after setWordId().
 */
Entries.prototype.getHeadword = function (entry) {
    return this.ints[entry * 2 + 2];
};

/**
 * @returns {boolean} false if the word is only referred to by other words
 */
Entries.prototype.isIndexed = function (entry) {
    return this.shorts[entry * 4] >= 0;
};

Entries.prototype.getNormalizedForm = function (entry) {
    return this.ints[entry * 2 + 4];
};

Entries.prototype.getBasicForm = function (entry) {
    return this.ints[entry * 2 + 5];
};

Entries.prototype.getByteLength = function (entry) {
    return this.shorts[entry * 4 + 12] & 0xFFFF;
};

/**
 * Units are ints[start] to ints[start + count - 1], which are entries
 * @param {string} mode "A" or "B"
 */
Entries.prototype.getUnitsStart = function (entry, mode) {
    var at = entry * ENTRY_UNIT + 26;
    var start = entry * 2 + 8 + this.bytes[at];
    return mode === "A" && this.bytes[at + 2] !== SAME_AS_B ? start + this.bytes[at + 1] : start;
};

Entries.prototype.getUnitsCount = function (entry, mode) {
    var at = entry * ENTRY_UNIT + 26;
    return mode === "A" && this.bytes[at + 2] !== SAME_AS_B ? this.bytes[at + 2] : this.bytes[at + 1];
};

/**
 * @returns {boolean} true if A units are what B units are split into. See SudachiDictionary#splitUnits.
 */
Entries.prototype.isSplitOfB = function (entry) {
    var ints = this.ints;
    var a = this.getUnitsStart(entry, "A");
    var a_end = a + this.getUnitsCount(entry, "A");
    var b = this.getUnitsStart(entry, "B");
    var b_end = b + this.getUnitsCount(entry, "B");
    for (; b < b_end; b++) {
        var count = this.getUnitsCount(ints[b], "A");
        if (count === 0 && ints[a++] !== ints[b]) {
            return false;
        }
        var start = this.getUnitsStart(ints[b], "A");
        for (var i = 0; i < count; i++) {
            if (ints[a++] !== ints[start + i]) {
                return false;
            }
        }
    }
    return a === a_end;
};

/**
 * Gives a serial number to each combination of two integers, which are less than 32768
 */
function Numbering() {
    this.numbers = new Map();
}

Numbering.prototype.get = function (a, b) {
    var key = a << 15 | b;
    var number = this.numbers.get(key);
    if (number === undefined) {
        number = this.numbers.size;
        this.numbers.set(key, number);
    }
    return number;
};

/**
 * Give words serial numbers, so that words of the same surface form are successive. They replace leaves of the trie.
 * Words which can not be found by surface forms follow, if they are referred to by other words.
 * Headwords are set to the fields here, since entries lose them.
 * @returns {Object} entries: word_id -> entry, last_words: word_id -> 1 if it is the last word of the surface form
 */
SudachiDictionaryReader.prototype._numberWords = function (entries, word_pointers) {
    var trie = this.fields.trie;
    var order = new Int32Array(Math.floor(entries.bytes.length / MIN_ENTRY_SIZE));
    var headwords = new Int32Array(order.length);
    var last_words = new Uint8Array(order.length);
    var count = 0;

    function add(entry) {
        var headword = entries.getHeadword(entry);
        if (entries.setWordId(entry, count)) {
            order[count] = entry;
            headwords[count] = headword;
            count++;
        }
    }

    function addUnits(entry, mode) {
        var start = entries.getUnitsStart(entry, mode);
        for (var i = entries.getUnitsCount(entry, mode) - 1; i >= 0; i--) {
            add(entries.ints[start + i]);
        }
    }

    var reader = new ByteReader(word_pointers, 0);
    for (var i = 0; i < trie.length; i++) {
        if (trie[i] >= IS_LEAF) {
            var first = count;
            reader.position = trie[i] - IS_LEAF;
            var entry = 0;
            for (var rest = reader.readInteger(); rest > 0; rest--) {
                entry += reader.readInteger();
                if (entries.isIndexed(entry)) {
                    add(entry);
                }
            }
            trie[i] = IS_LEAF + (count > first ? first : NO_WORD);
            if (count > first) {
                last_words[count - 1] = 1;
            }
        }
    }
    for (var word_id = 0; word_id < count; word_id++) {
        add(entries.getNormalizedForm(order[word_id]));
        add(entries.getBasicForm(order[word_id]));
        addUnits(order[word_id], "B");
        addUnits(order[word_id], "A");
    }
    this.fields.headwords = headwords.slice(0, count);
    return { entries: order.subarray(0, count), last_words: last_words };
};

/**
 * @returns {Array.<Array.<number>>} Kinds of words. The first two values of each are left_id and right_id.
 */
SudachiDictionaryReader.prototype._convertEntries = function (entries, words) {
    var count = words.entries.length;
    var word_kinds = new Uint16Array(count);
    var word_costs = new Int16Array(count);
    var readings = new Int32Array(count);
    var details = new DetailsWriter(count);
    var connections = new Numbering();
    var kinds = new Numbering();
    var kind_values = [];  // [left_id, right_id, index of part of speech, 1 if words have units]

    function addUnits(entry, mode) {
        var start = entries.getUnitsStart(entry, mode);
        var end = start + entries.getUnitsCount(entry, mode);
        details.startUnits(mode, end - start);
        for (var i = start; i < end; i++) {
            details.addUnit(entries.getWordId(entries.ints[i]), entries.getByteLength(entries.ints[i]));
        }
    }

    for (var word_id = 0; word_id < count; word_id++) {
        var entry = words.entries[word_id];
        var left_id = entries.shorts[entry * 4];
        var right_id = entries.shorts[entry * 4 + 1];
        var pos_id = entries.shorts[entry * 4 + 3];
        // IDs of words which are not indexed are -1
        var has_units = entries.getUnitsCount(entry, "A") + entries.getUnitsCount(entry, "B") > 0 ? 1 : 0;
        var kind = kinds.get(connections.get(left_id + 1, right_id + 1), pos_id << 1 | has_units);
        if (kind === kind_values.length) {
            if (kind === LAST_WORD) {
                throw new Error("Sudachi dictionary has too many kinds of words");
            }
            kind_values.push([left_id, right_id, pos_id, has_units]);
        }
        word_kinds[word_id] = kind | (words.last_words[word_id] === 1 ? LAST_WORD : 0);
        word_costs[word_id] = entries.shorts[entry * 4 + 2];
        readings[word_id] = entries.ints[entry * 2 + 3];

        var normalized_form = entries.getNormalizedForm(entry);
        var basic_form = entries.getBasicForm(entry);
        details.start(entries.getWordId(basic_form), entries.getWordId(normalized_form),
            basic_form !== entry && entries.getNormalizedForm(basic_form) === normalized_form);
        if (entries.getUnitsCount(entry, "B") > 0) {
            addUnits(entry, "B");
        }
        if (!entries.isSplitOfB(entry)) {
            addUnits(entry, "A");
        }
        details.finish();
    }

    var fields = this.fields;
    fields.word_kinds = word_kinds;
    fields.word_costs = word_costs;
    fields.readings = readings;
    fields.details = details.getBytes();
    fields.detail_positions = details.positions;
    fields.kind_pos_ids = Uint16Array.from(kind_values, function (values) {
        return values[2];
    });
    fields.kind_has_units = Uint8Array.from(kind_values, function (values) {
        return values[3];
    });
    return kind_values;
};

/**
 * @param {Int16Array} shorts Number of right_id, number of left_id, and the matrix
 */
SudachiDictionaryReader.prototype._convertConnections = function (shorts, kinds) {
    var right_size = shorts[0];
    var left_size = shorts[1];
    var used_lefts = new Uint8Array(left_size);
    var used_rights = new Uint8Array(right_size);
    characters.getConnectionIds().forEach(function (id) {
        used_lefts[id] = used_rights[id] = 1;
    });
    // Words which are only referred to by other words do not have connection IDs
    kinds.forEach(function (kind) {
        if (kind[0] >= 0) {
            used_lefts[kind[0]] = 1;
            used_rights[kind[1]] = 1;
        }
    });
    var table = new ConnectionTable(shorts.subarray(2, 2 + left_size * right_size), right_size, used_lefts, used_rights);
    this.fields.connections = table;
    this.fields.kind_connections = Int32Array.from(kinds, function (kind) {
        return kind[0] >= 0 ? table.getConnection(kind[0], kind[1]) : 0;
    });
};

module.exports = SudachiDictionaryReader;
