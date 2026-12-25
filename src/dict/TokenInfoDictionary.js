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

var ByteBuffer = require("../util/ByteBuffer");
var WordIndex = require("./WordIndex");
var PackedFeatures = require("./PackedFeatures");

// Bytes for each word: left_id, right_id, word_cost (short), pos_id (int)
var ENTRY_SIZE = 10;

// Bound of the features cache. Holding all words in IPADIC takes about 100 MB.
var MAX_CACHED_FEATURES = 32768;

/**
 * TokenInfoDictionary
 * @constructor
 */
function TokenInfoDictionary() {
    this.dictionary = new ByteBuffer(1024);
    this.target_map = {};  // trie_id (of surface form) -> token_info_id (of token)
    this.pos_buffer = new ByteBuffer(1024);
    this._initCache();
}

TokenInfoDictionary.prototype._initCache = function () {
    this._word_index = null;
    this._features = null;
    this._feature_ids = null;
    this._feature_owners = null;
    this._next_feature = 1;
    this._interned = new Map();  // Parts of speech are shared by a lot of words
};

// left_id right_id word_cost ...
// ^ this position is token_info_id
TokenInfoDictionary.prototype.buildDictionary = function (entries) {
    var dictionary_entries = {};  // using as hashmap, string -> string (word_id -> surface_form) to build dictionary

    for (var i = 0; i < entries.length; i++) {
        var entry = entries[i];

        if (entry.length < 4) {
            continue;
        }

        var surface_form = entry[0];
        var left_id = entry[1];
        var right_id = entry[2];
        var word_cost = entry[3];
        var feature = entry.slice(4).join(",");  // TODO Optimize

        // Assertion
        if (!isFinite(left_id) || !isFinite(right_id) || !isFinite(word_cost)) {
            console.log(entry);
        }

        var token_info_id = this.put(left_id, right_id, word_cost, surface_form, feature);
        dictionary_entries[token_info_id] = surface_form;
    }

    // Remove last unused area
    this.dictionary.shrink();
    this.pos_buffer.shrink();

    return dictionary_entries;
};

TokenInfoDictionary.prototype.put = function (left_id, right_id, word_cost, surface_form, feature) {
    var token_info_id = this.dictionary.position;
    var pos_id = this.pos_buffer.position;

    this.dictionary.putShort(left_id);
    this.dictionary.putShort(right_id);
    this.dictionary.putShort(word_cost);
    this.dictionary.putInt(pos_id);
    this.pos_buffer.putString(surface_form + "," + feature);

    return token_info_id;
};

TokenInfoDictionary.prototype.addMapping = function (source, target) {
    var mapping = this.target_map[source];
    if (mapping == null) {
        mapping = [];
    }
    mapping.push(target);

    this.target_map[source] = mapping;
    this._word_index = null;
};

TokenInfoDictionary.prototype.targetMapToBuffer = function () {
    var buffer = new ByteBuffer();
    var map_keys_size = Object.keys(this.target_map).length;
    buffer.putInt(map_keys_size);
    for (var key in this.target_map) {
        var values = this.target_map[key];  // Array
        var map_values_size = values.length;
        buffer.putInt(parseInt(key));
        buffer.putInt(map_values_size);
        for (var i = 0; i < values.length; i++) {
            buffer.putInt(values[i]);
        }
    }
    return buffer.shrink();  // Shrink-ed Typed Array
};

// from tid.dat
TokenInfoDictionary.prototype.loadDictionary = function (array_buffer) {
    this.dictionary = new ByteBuffer(array_buffer);
    this._initCache();
    return this;
};

// from tid_pos.dat
TokenInfoDictionary.prototype.loadPosVector = function (array_buffer) {
    if (array_buffer instanceof PackedFeatures) {
        this._packed = array_buffer;
        Object.defineProperty(this, "pos_buffer", {
            configurable: true,
            enumerable: true,
            get: function () {
                this.pos_buffer = this._packed.unpack();
                return this.pos_buffer;
            },
            set: function (value) {
                this._packed = null;
                Object.defineProperty(this, "pos_buffer", {
                    configurable: true, enumerable: true, value: value, writable: true
                });
            }
        });
    } else {
        this.pos_buffer = new ByteBuffer(array_buffer);
    }
    this._initCache();
    return this;
};

