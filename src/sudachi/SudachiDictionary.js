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

// Length of a string pointer is in its upper 5 bits, and the others are position in Strings block.
// Longer strings are aligned, and spare bits of the position are used for the length.
var MAX_SIMPLE_LENGTH = 20;

// Flag in word_kinds: the last word of the same surface form
var LAST_WORD = 0x8000;

// Flags of details
var HAS_BASIC_FORM = 1;  // Otherwise the basic form is the word itself
var HAS_NORMALIZED_FORM = 1 << 1;  // Otherwise it is the word itself, or
var IS_NORMALIZED_BY_BASIC_FORM = 1 << 2;  // that of the basic form
var HAS_B_UNITS = 1 << 3;
var HAS_A_UNITS = 1 << 4;  // Otherwise A units are made by splitting B units

// Position of details is stored for every this number of words
var DETAILS_INTERVAL = 8;

/**
 * SudachiDictionary holds a dictionary of Sudachi in a small amount of memory.
 *
 * word_id is a serial number, and words of the same surface form have successive ones. What is necessary to find the
 * best path is in arrays of fixed size items. The others are only necessary for words in the result, so values
 * which can be derived are omitted, and the rest is packed into bytes, which are parsed each time.
 *
 * @param {Object} fields See SudachiDictionaryReader
 * @constructor
 */
function SudachiDictionary(fields) {
    this.version = fields.version;
    this.parts_of_speech = fields.parts_of_speech;  // 4 levels, conjugation type, and conjugation form

    this.trie = fields.trie;  // Uint32Array. Leaves are the first word_id of the surface form.

    // Kind is a combination of left_id, right_id, part of speech, and whether the word has units
    this.word_kinds = fields.word_kinds;  // Uint16Array. word_id -> kind | LAST_WORD
    this.word_costs = fields.word_costs;  // Int16Array
    this.kind_connections = fields.kind_connections;  // Int32Array. kind -> result of ConnectionTable#getConnection
    this.kind_pos_ids = fields.kind_pos_ids;  // Uint16Array. kind -> index in parts_of_speech
    this.kind_has_units = fields.kind_has_units;  // Uint8Array. kind -> 1 if words can be split
    this.connections = fields.connections;  // ConnectionTable

    this.strings = fields.strings;  // Uint16Array
    this.headwords = fields.headwords;  // Int32Array. word_id -> string pointer
    this.readings = fields.readings;
    this.details = fields.details;  // Uint8Array
    this.detail_positions = fields.detail_positions;  // Uint32Array
}

SudachiDictionary.LAST_WORD = LAST_WORD;

SudachiDictionary.prototype._getString = function (pointer) {
    var length = pointer >>> 27;
    var start = pointer & 0x7FFFFFF;
    if (length > MAX_SIMPLE_LENGTH) {
        var bits = length - MAX_SIMPLE_LENGTH;
        length = MAX_SIMPLE_LENGTH + (1 << bits) - 1 + (start >>> 27 - bits);
        start = (start & (1 << 27 - bits) - 1) << bits;
    }
    return String.fromCharCode.apply(null, this.strings.subarray(start, start + length));
};

/**
 * @param {number} word_id
 * @returns {string} Surface form in the dictionary, which is not normalized
 */
SudachiDictionary.prototype.getHeadword = function (word_id) {
    return this._getString(this.headwords[word_id]);
};

SudachiDictionary.prototype.getReading = function (word_id) {
    return this._getString(this.readings[word_id]);
};

SudachiDictionary.prototype.getBasicForm = function (word_id) {
    return this.getHeadword(this._readDetails(word_id).basic_form);
};

SudachiDictionary.prototype.getNormalizedForm = function (word_id) {
    var details = this._readDetails(word_id);
    if (details.is_normalized_by_basic_form) {
        details = this._readDetails(details.basic_form);
    }
    return this.getHeadword(details.normalized_form);
};

/**
 * @param {number} word_id
 * @returns {number} Index in parts_of_speech
 */
SudachiDictionary.prototype.getPosId = function (word_id) {
    return this.kind_pos_ids[this.word_kinds[word_id] & ~LAST_WORD];
};

/**
 * @param {string} fields Comma separated values
 * @returns {number} Index in parts_of_speech, or -1
 */
SudachiDictionary.prototype.findPosId = function (fields) {
    for (var i = 0; i < this.parts_of_speech.length; i++) {
        if (this.parts_of_speech[i].join(",") === fields) {
            return i;
        }
    }
    return -1;
};

/**
 * Get shorter units which the word consists of
 * @param {number} word_id
 * @param {string} mode "A" (the shortest) or "B" (middle)
 * @returns {Array.<{word_id: number, bytes: number}>} bytes is length of the normalized surface form in UTF-8.
 *   The array is empty if the word can not be split.
 */
SudachiDictionary.prototype.getUnits = function (word_id, mode) {
    // Most words in text are short, so do not read their details
    if (this.kind_has_units[this.word_kinds[word_id] & ~LAST_WORD] === 0) {
        return [];
    }
    var details = this._readDetails(word_id);
    if (mode !== "A") {
        return details.b_units;
    }
    if (details.a_units !== null) {
        return details.a_units;
    }
    return this.splitUnits(details.b_units);
};

/**
 * Split B units into A units
 */
