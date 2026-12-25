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

var Tokenizer = require("./Tokenizer");
var SudachiTokenizer = require("./sudachi/SudachiTokenizer");
var DictionaryLoader = require("./loader/NodeDictionaryLoader");

/**
 * TokenizerBuilder create Tokenizer instance.
 * @param {Object} option JSON object which have key-value pairs settings
 * @param {string} option.dicPath Dictionary directory path (or URL using in browser)
 * @param {string} option.sudachiDicPath File path (or URL) of a binary dictionary of Sudachi, to use it instead of dicPath
 * @param {string} option.splitMode How to split compound words with a dictionary of Sudachi:
 *   "A" (short units, default), "B" (middle) or "C" (named entities)
 * @constructor
 */
function TokenizerBuilder(option) {
    if (option.dicPath == null) {
        this.dic_path = "dict/";
    } else {
        this.dic_path = option.dicPath;
    }
    this.sudachi_dic_path = option.sudachiDicPath;
    this.split_mode = option.splitMode == null ? "A" : option.splitMode;
    if (["A", "B", "C"].indexOf(this.split_mode) < 0) {
        throw new Error("splitMode must be A, B or C: " + this.split_mode);
    }
}

/**
 * Build Tokenizer instance by asynchronous manner
 * @param {TokenizerBuilder~onLoad} callback Callback function
 */
TokenizerBuilder.prototype.build = function (callback) {
    if (this.sudachi_dic_path != null) {
        return this._buildSudachi(callback);
    }
    var loader = new DictionaryLoader(this.dic_path);
    loader.load(function (err, dic) {
        if (err) {
            return callback(err);
        }
        callback(null, new Tokenizer(dic));
    });
};

TokenizerBuilder.prototype._buildSudachi = function (callback) {
    var split_mode = this.split_mode;
    new DictionaryLoader(this.sudachi_dic_path).loadSudachi(function (err, dictionary) {
        if (err) {
            return callback(err);
        }
        callback(null, new SudachiTokenizer(dictionary, split_mode));
    });
};

/**
 * Callback used by build
 * @callback TokenizerBuilder~onLoad
 * @param {Object} err Error object
 * @param {(Tokenizer|SudachiTokenizer)} tokenizer Prepared Tokenizer
 */

module.exports = TokenizerBuilder;
