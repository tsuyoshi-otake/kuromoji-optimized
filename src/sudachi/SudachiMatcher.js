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

// Value of a surface form which should not be found
var NO_WORD = 0x7FFFFFFF;

/**
 * Finds every dictionary word that starts at a given position.
 * It is the counterpart of PrefixMatcher for the double array of darts-clone, which is keyed by UTF-8.
 *
 * @param {Uint32Array} trie Its values are 0 to NO_WORD
 * @constructor
 */
function SudachiMatcher(trie) {
    this.trie = trie;

    // Matches of the last search(), in ascending order of length
    this.values = new Int32Array(64);
    this.ends = new Int32Array(64);

    // Trie unit reached by each BMP character from the root (0: no word starts with it)
    this.first_units = new Int32Array(0x10000);
    // NUL is the terminal code of the trie, and surrogates are not characters by themselves
    for (var code = 1; code < 0x10000; code++) {
        if (code < 0xD800 || code > 0xDFFF) {
            this.first_units[code] = this._step(0, code);
        }
    }
}

/**
 * @param {number} unit Content of the trie
 * @returns {number} Offset to children
 */
function getOffset(unit) {
    return unit >>> 10 << ((unit & 0x200) >>> 6);
}

SudachiMatcher.prototype._stepByte = function (at, byte) {
    var child = at ^ getOffset(this.trie[at]) ^ byte;
    // The highest bit is not 0 in leaves
    return (this.trie[child] & 0x800000FF) === byte ? child : 0;
};

/**
 * Follow one code point (1 to 4 bytes in UTF-8)
 * @param {number} at Position in the trie
 * @param {number} code Code point
 * @returns {number} Position in the trie, or 0 if there is no such path
 */
SudachiMatcher.prototype._step = function (at, code) {
    if (code < 0x80) {
        return this._stepByte(at, code);
    }
    if (code < 0x800) {
        at = this._stepByte(at, code >>> 6 | 0xC0);
    } else {
        if (code < 0x10000) {
            at = this._stepByte(at, code >>> 12 | 0xE0);
        } else {
            at = this._stepByte(at, code >>> 18 | 0xF0);
            at = at && this._stepByte(at, code >>> 12 & 0x3F | 0x80);
        }
        at = at && this._stepByte(at, code >>> 6 & 0x3F | 0x80);
    }
    return at && this._stepByte(at, code & 0x3F | 0x80);
};

SudachiMatcher.prototype._grow = function () {
    var values = new Int32Array(this.values.length * 2);
    var ends = new Int32Array(this.ends.length * 2);
    values.set(this.values);
    ends.set(this.ends);
    this.values = values;
    this.ends = ends;
};

/**
 * Search words which start at the position. Results are stored in values and ends.
 * @param {Uint16Array} codes UTF-16 code units
 * @param {number} start Index to start with
 * @param {number} limit Words do not go beyond this index
 * @returns {number} Number of matches
 */
SudachiMatcher.prototype.search = function (codes, start, limit) {
    var trie = this.trie;
    var count = 0;
    var at = 0;
    for (var i = start; i < limit;) {
        var code = codes[i++];
        if (code >= 0xD800 && code <= 0xDFFF) {
            var low = code <= 0xDBFF && i < limit ? codes[i] : 0;
            if (low < 0xDC00 || low > 0xDFFF) {
                break;  // Lone surrogate
            }
            i++;
            at = this._step(at, (code - 0xD800) * 0x400 + (low - 0xDC00) + 0x10000);
        } else if (at === 0) {
            at = this.first_units[code];
        } else if (code === 0) {
            break;
        } else {
            at = this._step(at, code);
        }
        if (at === 0) {
            break;
        }
        var unit = trie[at];
        if ((unit & 0x100) !== 0) {
            var value = trie[at ^ getOffset(unit)] & 0x7FFFFFFF;
            if (value !== NO_WORD) {
                if (count === this.ends.length) {
                    this._grow();
                }
                this.values[count] = value;
                this.ends[count] = i;
                count++;
            }
        }
    }
    return count;
};

SudachiMatcher.NO_WORD = NO_WORD;

module.exports = SudachiMatcher;