SudachiDictionary.prototype.splitUnits = function (b_units) {
    var a_units = [];
    b_units.forEach(function (unit) {
        var units = this.getUnits(unit.word_id, "A");
        if (units.length === 0) {
            a_units.push(unit);
        } else {
            a_units.push.apply(a_units, units);
        }
    }, this);
    return a_units;
};

/**
 * Details of a word are: length of the rest, flags, and values for the flags. Integers are of variable length.
 * The length is 0 if there is nothing.
 */
SudachiDictionary.prototype._readDetails = function (word_id) {
    var bytes = this.details;
    var at = this.detail_positions[Math.floor(word_id / DETAILS_INTERVAL)];
    for (var skip = word_id % DETAILS_INTERVAL; skip > 0; skip--) {
        var length = readInteger();
        at += length;
    }

    var details = {
        basic_form: word_id,
        normalized_form: word_id,
        is_normalized_by_basic_form: false,
        b_units: [],
        a_units: null  // Not stored
    };
    if (readInteger() === 0) {
        return details;
    }
    var flags = bytes[at++];
    if ((flags & HAS_BASIC_FORM) !== 0) {
        details.basic_form = readInteger();
    }
    if ((flags & HAS_NORMALIZED_FORM) !== 0) {
        details.normalized_form = readInteger();
    }
    details.is_normalized_by_basic_form = (flags & IS_NORMALIZED_BY_BASIC_FORM) !== 0;
    if ((flags & HAS_B_UNITS) !== 0) {
        details.b_units = readUnits();
    }
    if ((flags & HAS_A_UNITS) !== 0) {
        details.a_units = readUnits();
    }
    return details;

    function readInteger() {
        var value = 0;
        var shift = 0;
        var byte;
        do {
            byte = bytes[at++];
            value |= (byte & 0x7F) << shift;
            shift += 7;
        } while (byte >= 0x80);
        return value;
    }

    function readUnits() {
        var units = [];
        for (var rest = readInteger(); rest > 0; rest--) {
            units.push({ word_id: readInteger(), bytes: readInteger() });
        }
        return units;
    }
};

/**
 * Writes details in the form which _readDetails() reads.
 * For each word in order of word_id: start(), startUnits() and addUnit() for B and then A if necessary, and finish().
 * @param {number} number_of_words
 * @constructor
 */
function DetailsWriter(number_of_words) {
    this.bytes = new Uint8Array(1 << 20);
    this.length = 0;
    this.positions = new Uint32Array(Math.ceil(number_of_words / DETAILS_INTERVAL));
    this.count = 0;
    this.flags = 0;
    this.values = [];  // Of the current word. It is reused, since a dictionary has millions of words.
}

/**
 * @param {number} basic_form word_id
 * @param {number} normalized_form word_id
 * @param {boolean} is_normalized_by_basic_form true if normalized_form is the same as that of basic_form
 */
DetailsWriter.prototype.start = function (basic_form, normalized_form, is_normalized_by_basic_form) {
    var word_id = this.count++;
    if (word_id % DETAILS_INTERVAL === 0) {
        this.positions[word_id / DETAILS_INTERVAL] = this.length;
    }
    this.flags = 0;
    this.values.length = 0;
    if (basic_form !== word_id) {
        this.flags |= HAS_BASIC_FORM;
        this.values.push(basic_form);
    }
    if (normalized_form !== word_id) {
        if (is_normalized_by_basic_form) {
            this.flags |= IS_NORMALIZED_BY_BASIC_FORM;
        } else {
            this.flags |= HAS_NORMALIZED_FORM;
            this.values.push(normalized_form);
        }
    }
};

/**
 * @param {string} mode "B" if there are any units, or "A" if they are not the same as the result of splitUnits()
 * @param {number} count Number of units
 */
DetailsWriter.prototype.startUnits = function (mode, count) {
    this.flags |= mode === "A" ? HAS_A_UNITS : HAS_B_UNITS;
    this.values.push(count);
};

DetailsWriter.prototype.addUnit = function (word_id, bytes) {
    this.values.push(word_id, bytes);
};

DetailsWriter.prototype.finish = function () {
    if (this.flags === 0) {
        this._writeInteger(0);
        return;
    }
    var size = 1;
    for (var i = 0; i < this.values.length; i++) {
        size += getIntegerSize(this.values[i]);
    }
    this._writeInteger(size);
    this._writeInteger(this.flags);
    for (var k = 0; k < this.values.length; k++) {
        this._writeInteger(this.values[k]);
    }
};

function getIntegerSize(value) {
    return value < 0x80 ? 1 : value < 0x4000 ? 2 : value < 0x200000 ? 3 : value < 0x10000000 ? 4 : 5;
}

DetailsWriter.prototype._writeInteger = function (value) {
    if (this.length + 5 > this.bytes.length) {
        var bytes = new Uint8Array(this.bytes.length * 2);
        bytes.set(this.bytes);
        this.bytes = bytes;
    }
    while (value >= 0x80) {
        this.bytes[this.length++] = value & 0x7F | 0x80;
        value >>>= 7;
    }
    this.bytes[this.length++] = value;
};

/**
 * @returns {Uint8Array}
 */
DetailsWriter.prototype.getBytes = function () {
    return this.bytes.slice(0, this.length);
};

SudachiDictionary.DetailsWriter = DetailsWriter;

module.exports = SudachiDictionary;
