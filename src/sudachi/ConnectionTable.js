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

/**
 * Connection costs without duplicates. A lot of IDs have the same costs as others, and some IDs are not used by any words,
 * so rows and columns are shared, and IDs are replaced by numbers of rows and columns beforehand.
 * No extra step is necessary to look up a cost.
 *
 * @param {Int16Array} matrix [left_id * size + right_id] -> cost
 * @param {number} size Number of right_id
 * @param {Uint8Array} used_lefts left_id -> 1 if it is used
 * @param {Uint8Array} used_rights
 * @constructor
 */
function ConnectionTable(matrix, size, used_lefts, used_rights) {
    // IDs of BOS and EOS are 0, and they must not change
    used_lefts[0] = used_rights[0] = 1;
    var lefts = listUsed(used_lefts);
    var columns = findUnique(listUsed(used_rights), function (hashes, right_ids) {
        lefts.forEach(function (left_id) {
            var row = left_id * size;
            for (var i = 0; i < right_ids.length; i++) {
                hashes[i] = Math.imul(hashes[i] ^ matrix[row + right_ids[i]], 0x01000193);
            }
        });
    }, function (a, b) {
        return lefts.every(function (left_id) {
            return matrix[left_id * size + a] === matrix[left_id * size + b];
        });
    });
    var rights = columns.unique_ids;
    var rows = findUnique(lefts, function (hashes, left_ids) {
        for (var i = 0; i < left_ids.length; i++) {
            var row = left_ids[i] * size;
            var hash = 0;
            for (var k = 0; k < rights.length; k++) {
                hash = Math.imul(hash ^ matrix[row + rights[k]], 0x01000193);
            }
            hashes[i] = hash;
        }
    }, function (a, b) {
        return rights.every(function (right_id) {
            return matrix[a * size + right_id] === matrix[b * size + right_id];
        });
    });

    this.right_size = rights.length;
    // [left number * right_size + right number] -> cost
    this.costs = new Int16Array(rows.unique_ids.length * rights.length);
    var to = 0;
    for (var i = 0; i < rows.unique_ids.length; i++) {
        var row = rows.unique_ids[i] * size;
        for (var k = 0; k < rights.length; k++) {
            this.costs[to++] = matrix[row + rights[k]];
        }
    }
    this.left_numbers = rows.numbers;  // Map: left_id in the dictionary file -> number of the row
    this.right_numbers = columns.numbers;
}

/**
 * @param {number} left_id ID in the dictionary file
 * @param {number} right_id
 * @returns {number} Numbers of the row (lower 16 bits) and the column (upper 16 bits)
 */
ConnectionTable.prototype.getConnection = function (left_id, right_id) {
    return this.left_numbers.get(left_id) | this.right_numbers.get(right_id) << 16;
};

function listUsed(is_used) {
    var ids = [];
    is_used.forEach(function (used, id) {
        if (used === 1) {
            ids.push(id);
        }
    });
    return ids;
}

/**
 * @param {Array.<number>} ids
 * @param {function(Int32Array, Array.<number>)} setHashes
 * @param {function(number, number): boolean} isSame It is called only if hashes are the same
 */
function findUnique(ids, setHashes, isSame) {
    var hashes = new Int32Array(ids.length);
    setHashes(hashes, ids);
    var unique_ids = [];
    var numbers = new Map();
    var candidates = new Map();  // hash -> unique IDs
    ids.forEach(function (id, i) {
        var same_hash = candidates.get(hashes[i]);
        if (same_hash === undefined) {
            candidates.set(hashes[i], same_hash = []);
        }
        for (var k = 0; k < same_hash.length; k++) {
            if (isSame(same_hash[k], id)) {
                numbers.set(id, numbers.get(same_hash[k]));
                return;
            }
        }
        same_hash.push(id);
        numbers.set(id, unique_ids.length);
        unique_ids.push(id);
    });
    return { unique_ids: unique_ids, numbers: numbers };
}

module.exports = ConnectionTable;
