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


"use strict";

/**
 * Finds every dictionary word that starts at a given position of a string.
 *
 * The trie is keyed by UTF-8 bytes, but dictionary words can only end on a character
 * boundary. Walking the UTF-16 string directly therefore needs neither an encoded copy
 * of the text nor a byte offset -> character offset mapping.
 *
 * @param {DoubleArray} trie
 * @constructor
 */
function PrefixMatcher(trie) {
    this.base = trie.bc.getBaseBuffer();
    this.check = trie.bc.getCheckBuffer();

    // Matches of the last search(), in ascending order of length
    this.trie_ids = new Int32Array(64);
    this.ends = new Int32Array(64);

    // Trie node reached by each BMP character from the root (-1: no word starts with it)
    this.first_nodes = this._buildFirstNodes();
}

PrefixMatcher.prototype._buildFirstNodes = function () {
    var nodes = new Int32Array(0x10000).fill(-1);
    // NUL is the terminal code of the trie, and surrogates are not characters by themselves
    for (var code = 1; code < 0x10000; code++) {
        if (code < 0xD800 || code > 0xDFFF) {
            nodes[code] = this._step(0, code);
        }
    }
    return nodes;
};

/**
 * Follow one code point (1 to 4 bytes in UTF-8)
 * @param {number} parent Trie node
 * @param {number} code Code point
 * @returns {number} Trie node, or -1 if there is no such path
 */
PrefixMatcher.prototype._step = function (parent, code) {
    var base = this.base;
    var check = this.check;
    var child;
    if (code < 0x80) {
        child = base[parent] + code;
        return check[child] === parent ? child : -1;
    }
    if (code < 0x800) {
        child = base[parent] + (code >>> 6 | 0xC0);
    } else {
        if (code < 0x10000) {
            child = base[parent] + (code >>> 12 | 0xE0);
        } else {
            child = base[parent] + (code >>> 18 | 0xF0);
            if (check[child] !== parent) {
                return -1;
            }
            parent = child;
            child = base[parent] + (code >>> 12 & 0x3F | 0x80);
        }
        if (check[child] !== parent) {
            return -1;
        }
        parent = child;
        child = base[parent] + (code >>> 6 & 0x3F | 0x80);
    }
    if (check[child] !== parent) {
        return -1;
    }
    parent = child;
    child = base[parent] + (code & 0x3F | 0x80);
    return check[child] === parent ? child : -1;
};

PrefixMatcher.prototype._grow = function () {
    var trie_ids = new Int32Array(this.trie_ids.length * 2);
    var ends = new Int32Array(this.ends.length * 2);
    trie_ids.set(this.trie_ids);
    ends.set(this.ends);
    this.trie_ids = trie_ids;
    this.ends = ends;
};

/**
 * Search words which start at the position. Results are stored in trie_ids and ends.
 * @param {string} text
 * @param {number} start Index of UTF-16 code unit to start with
 * @param {number} limit Words do not go beyond this index
 * @returns {number} Number of matches
 */
PrefixMatcher.prototype.search = function (text, start, limit) {
    var base = this.base;
    var check = this.check;
    var count = 0;
    var i = start;
    var node = 0;

    while (i < limit) {
        var code = text.charCodeAt(i++);
        if (code >= 0xD800 && code <= 0xDFFF) {
            var low = code <= 0xDBFF && i < limit ? text.charCodeAt(i) : 0;
            if (low < 0xDC00 || low > 0xDFFF) {
                break;  // Lone surrogate
            }
            i++;
            node = this._step(node, (code - 0xD800) * 0x400 + (low - 0xDC00) + 0x10000);
        } else if (node === 0) {
            node = this.first_nodes[code];
        } else if (code >= 0x800) {
            // Inlined _step() for 3 bytes characters, which are most of Japanese text
            var child = base[node] + (code >>> 12 | 0xE0);
            if (check[child] !== node) {
                break;
            }
            node = child;
            child = base[node] + (code >>> 6 & 0x3F | 0x80);
            if (check[child] !== node) {
                break;
            }
            node = child;
            child = base[node] + (code & 0x3F | 0x80);
            if (check[child] !== node) {
                break;
            }
            node = child;
        } else if (code === 0) {
            break;
        } else {
            node = this._step(node, code);
        }
        if (node < 0) {
            break;
        }

        var terminal = base[node];  // + TERM_CODE (0)
        if (check[terminal] === node) {
            var value = base[terminal];
            if (value <= 0) {
                if (count === this.ends.length) {
                    this._grow();
                }
                this.trie_ids[count] = -value - 1;
                this.ends[count] = i;
                count++;
            }
        }
    }
    return count;
};

module.exports = PrefixMatcher;