// from tid_map.dat
TokenInfoDictionary.prototype.loadTargetMap = function (array_buffer) {
    this._target_map_buffer = array_buffer;
    this._word_index = null;

    // Tokenizer uses WordIndex, so do not make hundreds of thousands of arrays unless they are read
    Object.defineProperty(this, "target_map", {
        configurable: true,
        enumerable: true,
        get: function () {
            this.target_map = this.getWordIndex().toTargetMap();
            return this.target_map;
        },
        set: function (target_map) {
            this._target_map_buffer = null;
            this._word_index = null;
            Object.defineProperty(this, "target_map", {
                configurable: true,
                enumerable: true,
                value: target_map,
                writable: true
            });
        }
    });
    return this;
};

/**
 * Get words in the form to look up fast. Call this after the dictionary is completed.
 * @returns {WordIndex}
 */
TokenInfoDictionary.prototype.getWordIndex = function () {
    if (this._word_index == null) {
        this._word_index = new WordIndex(this._target_map_buffer || this.targetMapToBuffer(), this.dictionary.buffer);
        this._target_map_buffer = null;
    }
    return this._word_index;
};

/**
 * Look up features in the dictionary
 * @param {number} token_info_id Word ID to look up
 * @returns {string} Features string concatenated by ","
 */
TokenInfoDictionary.prototype.getFeatures = function (token_info_id) {
    token_info_id = parseInt(token_info_id, 10);
    if (isNaN(token_info_id)) {
        // TODO throw error
        return "";
    }
    var index = token_info_id / ENTRY_SIZE;
    if (this._packed && index >= 0 && index < this._packed.count && index % 1 === 0) {
        return this._packed.get(index).join(",");
    }
    return this.pos_buffer.getString(this.dictionary.getInt(token_info_id + 6));
};

/**
 * Look up features as array. It is shared with other callers, so must not be modified.
 * @param {number} token_info_id Word ID to look up
 * @returns {Array.<string>} Features array
 */
TokenInfoDictionary.prototype.getFeaturesArray = function (token_info_id) {
    var index = token_info_id / ENTRY_SIZE;
    if (this._feature_ids !== null) {
        var slot = this._feature_ids[index];
        if (slot) {
            return this._features[slot];
        }
    }
    return this._cacheFeatures(token_info_id, index);
};

TokenInfoDictionary.prototype._cacheFeatures = function (token_info_id, index) {
    // 全語の配列には参照の代わりにキャッシュ内の位置だけを持たせる。0 は未登録。
    if (this._features === null) {
        var count = Math.ceil(this.dictionary.size() / ENTRY_SIZE);
        var capacity = Math.min(MAX_CACHED_FEATURES, count);
        this._features = new Array(capacity + 1);
        this._feature_ids = new Uint16Array(count);
        this._feature_owners = new Uint32Array(capacity + 1);
    }
    var features = this._packed && index >= 0 && index < this._packed.count && index % 1 === 0 ?
        this._packed.get(index) : this._unpackFeatures(token_info_id);
    // 上限では最古の一語だけを入れ替え、全消去後の再デコードを避ける。
    var slot = this._next_feature;
    if (this._features[slot] !== undefined) {
        this._feature_ids[this._feature_owners[slot]] = 0;
    }
    this._feature_ids[index] = slot;
    this._feature_owners[slot] = index;
    this._features[slot] = features;
    this._next_feature = slot + 1 < this._features.length ? slot + 1 : 1;
    return features;
};

TokenInfoDictionary.prototype._unpackFeatures = function (token_info_id) {
    var features = this.getFeatures(token_info_id).split(",");
    // 1-6: pos, pos_detail_1, pos_detail_2, pos_detail_3, conjugated_type, conjugated_form
    for (var i = 1; i <= 6 && i < features.length; i++) {
        var interned = this._interned.get(features[i]);
        if (interned === undefined) {
            interned = features[i];
            this._interned.set(interned, interned);
        }
        features[i] = interned;
    }

    return features;
};

module.exports = TokenInfoDictionary;
