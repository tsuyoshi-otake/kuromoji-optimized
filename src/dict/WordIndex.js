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
 * Read-only map from trie_id (or class_id of unknown words) to words.
 *
 * All that is necessary to build a lattice is packed into one array, so that words which have
 * the same surface form are next to each other on memory:
 *   number of words, { token_info_id, left_id | right_id << 16, word_cost } ...
 *
 * @param {Uint8Array} target_map_buffer Content of tid_map.dat or unk_map.dat, which consists of 32 bit integers:
 *   number of keys, { key, number of values, token_info_id ... } ...
 * @param {Uint8Array} dictionary_buffer Content of tid.dat or unk.dat
 * @constructor
 */
function WordIndex(target_map_buffer, dictionary_buffer) {
    var source = toArray(Int32Array, target_map_buffer);
    var info = toArray(Int16Array, dictionary_buffer);  // 5 shorts for each word

    // Keys out of range (words missing in the trie are stored as -1) never match
    var max_key = -1;
    var size = 1;
    var from, key, count;
    for (from = 1; from + 1 < source.length; from += 2 + count) {
        key = source[from];
        count = source[from + 1];
        if (key >= 0 && count > 0) {
            max_key = Math.max(max_key, key);
            size += 1 + 3 * count;
        }
    }

    this.positions = new Int32Array(max_key + 1);  // 0: no such key
    this.data = new Int32Array(size);

    var to = 1;
    for (from = 1; from + 1 < source.length; from += 2 + count) {
        key = source[from];
        count = source[from + 1];
        if (key >= 0 && count > 0) {
            this.positions[key] = to;
            this.data[to++] = count;
            for (var i = 0; i < count; i++) {
                var token_info_id = source[from + 2 + i];
                var at = token_info_id >> 1;
                this.data[to++] = token_info_id;
                this.data[to++] = info[at] & 0xFFFF | info[at + 1] << 16;
                this.data[to++] = info[at + 2];
            }
        }
    }
}

function toArray(TypedArray, bytes) {
    if (bytes.byteOffset % TypedArray.BYTES_PER_ELEMENT !== 0) {
        bytes = bytes.slice();
    }
    return new TypedArray(bytes.buffer, bytes.byteOffset, Math.floor(bytes.length / TypedArray.BYTES_PER_ELEMENT));
}

/**
 * @param {number} key
 * @returns {number} Position in data where the number of words is. 0 if not found.
 */
WordIndex.prototype.find = function (key) {
    return key < this.positions.length ? this.positions[key] : 0;
};

/**
 * Convert to a plain object, in the same form as TokenInfoDictionary#target_map
 * @returns {Object.<number, Array.<number>>}
 */
WordIndex.prototype.toTargetMap = function () {
    var target_map = {};
    for (var key = 0; key < this.positions.length; key++) {
        var at = this.positions[key];
        if (at !== 0) {
            var token_info_ids = [];
            for (var i = 0; i < this.data[at]; i++) {
                token_info_ids.push(this.data[at + 1 + 3 * i]);
            }
            target_map[key] = token_info_ids;
        }
    }
    return target_map;
};

module.exports = WordIndex;
