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

var DynamicDictionaries = require("../dict/DynamicDictionaries");

/**
 * DictionaryLoader base constructor
 * @param {string} dic_path Dictionary path
 * @constructor
 */
function DictionaryLoader(dic_path) {
    this.dic = new DynamicDictionaries();
    this.dic_path = dic_path;
}

DictionaryLoader.prototype.loadArrayBuffer = function (file, callback) {
    throw new Error("DictionaryLoader#loadArrayBuffer should be overwrite");
};

/**
 * Load dictionary files
 * @param {DictionaryLoader~onLoad} load_callback Callback function called after loaded
 */
DictionaryLoader.prototype.load = function (load_callback) {
    var dic = this.dic;

    this._loadAll([
        "base.dat.gz", "check.dat.gz",
        "tid.dat.gz", "tid_pos.dat.gz", "tid_map.dat.gz",
        "cc.dat.gz",
        "unk.dat.gz", "unk_pos.dat.gz", "unk_map.dat.gz", "unk_char.dat.gz", "unk_compat.dat.gz", "unk_invoke.dat.gz"
    ], function (err, buffers) {
        if (err) {
            return load_callback(err, dic);
        }
        // Trie
        dic.loadTrie(new Int32Array(buffers[0]), new Int32Array(buffers[1]));
        // Token info dictionaries
        dic.loadTokenInfoDictionaries(new Uint8Array(buffers[2]), new Uint8Array(buffers[3]), new Uint8Array(buffers[4]));
        // Connection cost matrix
        dic.loadConnectionCosts(new Int16Array(buffers[5]));
        // Unknown dictionaries
        dic.loadUnknownDictionaries(new Uint8Array(buffers[6]), new Uint8Array(buffers[7]), new Uint8Array(buffers[8]),
            new Uint8Array(buffers[9]), new Uint32Array(buffers[10]), new Uint8Array(buffers[11]));
        load_callback(null, dic);
    });
};

/**
 * Load files in parallel. The callback is called once, on the first error or after all files are loaded.
 */
DictionaryLoader.prototype._loadAll = function (filenames, callback) {
    var loadArrayBuffer = this.loadArrayBuffer;
    var buffers = [];
    var rest = filenames.length;

    // Not path.join(), which breaks "//" in URL
    var prefix = this.dic_path;
    if (prefix !== "" && !/[\/\\]$/.test(prefix)) {
        prefix += "/";
    }

    filenames.forEach(function (filename, i) {
        loadArrayBuffer(prefix + filename, function (err, buffer) {
            if (rest <= 0) {
                return;  // Already failed
            }
            if (err) {
                rest = 0;
                return callback(err);
            }
            buffers[i] = buffer;
            rest--;
            if (rest === 0) {
                callback(null, buffers);
            }
        });
    });
};

/**
 * Callback
 * @callback DictionaryLoader~onLoad
 * @param {Object} err Error object
 * @param {DynamicDictionaries} dic Loaded dictionary
 */

module.exports = DictionaryLoader;
