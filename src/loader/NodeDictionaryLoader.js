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

var fs = require("fs");
var node_zlib = require("zlib");
var DictionaryLoader = require("./DictionaryLoader");
var PackedFeatures = require("../dict/PackedFeatures");

/**
 * NodeDictionaryLoader inherits DictionaryLoader
 * @param {string} dic_path Dictionary path
 * @constructor
 */
function NodeDictionaryLoader(dic_path) {
    DictionaryLoader.apply(this, [ dic_path ]);
}

NodeDictionaryLoader.prototype = Object.create(DictionaryLoader.prototype);

/**
 * Get output buffer size of gunzip, to decompress the whole file at once and to avoid joining small chunks.
 * The last 4 bytes of gzip is the original size. It is just a hint, so it does no harm even if it is wrong.
 */
function getChunkSize(gzipped) {
    var size = gzipped.length < 4 ? 0 : gzipped.readUInt32LE(gzipped.length - 4);
    return Math.min(Math.max(size, 1024), 256 * 1024 * 1024);
}

/**
 * @param {Buffer} buffer
 * @returns {ArrayBuffer} It has no other data than the buffer
 */
function toArrayBuffer(buffer) {
    if (buffer.buffer.byteLength === buffer.length) {
        return buffer.buffer;
    }
    return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.length);
}

/**
 * Utility function
 * @param {string} file Dictionary file path
 * @param {NodeDictionaryLoader~onLoad} callback Callback function
 */
function loadBytes(file, allowSpareByte, callback) {
    fs.readFile(file, function (err, buffer) {
        if(err) {
            return callback(err);
        }
        if (buffer[0] !== 0x1F || buffer[1] !== 0x8B) {
            return callback(null, buffer);  // Not gzipped
        }
        // 出力がちょうど一杯になると zlib は次の同サイズの領域を確保する。
        // バイト列を直接扱う品詞表では末尾に一バイト余らせて追加確保を防ぐ。
        var size = getChunkSize(buffer) + (allowSpareByte ? 1 : 0);
        node_zlib.gunzip(buffer, { chunkSize: size }, callback);
    });
}

function loadArrayBuffer(file, callback) {
    loadBytes(file, false, function (err, bytes) {
        if (err) {
            return callback(err);
        }
        callback(null, toArrayBuffer(bytes));
    });
}

NodeDictionaryLoader.prototype.loadArrayBuffer = loadArrayBuffer;

NodeDictionaryLoader.prototype.loadFeatures = function (file, callback) {
    // 配布用の圧縮品詞表がなければ従来の辞書をそのまま読む。
    loadBytes(file.replace(/tid_pos\.dat\.gz$/, "tid_pos.compact.dat.gz"), true, function (err, buffer) {
        if (err && err.code === "ENOENT") {
            return loadBytes(file, true, callback);
        }
        if (err) {
            return callback(err);
        }
        var packed;
        try {
            packed = new PackedFeatures(buffer);
        } catch (invalid) {
            return callback(invalid);
        }
        callback(null, packed);
    });
};

/**
 * Read only necessary parts of the file, unless it is gzipped
 */
NodeDictionaryLoader.prototype._openSource = function (file) {
    var self = this;
    return fs.promises.open(file, "r").then(function (handle) {
        function close() {
            return handle.close();
        }
        function fail(err) {
            function rethrow() {
                throw err;
            }
            return close().then(rethrow, rethrow);
        }
        return handle.stat().then(function (stat) {
            return readFully(handle, 0, Math.min(2, stat.size)).then(function (magic) {
                if (magic[0] === 0x1F && magic[1] === 0x8B) {
                    return close().then(function () {
                        return DictionaryLoader.prototype._openSource.call(self, file);
                    });
                }
                return { size: stat.size, read: readFully.bind(null, handle), close: close };
            });
        }).catch(fail);
    });
};

/**
 * @returns {Promise.<Uint8Array>}
 */
function readFully(handle, start, size) {
    var bytes = new Uint8Array(size);
    function readRest(offset) {
        if (offset === size) {
            return bytes;
        }
        return handle.read(bytes, offset, size - offset, start + offset).then(function (result) {
            if (result.bytesRead === 0) {
                throw new Error("Unexpected end of file");
            }
            return readRest(offset + result.bytesRead);
        });
    }
    return Promise.resolve(readRest(0));
}

/**
 * @callback NodeDictionaryLoader~onLoad
 * @param {Object} err Error object
 * @param {Uint8Array} buffer Loaded buffer
 */

module.exports = NodeDictionaryLoader;
