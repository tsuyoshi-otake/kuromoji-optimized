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

var zlib = require("zlibjs/bin/gunzip.min.js");
var DictionaryLoader = require("./DictionaryLoader");

/**
 * BrowserDictionaryLoader inherits DictionaryLoader, using XHR for download
 * @param {string} dic_path Dictionary path
 * @constructor
 */
function BrowserDictionaryLoader(dic_path) {
    DictionaryLoader.apply(this, [dic_path]);
}

BrowserDictionaryLoader.prototype = Object.create(DictionaryLoader.prototype);

/**
 * Decompress by the browser itself if possible, which is faster and does not block the main thread
 * @param {ArrayBuffer} buffer
 * @param {BrowserDictionaryLoader~onLoad} callback Callback function
 */
function gunzip(buffer, callback) {
    var bytes = new Uint8Array(buffer);
    if (bytes[0] !== 0x1F || bytes[1] !== 0x8B) {
        // Already decompressed by the browser, since the server sent it with "Content-Encoding: gzip"
        return callback(null, buffer);
    }
    if (typeof DecompressionStream === "function") {
        var stream = new Blob([ buffer ]).stream().pipeThrough(new DecompressionStream("gzip"));
        new Response(stream).arrayBuffer().then(function (decompressed) {
            callback(null, decompressed);
        }, callback);
        return;
    }
    var decompressed;
    try {
        decompressed = new zlib.Zlib.Gunzip(bytes).decompress();
    } catch (err) {
        return callback(err);
    }
    callback(null, decompressed.slice().buffer);
}

/**
 * Utility function to load gzipped dictionary
 * @param {string} url Dictionary URL
 * @param {BrowserDictionaryLoader~onLoad} callback Callback function
 */
BrowserDictionaryLoader.prototype.loadArrayBuffer = function (url, callback) {
    var xhr = new XMLHttpRequest();
    xhr.open("GET", url, true);
    xhr.responseType = "arraybuffer";
    xhr.onload = function () {
        if (this.status > 0 && this.status !== 200) {
            // statusText is always empty in HTTP/2
            callback(new Error("Failed to load " + url + " (" + this.status + " " + this.statusText + ")"), null);
            return;
        }
        gunzip(this.response, callback);
    };
    xhr.onerror = function () {
        callback(new Error("Failed to load " + url), null);
    };
    xhr.send();
};

/**
 * Callback
 * @callback BrowserDictionaryLoader~onLoad
 * @param {Object} err Error object
 * @param {Uint8Array} buffer Loaded buffer
 */

module.exports = BrowserDictionaryLoader;
