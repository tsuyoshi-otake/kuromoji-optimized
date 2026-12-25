(function(f){if(typeof exports==="object"&&typeof module!=="undefined"){module.exports=f()}else if(typeof define==="function"&&define.amd){define([],f)}else{var g;if(typeof window!=="undefined"){g=window}else if(typeof global!=="undefined"){g=global}else if(typeof self!=="undefined"){g=self}else{g=this}g.kuromoji = f()}})(function(){var define,module,exports;return (function(){function r(e,n,t){function o(i,f){if(!n[i]){if(!e[i]){var c="function"==typeof require&&require;if(!f&&c)return c(i,!0);if(u)return u(i,!0);var a=new Error("Cannot find module '"+i+"'");throw a.code="MODULE_NOT_FOUND",a}var p=n[i]={exports:{}};e[i][0].call(p.exports,function(r){var n=e[i][1][r];return o(n||r)},p,p.exports,r,e,n,t)}return n[i].exports}for(var u="function"==typeof require&&require,i=0;i<t.length;i++)o(t[i]);return o}return r})()({1:[function(require,module,exports){
// Copyright (c) 2014 Takuya Asano All Rights Reserved.

(function () {

    "use strict";

    var TERM_CHAR = "\u0000", // terminal character
        TERM_CODE = 0,        // terminal character code
        ROOT_ID = 0,          // index of root node
        NOT_FOUND = -1,       // traverse() returns if no nodes found
        BASE_SIGNED = true,
        CHECK_SIGNED = true,
        BASE_BYTES = 4,
        CHECK_BYTES = 4,
        MEMORY_EXPAND_RATIO = 2;


    var newBC = function (initial_size) {

        if (initial_size == null) {
            initial_size = 1024;
        }

        var initBase = function (_base, start, end) {  // 'end' index does not include
            for (var i = start; i < end; i++) {
                _base[i] = - i + 1;  // inversed previous empty node index
            }
            if (0 < check.array[check.array.length - 1]) {
                var last_used_id = check.array.length - 2;
                while (0 < check.array[last_used_id]) {
                    last_used_id--;
                }
                _base[start] = - last_used_id;
            }
        };

        var initCheck = function (_check, start, end) {
            for (var i = start; i < end; i++) {
                _check[i] = - i - 1;  // inversed next empty node index
            }
        };

        var realloc = function (min_size) {
            // expand arrays size by given ratio
            var new_size = min_size * MEMORY_EXPAND_RATIO;
            // console.log('re-allocate memory to ' + new_size);

            var base_new_array = newArrayBuffer(base.signed, base.bytes, new_size);
            initBase(base_new_array, base.array.length, new_size);  // init BASE in new range
            base_new_array.set(base.array);
            base.array = null;  // explicit GC
            base.array = base_new_array;

            var check_new_array = newArrayBuffer(check.signed, check.bytes, new_size);
            initCheck(check_new_array, check.array.length, new_size);  // init CHECK in new range
            check_new_array.set(check.array);
            check.array = null;  // explicit GC
            check.array = check_new_array;
        };

        var first_unused_node = ROOT_ID + 1;

        var base = {
            signed: BASE_SIGNED,
            bytes: BASE_BYTES,
            array: newArrayBuffer(BASE_SIGNED, BASE_BYTES, initial_size)
        };

        var check = {
            signed: CHECK_SIGNED,
            bytes: CHECK_BYTES,
            array: newArrayBuffer(CHECK_SIGNED, CHECK_BYTES, initial_size)
        };

        // init root node
        base.array[ROOT_ID] = 1;
        check.array[ROOT_ID] = ROOT_ID;

        // init BASE
        initBase(base.array, ROOT_ID + 1, base.array.length);

        // init CHECK
        initCheck(check.array, ROOT_ID + 1, check.array.length);

        return {
            getBaseBuffer: function () {
                return base.array;
            },
            getCheckBuffer: function () {
                return check.array;
            },
            loadBaseBuffer: function (base_buffer) {
                base.array = base_buffer;
                return this;
            },
            loadCheckBuffer: function (check_buffer) {
                check.array = check_buffer;
                return this;
            },
            size: function () {
                return Math.max(base.array.length, check.array.length);
            },
            getBase: function (index) {
                if (base.array.length - 1 < index) {
                    return - index + 1;
                    // realloc(index);
                }
                // if (!Number.isFinite(base.array[index])) {
                //     console.log('getBase:' + index);
                //     throw 'getBase' + index;
                // }
                return base.array[index];
            },
            getCheck: function (index) {
                if (check.array.length - 1 < index) {
                    return - index - 1;
                    // realloc(index);
                }
                // if (!Number.isFinite(check.array[index])) {
                //     console.log('getCheck:' + index);
                //     throw 'getCheck' + index;
                // }
                return check.array[index];
            },
            setBase: function (index, base_value) {
                if (base.array.length - 1 < index) {
                    realloc(index);
                }
                base.array[index] = base_value;
            },
            setCheck: function (index, check_value) {
                if (check.array.length - 1 < index) {
                    realloc(index);
                }
                check.array[index] = check_value;
            },
            setFirstUnusedNode: function (index) {
                // if (!Number.isFinite(index)) {
                //     throw 'assertion error: setFirstUnusedNode ' + index + ' is not finite number';
                // }
                first_unused_node = index;
            },
            getFirstUnusedNode: function () {
                // if (!Number.isFinite(first_unused_node)) {
                //     throw 'assertion error: getFirstUnusedNode ' + first_unused_node + ' is not finite number';
                // }
                return first_unused_node;
            },
            shrink: function () {
                var last_index = this.size() - 1;
                while (true) {
                    if (0 <= check.array[last_index]) {
                        break;
                    }
                    last_index--;
                }
                base.array = base.array.subarray(0, last_index + 2);   // keep last unused node
                check.array = check.array.subarray(0, last_index + 2); // keep last unused node
            },
            calc: function () {
                var unused_count = 0;
                var size = check.array.length;
                for (var i = 0; i < size; i++) {
                    if (check.array[i] < 0) {
                        unused_count++;
                    }
                }
                return {
                    all: size,
                    unused: unused_count,
                    efficiency: (size - unused_count) / size
                };
            },
            dump: function () {
                // for debug
                var dump_base = "";
                var dump_check = "";

                var i;
                for (i = 0; i < base.array.length; i++) {
                    dump_base = dump_base + " " + this.getBase(i);
                }
                for (i = 0; i < check.array.length; i++) {
                    dump_check = dump_check + " " + this.getCheck(i);
                }

                console.log("base:" + dump_base);
                console.log("chck:" + dump_check);

                return "base:" + dump_base + " chck:" + dump_check;
            }
        };
    };


    /**
     * Factory method of double array
     */
    function DoubleArrayBuilder(initial_size) {
        this.bc = newBC(initial_size);  // BASE and CHECK
        this.keys = [];
    }


    /**
     * Append a key to initialize set
     * (This method should be called by dictionary ordered key)
     *
     * @param {String} key
     * @param {Number} value Integer value from 0 to max signed integer number - 1
     */
    DoubleArrayBuilder.prototype.append = function (key, record) {
        this.keys.push({ k: key, v: record });
        return this;
    };

    /**
     * Build double array for given keys
     *
     * @param {Array} keys Array of keys. A key is a Object which has properties 'k', 'v'.
     * 'k' is a key string, 'v' is a record assigned to that key.
     * @return {DoubleArray} Compiled double array
     */
    DoubleArrayBuilder.prototype.build = function (keys, sorted) {

        if (keys == null) {
            keys = this.keys;
        }

        if (keys == null) {
            return new DoubleArray(this.bc);
        }

        if (sorted == null) {
            sorted = false;
        }

        // Convert key string to ArrayBuffer
        var buff_keys =
            keys.map(function (k) {
                return {
                    k: stringToUtf8Bytes(k.k + TERM_CHAR),
                    v: k.v
                };
            });

        // Sort keys by byte order
        if (sorted) {
            this.keys = buff_keys;
        } else {
            this.keys =
                buff_keys.sort(function (k1, k2) {
                    var b1 = k1.k;
                    var b2 = k2.k;
                    var min_length = Math.min(b1.length, b2.length);
                    for (var pos = 0; pos < min_length; pos++) {
                        if (b1[pos] === b2[pos]) {
                            continue;
                        }
                        return b1[pos] - b2[pos];
                    }
                    return b1.length - b2.length;
                });
        }

        buff_keys = null;  // explicit GC

        this._build(ROOT_ID, 0, 0, this.keys.length);
        return new DoubleArray(this.bc);
    };

    /**
     * Append nodes to BASE and CHECK array recursively
     */
    DoubleArrayBuilder.prototype._build = function (parent_index, position, start, length) {

        var children_info = this.getChildrenInfo(position, start, length);
        var _base = this.findAllocatableBase(children_info);

        this.setBC(parent_index, children_info, _base);

        for (var i = 0; i < children_info.length; i = i + 3) {
            var child_code = children_info[i];
            if (child_code === TERM_CODE) {
                continue;
            }
            var child_start = children_info[i + 1];
            var child_len = children_info[i + 2];
            var child_index = _base + child_code;
            this._build(child_index, position + 1, child_start, child_len);
        }
    };

    DoubleArrayBuilder.prototype.getChildrenInfo = function (position, start, length) {
        var current_char = this.keys[start].k[position];
        var i = 0;
        var children_info = new Int32Array(length * 3);

        children_info[i++] = current_char;  // char (current)
        children_info[i++] = start;         // start index (current)

        var next_pos = start;
        var start_pos = start;
        for (; next_pos < start + length; next_pos++) {
            var next_char = this.keys[next_pos].k[position];
            if (current_char !== next_char) {
                children_info[i++] = next_pos - start_pos;  // length (current)

                children_info[i++] = next_char;             // char (next)
                children_info[i++] = next_pos;              // start index (next)
                current_char = next_char;
                start_pos = next_pos;
            }
        }
        children_info[i++] = next_pos - start_pos;
        children_info = children_info.subarray(0, i);

        return children_info;
    };

    DoubleArrayBuilder.prototype.setBC = function (parent_id, children_info, _base) {

        var bc = this.bc;

        bc.setBase(parent_id, _base);  // Update BASE of parent node

        var i;
        for (i = 0; i < children_info.length; i = i + 3) {
            var code = children_info[i];
            var child_id = _base + code;

            // Update linked list of unused nodes

            // Assertion
            // if (child_id < 0) {
            //     throw 'assertion error: child_id is negative'
            // }

            var prev_unused_id = - bc.getBase(child_id);
            var next_unused_id = - bc.getCheck(child_id);
            // if (prev_unused_id < 0) {
            //     throw 'assertion error: setBC'
            // }
            // if (next_unused_id < 0) {
            //     throw 'assertion error: setBC'
            // }
            if (child_id !== bc.getFirstUnusedNode()) {
                bc.setCheck(prev_unused_id, - next_unused_id);
            } else {
                // Update first_unused_node
                bc.setFirstUnusedNode(next_unused_id);
            }
            bc.setBase(next_unused_id, - prev_unused_id);

            var check = parent_id;         // CHECK is parent node index
            bc.setCheck(child_id, check);  // Update CHECK of child node

            // Update record
            if (code === TERM_CODE) {
                var start_pos = children_info[i + 1];
                // var len = children_info[i + 2];
                // if (len != 1) {
                //     throw 'assertion error: there are multiple terminal nodes. len:' + len;
                // }
                var value = this.keys[start_pos].v;

                if (value == null) {
                    value = 0;
                }

                var base = - value - 1;       // BASE is inverted record value
                bc.setBase(child_id, base);  // Update BASE of child(leaf) node
            }
        }
    };


    /**
     * Find BASE value that all children are allocatable in double array's region
     */
    DoubleArrayBuilder.prototype.findAllocatableBase = function (children_info) {

        var bc = this.bc;

        // Assertion: keys are sorted by byte order
        // var c = -1;
        // for (var i = 0; i < children_info.length; i = i + 3) {
        //     if (children_info[i] < c) {
        //         throw 'assertion error: not sort key'
        //     }
        //     c = children_info[i];
        // }

        // iterate linked list of unused nodes
        var _base;
        var curr = bc.getFirstUnusedNode();  // current index
        // if (curr < 0) {
        //     throw 'assertion error: getFirstUnusedNode returns negative value'
        // }

        while (true) {
            _base = curr - children_info[0];

            if (_base < 0) {
                curr = - bc.getCheck(curr);  // next

                // if (curr < 0) {
                //     throw 'assertion error: getCheck returns negative value'
                // }

                continue;
            }

            var empty_area_found = true;
            for (var i = 0; i < children_info.length; i = i + 3) {
                var code = children_info[i];
                var candidate_id = _base + code;

                if (!this.isUnusedNode(candidate_id)) {
                    // candidate_id is used node
                    // next
                    curr = - bc.getCheck(curr);
                    // if (curr < 0) {
                    //     throw 'assertion error: getCheck returns negative value'
                    // }

                    empty_area_found = false;
                    break;
                }
            }
            if (empty_area_found) {
                // Area is free
                return _base;
            }
        }
    };

    /**
     * Check this double array index is unused or not
     */
    DoubleArrayBuilder.prototype.isUnusedNode = function (index) {
        var bc = this.bc;
        var check = bc.getCheck(index);

        // if (index < 0) {
        //     throw 'assertion error: isUnusedNode index:' + index;
        // }

        if (index === ROOT_ID) {
            // root node
            return false;
        }
        if (check < 0) {
            // unused
            return true;
        }

        // used node (incl. leaf)
        return false;
    };


    /**
     * Factory method of double array
     */
    function DoubleArray(bc) {
        this.bc = bc;       // BASE and CHECK
        this.bc.shrink();
    }


    /**
     * Look up a given key in this trie
     *
     * @param {String} key
     * @return {Boolean} True if this trie contains a given key
     */
    DoubleArray.prototype.contain = function (key) {

        var bc = this.bc;

        key += TERM_CHAR;
        var buffer = stringToUtf8Bytes(key);

        var parent = ROOT_ID;
        var child = NOT_FOUND;

        for (var i = 0; i < buffer.length; i++) {
            var code = buffer[i];

            child = this.traverse(parent, code);
            if (child === NOT_FOUND) {
                return false;
            }

            if (bc.getBase(child) <= 0) {
                // leaf node
                return true;
            } else {
                // not leaf
                parent = child;
                continue;
            }
        }
        return false;
    };


    /**
     * Look up a given key in this trie
     *
     * @param {String} key
     * @return {Number} Record value assgned to this key, -1 if this key does not contain
     */
    DoubleArray.prototype.lookup = function (key) {

        key += TERM_CHAR;
        var buffer = stringToUtf8Bytes(key);

        var parent = ROOT_ID;
        var child = NOT_FOUND;

        for (var i = 0; i < buffer.length; i++) {
            var code = buffer[i];
            child = this.traverse(parent, code);
            if (child === NOT_FOUND) {
                return NOT_FOUND;
            }
            parent = child;
        }

        var base = this.bc.getBase(child);
        if (base <= 0) {
            // leaf node
            return - base - 1;
        } else {
            // not leaf
            return NOT_FOUND;
        }
    };


    /**
     * Common prefix search
     *
     * @param {String} key
     * @return {Array} Each result object has 'k' and 'v' (key and record,
     * respectively) properties assigned to matched string
     */
    DoubleArray.prototype.commonPrefixSearch = function (key) {

        var buffer = stringToUtf8Bytes(key);

        var parent = ROOT_ID;
        var child = NOT_FOUND;

        var result = [];

        for (var i = 0; i < buffer.length; i++) {
            var code = buffer[i];

            child = this.traverse(parent, code);

            if (child !== NOT_FOUND) {
                parent = child;

                // look forward by terminal character code to check this node is a leaf or not
                var grand_child = this.traverse(child, TERM_CODE);

                if (grand_child !== NOT_FOUND) {
                    var base = this.bc.getBase(grand_child);

                    var r = {};

                    if (base <= 0) {
                        // If child is a leaf node, add record to result
                        r.v = - base - 1;
                    }

                    // If child is a leaf node, add word to result
                    r.k = utf8BytesToString(arrayCopy(buffer, 0, i + 1));

                    result.push(r);
                }
                continue;
            } else {
                break;
            }
        }

        return result;
    };

    DoubleArray.prototype.traverse = function (parent, code) {
        var child = this.bc.getBase(parent) + code;
        if (this.bc.getCheck(child) === parent) {
            return child;
        } else {
            return NOT_FOUND;
        }
    };

    DoubleArray.prototype.size = function () {
        return this.bc.size();
    };

    DoubleArray.prototype.calc = function () {
        return this.bc.calc();
    };

    DoubleArray.prototype.dump = function () {
        return this.bc.dump();
    };


    // Array utility functions

    var newArrayBuffer = function (signed, bytes, size) {
        if (signed) {
            switch(bytes) {
                case 1:
                return new Int8Array(size);
                case 2:
                return new Int16Array(size);
                case 4:
                return new Int32Array(size);
                default:
                throw new RangeError("Invalid newArray parameter element_bytes:" + bytes);
            }
        } else {
            switch(bytes) {
                case 1:
                return new Uint8Array(size);
                case 2:
                return new Uint16Array(size);
                case 4:
                return new Uint32Array(size);
                default:
                throw new RangeError("Invalid newArray parameter element_bytes:" + bytes);
            }
        }
    };

    var arrayCopy = function (src, src_offset, length) {
        var buffer = new ArrayBuffer(length);
        var dstU8 = new Uint8Array(buffer, 0, length);
        var srcU8 = src.subarray(src_offset, length);
        dstU8.set(srcU8);
        return dstU8;
    };


    /**
     * Convert String (UTF-16) to UTF-8 ArrayBuffer
     *
     * @param {String} str UTF-16 string to convert
     * @return {Uint8Array} Byte sequence encoded by UTF-8
     */
    var stringToUtf8Bytes = function (str) {

        // Max size of 1 character is 4 bytes
        var bytes = new Uint8Array(new ArrayBuffer(str.length * 4));

        var i = 0, j = 0;

        while (i < str.length) {
            var unicode_code;

            var utf16_code = str.charCodeAt(i++);
            if (utf16_code >= 0xD800 && utf16_code <= 0xDBFF) {
                // surrogate pair
                var upper = utf16_code;           // high surrogate
                var lower = str.charCodeAt(i++);  // low surrogate

                if (lower >= 0xDC00 && lower <= 0xDFFF) {
                    unicode_code =
                        (upper - 0xD800) * (1 << 10) + (1 << 16) +
                        (lower - 0xDC00);
                } else {
                    // malformed surrogate pair
                    return null;
                }
            } else {
                // not surrogate code
                unicode_code = utf16_code;
            }

            if (unicode_code < 0x80) {
                // 1-byte
                bytes[j++] = unicode_code;

            } else if (unicode_code < (1 << 11)) {
                // 2-byte
                bytes[j++] = (unicode_code >>> 6) | 0xC0;
                bytes[j++] = (unicode_code & 0x3F) | 0x80;

            } else if (unicode_code < (1 << 16)) {
                // 3-byte
                bytes[j++] = (unicode_code >>> 12) | 0xE0;
                bytes[j++] = ((unicode_code >> 6) & 0x3f) | 0x80;
                bytes[j++] = (unicode_code & 0x3F) | 0x80;

            } else if (unicode_code < (1 << 21)) {
                // 4-byte
                bytes[j++] = (unicode_code >>> 18) | 0xF0;
                bytes[j++] = ((unicode_code >> 12) & 0x3F) | 0x80;
                bytes[j++] = ((unicode_code >> 6) & 0x3F) | 0x80;
                bytes[j++] = (unicode_code & 0x3F) | 0x80;

            } else {
                // malformed UCS4 code
            }
        }

        return bytes.subarray(0, j);
    };


    /**
     * Convert UTF-8 ArrayBuffer to String (UTF-16)
     *
     * @param {Uint8Array} bytes UTF-8 byte sequence to convert
     * @return {String} String encoded by UTF-16
     */
    var utf8BytesToString = function (bytes) {

        var str = "";
        var code, b1, b2, b3, b4, upper, lower;
        var i = 0;

        while (i < bytes.length) {

            b1 = bytes[i++];

            if (b1 < 0x80) {
                // 1 byte
                code = b1;
            } else if ((b1 >> 5) === 0x06) {
                // 2 bytes
                b2 = bytes[i++];
                code = ((b1 & 0x1f) << 6) | (b2 & 0x3f);
            } else if ((b1 >> 4) === 0x0e) {
                // 3 bytes
                b2 = bytes[i++];
                b3 = bytes[i++];
                code = ((b1 & 0x0f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
            } else {
                // 4 bytes
                b2 = bytes[i++];
                b3 = bytes[i++];
                b4 = bytes[i++];
                code = ((b1 & 0x07) << 18) | ((b2 & 0x3f) << 12) | ((b3 & 0x3f) << 6) | (b4 & 0x3f);
            }

            if (code < 0x10000) {
	            str += String.fromCharCode(code);
            } else {
	            // surrogate pair
	            code -= 0x10000;
	            upper = (0xD800 | (code >> 10));
	            lower = (0xDC00 | (code & 0x3FF));
	            str += String.fromCharCode(upper, lower);
            }
        }

        return str;
    };


    // public methods
    var doublearray = {
        builder: function (initial_size) {
            return new DoubleArrayBuilder(initial_size);
        },
        load: function (base_buffer, check_buffer) {
            var bc = newBC(0);
            bc.loadBaseBuffer(base_buffer);
            bc.loadCheckBuffer(check_buffer);
            return new DoubleArray(bc);
        }
    };

    if ("undefined" === typeof module) {
	    // In browser
        window.doublearray = doublearray;
    } else {
	    // In node
        module.exports = doublearray;
    }

})();

},{}],2:[function(require,module,exports){
/** @license zlib.js 2012 - imaya [ https://github.com/imaya/zlib.js ] The MIT License */(function() {'use strict';function n(e){throw e;}var p=void 0,aa=this;function t(e,b){var d=e.split("."),c=aa;!(d[0]in c)&&c.execScript&&c.execScript("var "+d[0]);for(var a;d.length&&(a=d.shift());)!d.length&&b!==p?c[a]=b:c=c[a]?c[a]:c[a]={}};var x="undefined"!==typeof Uint8Array&&"undefined"!==typeof Uint16Array&&"undefined"!==typeof Uint32Array&&"undefined"!==typeof DataView;new (x?Uint8Array:Array)(256);var y;for(y=0;256>y;++y)for(var A=y,ba=7,A=A>>>1;A;A>>>=1)--ba;function B(e,b,d){var c,a="number"===typeof b?b:b=0,f="number"===typeof d?d:e.length;c=-1;for(a=f&7;a--;++b)c=c>>>8^C[(c^e[b])&255];for(a=f>>3;a--;b+=8)c=c>>>8^C[(c^e[b])&255],c=c>>>8^C[(c^e[b+1])&255],c=c>>>8^C[(c^e[b+2])&255],c=c>>>8^C[(c^e[b+3])&255],c=c>>>8^C[(c^e[b+4])&255],c=c>>>8^C[(c^e[b+5])&255],c=c>>>8^C[(c^e[b+6])&255],c=c>>>8^C[(c^e[b+7])&255];return(c^4294967295)>>>0}
var D=[0,1996959894,3993919788,2567524794,124634137,1886057615,3915621685,2657392035,249268274,2044508324,3772115230,2547177864,162941995,2125561021,3887607047,2428444049,498536548,1789927666,4089016648,2227061214,450548861,1843258603,4107580753,2211677639,325883990,1684777152,4251122042,2321926636,335633487,1661365465,4195302755,2366115317,997073096,1281953886,3579855332,2724688242,1006888145,1258607687,3524101629,2768942443,901097722,1119000684,3686517206,2898065728,853044451,1172266101,3705015759,
2882616665,651767980,1373503546,3369554304,3218104598,565507253,1454621731,3485111705,3099436303,671266974,1594198024,3322730930,2970347812,795835527,1483230225,3244367275,3060149565,1994146192,31158534,2563907772,4023717930,1907459465,112637215,2680153253,3904427059,2013776290,251722036,2517215374,3775830040,2137656763,141376813,2439277719,3865271297,1802195444,476864866,2238001368,4066508878,1812370925,453092731,2181625025,4111451223,1706088902,314042704,2344532202,4240017532,1658658271,366619977,
2362670323,4224994405,1303535960,984961486,2747007092,3569037538,1256170817,1037604311,2765210733,3554079995,1131014506,879679996,2909243462,3663771856,1141124467,855842277,2852801631,3708648649,1342533948,654459306,3188396048,3373015174,1466479909,544179635,3110523913,3462522015,1591671054,702138776,2966460450,3352799412,1504918807,783551873,3082640443,3233442989,3988292384,2596254646,62317068,1957810842,3939845945,2647816111,81470997,1943803523,3814918930,2489596804,225274430,2053790376,3826175755,
2466906013,167816743,2097651377,4027552580,2265490386,503444072,1762050814,4150417245,2154129355,426522225,1852507879,4275313526,2312317920,282753626,1742555852,4189708143,2394877945,397917763,1622183637,3604390888,2714866558,953729732,1340076626,3518719985,2797360999,1068828381,1219638859,3624741850,2936675148,906185462,1090812512,3747672003,2825379669,829329135,1181335161,3412177804,3160834842,628085408,1382605366,3423369109,3138078467,570562233,1426400815,3317316542,2998733608,733239954,1555261956,
3268935591,3050360625,752459403,1541320221,2607071920,3965973030,1969922972,40735498,2617837225,3943577151,1913087877,83908371,2512341634,3803740692,2075208622,213261112,2463272603,3855990285,2094854071,198958881,2262029012,4057260610,1759359992,534414190,2176718541,4139329115,1873836001,414664567,2282248934,4279200368,1711684554,285281116,2405801727,4167216745,1634467795,376229701,2685067896,3608007406,1308918612,956543938,2808555105,3495958263,1231636301,1047427035,2932959818,3654703836,1088359270,
936918E3,2847714899,3736837829,1202900863,817233897,3183342108,3401237130,1404277552,615818150,3134207493,3453421203,1423857449,601450431,3009837614,3294710456,1567103746,711928724,3020668471,3272380065,1510334235,755167117],C=x?new Uint32Array(D):D;function E(){}E.prototype.getName=function(){return this.name};E.prototype.getData=function(){return this.data};E.prototype.G=function(){return this.H};function G(e){var b=e.length,d=0,c=Number.POSITIVE_INFINITY,a,f,k,l,m,r,q,g,h,v;for(g=0;g<b;++g)e[g]>d&&(d=e[g]),e[g]<c&&(c=e[g]);a=1<<d;f=new (x?Uint32Array:Array)(a);k=1;l=0;for(m=2;k<=d;){for(g=0;g<b;++g)if(e[g]===k){r=0;q=l;for(h=0;h<k;++h)r=r<<1|q&1,q>>=1;v=k<<16|g;for(h=r;h<a;h+=m)f[h]=v;++l}++k;l<<=1;m<<=1}return[f,d,c]};var J=[],K;for(K=0;288>K;K++)switch(!0){case 143>=K:J.push([K+48,8]);break;case 255>=K:J.push([K-144+400,9]);break;case 279>=K:J.push([K-256+0,7]);break;case 287>=K:J.push([K-280+192,8]);break;default:n("invalid literal: "+K)}
var ca=function(){function e(a){switch(!0){case 3===a:return[257,a-3,0];case 4===a:return[258,a-4,0];case 5===a:return[259,a-5,0];case 6===a:return[260,a-6,0];case 7===a:return[261,a-7,0];case 8===a:return[262,a-8,0];case 9===a:return[263,a-9,0];case 10===a:return[264,a-10,0];case 12>=a:return[265,a-11,1];case 14>=a:return[266,a-13,1];case 16>=a:return[267,a-15,1];case 18>=a:return[268,a-17,1];case 22>=a:return[269,a-19,2];case 26>=a:return[270,a-23,2];case 30>=a:return[271,a-27,2];case 34>=a:return[272,
a-31,2];case 42>=a:return[273,a-35,3];case 50>=a:return[274,a-43,3];case 58>=a:return[275,a-51,3];case 66>=a:return[276,a-59,3];case 82>=a:return[277,a-67,4];case 98>=a:return[278,a-83,4];case 114>=a:return[279,a-99,4];case 130>=a:return[280,a-115,4];case 162>=a:return[281,a-131,5];case 194>=a:return[282,a-163,5];case 226>=a:return[283,a-195,5];case 257>=a:return[284,a-227,5];case 258===a:return[285,a-258,0];default:n("invalid length: "+a)}}var b=[],d,c;for(d=3;258>=d;d++)c=e(d),b[d]=c[2]<<24|c[1]<<
16|c[0];return b}();x&&new Uint32Array(ca);function L(e,b){this.i=[];this.j=32768;this.d=this.f=this.c=this.n=0;this.input=x?new Uint8Array(e):e;this.o=!1;this.k=M;this.w=!1;if(b||!(b={}))b.index&&(this.c=b.index),b.bufferSize&&(this.j=b.bufferSize),b.bufferType&&(this.k=b.bufferType),b.resize&&(this.w=b.resize);switch(this.k){case N:this.a=32768;this.b=new (x?Uint8Array:Array)(32768+this.j+258);break;case M:this.a=0;this.b=new (x?Uint8Array:Array)(this.j);this.e=this.D;this.q=this.A;this.l=this.C;break;default:n(Error("invalid inflate mode"))}}
var N=0,M=1;
L.prototype.g=function(){for(;!this.o;){var e=P(this,3);e&1&&(this.o=!0);e>>>=1;switch(e){case 0:var b=this.input,d=this.c,c=this.b,a=this.a,f=b.length,k=p,l=p,m=c.length,r=p;this.d=this.f=0;d+1>=f&&n(Error("invalid uncompressed block header: LEN"));k=b[d++]|b[d++]<<8;d+1>=f&&n(Error("invalid uncompressed block header: NLEN"));l=b[d++]|b[d++]<<8;k===~l&&n(Error("invalid uncompressed block header: length verify"));d+k>b.length&&n(Error("input buffer is broken"));switch(this.k){case N:for(;a+k>c.length;){r=
m-a;k-=r;if(x)c.set(b.subarray(d,d+r),a),a+=r,d+=r;else for(;r--;)c[a++]=b[d++];this.a=a;c=this.e();a=this.a}break;case M:for(;a+k>c.length;)c=this.e({t:2});break;default:n(Error("invalid inflate mode"))}if(x)c.set(b.subarray(d,d+k),a),a+=k,d+=k;else for(;k--;)c[a++]=b[d++];this.c=d;this.a=a;this.b=c;break;case 1:this.l(da,ea);break;case 2:for(var q=P(this,5)+257,g=P(this,5)+1,h=P(this,4)+4,v=new (x?Uint8Array:Array)(Q.length),s=p,F=p,H=p,w=p,z=p,O=p,I=p,u=p,Z=p,u=0;u<h;++u)v[Q[u]]=P(this,3);if(!x){u=
h;for(h=v.length;u<h;++u)v[Q[u]]=0}s=G(v);w=new (x?Uint8Array:Array)(q+g);u=0;for(Z=q+g;u<Z;)switch(z=R(this,s),z){case 16:for(I=3+P(this,2);I--;)w[u++]=O;break;case 17:for(I=3+P(this,3);I--;)w[u++]=0;O=0;break;case 18:for(I=11+P(this,7);I--;)w[u++]=0;O=0;break;default:O=w[u++]=z}F=x?G(w.subarray(0,q)):G(w.slice(0,q));H=x?G(w.subarray(q)):G(w.slice(q));this.l(F,H);break;default:n(Error("unknown BTYPE: "+e))}}return this.q()};
var S=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15],Q=x?new Uint16Array(S):S,fa=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258,258,258],ga=x?new Uint16Array(fa):fa,ha=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0,0,0],T=x?new Uint8Array(ha):ha,ia=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577],ja=x?new Uint16Array(ia):ia,ka=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,
11,12,12,13,13],U=x?new Uint8Array(ka):ka,V=new (x?Uint8Array:Array)(288),W,la;W=0;for(la=V.length;W<la;++W)V[W]=143>=W?8:255>=W?9:279>=W?7:8;var da=G(V),X=new (x?Uint8Array:Array)(30),Y,ma;Y=0;for(ma=X.length;Y<ma;++Y)X[Y]=5;var ea=G(X);function P(e,b){for(var d=e.f,c=e.d,a=e.input,f=e.c,k=a.length,l;c<b;)f>=k&&n(Error("input buffer is broken")),d|=a[f++]<<c,c+=8;l=d&(1<<b)-1;e.f=d>>>b;e.d=c-b;e.c=f;return l}
function R(e,b){for(var d=e.f,c=e.d,a=e.input,f=e.c,k=a.length,l=b[0],m=b[1],r,q;c<m&&!(f>=k);)d|=a[f++]<<c,c+=8;r=l[d&(1<<m)-1];q=r>>>16;q>c&&n(Error("invalid code length: "+q));e.f=d>>q;e.d=c-q;e.c=f;return r&65535}
L.prototype.l=function(e,b){var d=this.b,c=this.a;this.r=e;for(var a=d.length-258,f,k,l,m;256!==(f=R(this,e));)if(256>f)c>=a&&(this.a=c,d=this.e(),c=this.a),d[c++]=f;else{k=f-257;m=ga[k];0<T[k]&&(m+=P(this,T[k]));f=R(this,b);l=ja[f];0<U[f]&&(l+=P(this,U[f]));c>=a&&(this.a=c,d=this.e(),c=this.a);for(;m--;)d[c]=d[c++-l]}for(;8<=this.d;)this.d-=8,this.c--;this.a=c};
L.prototype.C=function(e,b){var d=this.b,c=this.a;this.r=e;for(var a=d.length,f,k,l,m;256!==(f=R(this,e));)if(256>f)c>=a&&(d=this.e(),a=d.length),d[c++]=f;else{k=f-257;m=ga[k];0<T[k]&&(m+=P(this,T[k]));f=R(this,b);l=ja[f];0<U[f]&&(l+=P(this,U[f]));c+m>a&&(d=this.e(),a=d.length);for(;m--;)d[c]=d[c++-l]}for(;8<=this.d;)this.d-=8,this.c--;this.a=c};
L.prototype.e=function(){var e=new (x?Uint8Array:Array)(this.a-32768),b=this.a-32768,d,c,a=this.b;if(x)e.set(a.subarray(32768,e.length));else{d=0;for(c=e.length;d<c;++d)e[d]=a[d+32768]}this.i.push(e);this.n+=e.length;if(x)a.set(a.subarray(b,b+32768));else for(d=0;32768>d;++d)a[d]=a[b+d];this.a=32768;return a};
L.prototype.D=function(e){var b,d=this.input.length/this.c+1|0,c,a,f,k=this.input,l=this.b;e&&("number"===typeof e.t&&(d=e.t),"number"===typeof e.z&&(d+=e.z));2>d?(c=(k.length-this.c)/this.r[2],f=258*(c/2)|0,a=f<l.length?l.length+f:l.length<<1):a=l.length*d;x?(b=new Uint8Array(a),b.set(l)):b=l;return this.b=b};
L.prototype.q=function(){var e=0,b=this.b,d=this.i,c,a=new (x?Uint8Array:Array)(this.n+(this.a-32768)),f,k,l,m;if(0===d.length)return x?this.b.subarray(32768,this.a):this.b.slice(32768,this.a);f=0;for(k=d.length;f<k;++f){c=d[f];l=0;for(m=c.length;l<m;++l)a[e++]=c[l]}f=32768;for(k=this.a;f<k;++f)a[e++]=b[f];this.i=[];return this.buffer=a};
L.prototype.A=function(){var e,b=this.a;x?this.w?(e=new Uint8Array(b),e.set(this.b.subarray(0,b))):e=this.b.subarray(0,b):(this.b.length>b&&(this.b.length=b),e=this.b);return this.buffer=e};function $(e){this.input=e;this.c=0;this.m=[];this.s=!1}$.prototype.F=function(){this.s||this.g();return this.m.slice()};
$.prototype.g=function(){for(var e=this.input.length;this.c<e;){var b=new E,d=p,c=p,a=p,f=p,k=p,l=p,m=p,r=p,q=p,g=this.input,h=this.c;b.u=g[h++];b.v=g[h++];(31!==b.u||139!==b.v)&&n(Error("invalid file signature:"+b.u+","+b.v));b.p=g[h++];switch(b.p){case 8:break;default:n(Error("unknown compression method: "+b.p))}b.h=g[h++];r=g[h++]|g[h++]<<8|g[h++]<<16|g[h++]<<24;b.H=new Date(1E3*r);b.N=g[h++];b.M=g[h++];0<(b.h&4)&&(b.I=g[h++]|g[h++]<<8,h+=b.I);if(0<(b.h&8)){m=[];for(l=0;0<(k=g[h++]);)m[l++]=String.fromCharCode(k);
b.name=m.join("")}if(0<(b.h&16)){m=[];for(l=0;0<(k=g[h++]);)m[l++]=String.fromCharCode(k);b.J=m.join("")}0<(b.h&2)&&(b.B=B(g,0,h)&65535,b.B!==(g[h++]|g[h++]<<8)&&n(Error("invalid header crc16")));d=g[g.length-4]|g[g.length-3]<<8|g[g.length-2]<<16|g[g.length-1]<<24;g.length-h-4-4<512*d&&(f=d);c=new L(g,{index:h,bufferSize:f});b.data=a=c.g();h=c.c;b.K=q=(g[h++]|g[h++]<<8|g[h++]<<16|g[h++]<<24)>>>0;B(a,p,p)!==q&&n(Error("invalid CRC-32 checksum: 0x"+B(a,p,p).toString(16)+" / 0x"+q.toString(16)));b.L=
d=(g[h++]|g[h++]<<8|g[h++]<<16|g[h++]<<24)>>>0;(a.length&4294967295)!==d&&n(Error("invalid input size: "+(a.length&4294967295)+" / "+d));this.m.push(b);this.c=h}this.s=!0;var v=this.m,s,F,H=0,w=0,z;s=0;for(F=v.length;s<F;++s)w+=v[s].data.length;if(x){z=new Uint8Array(w);for(s=0;s<F;++s)z.set(v[s].data,H),H+=v[s].data.length}else{z=[];for(s=0;s<F;++s)z[s]=v[s].data;z=Array.prototype.concat.apply([],z)}return z};t("Zlib.Gunzip",$);t("Zlib.Gunzip.prototype.decompress",$.prototype.g);t("Zlib.Gunzip.prototype.getMembers",$.prototype.F);t("Zlib.GunzipMember",E);t("Zlib.GunzipMember.prototype.getName",E.prototype.getName);t("Zlib.GunzipMember.prototype.getData",E.prototype.getData);t("Zlib.GunzipMember.prototype.getMtime",E.prototype.G);}).call(this);

},{}],3:[function(require,module,exports){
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

var ViterbiBuilder = require("./viterbi/ViterbiBuilder");
var ViterbiDecoder = require("./viterbi/ViterbiDecoder");
var ViterbiSearcher = require("./viterbi/ViterbiSearcher");
var IpadicFormatter = require("./util/IpadicFormatter");
var ViterbiNode = require("./viterbi/ViterbiNode");
var NODE_TYPE = ViterbiNode.NODE_TYPE;

/**
 * Count characters, regarding a surrogate pair as one character
 */
function countCharacters(text, start, end) {
    var count = 0;
    for (var i = start; i < end; i++) {
        var code = text.charCodeAt(i);
        if (code >= 0xD800 && code <= 0xDBFF && i + 1 < end) {
            var low = text.charCodeAt(i + 1);
            if (low >= 0xDC00 && low <= 0xDFFF) {
                i++;
            }
        }
        count++;
    }
    return count;
}

/**
 * Tokenizer
 * @param {DynamicDictionaries} dic Dictionaries used by this tokenizer
 * @constructor
 */
function Tokenizer(dic) {
    this.token_info_dictionary = dic.token_info_dictionary;
    this.unknown_dictionary = dic.unknown_dictionary;
    this.viterbi_decoder = new ViterbiDecoder(dic);
    this.viterbi_builder = new ViterbiBuilder(dic, this.viterbi_decoder.matcher);  // for getLattice()
    this.viterbi_searcher = new ViterbiSearcher(dic.connection_costs);
    this.formatter = new IpadicFormatter();  // TODO Other dictionaries
}

/**
 * Split into sentence by punctuation
 * @param {string} input Input text
 * @returns {Array.<string>} Sentences end with punctuation
 */
Tokenizer.splitByPunctuation = function (input) {
    var sentences = [];
    var len = input.length;
    var start = 0;
    for (var i = 0; i < len; i++) {
        var ch = input.charCodeAt(i);
        // 、 = 0x3001, 。 = 0x3002
        if (ch === 0x3001 || ch === 0x3002) {
            sentences.push(input.substring(start, i + 1));
            start = i + 1;
        }
    }
    if (start < len) {
        sentences.push(input.substring(start));
    }
    return sentences;
};

/**
 * Tokenize text
 * @param {string} text Input text to analyze
 * @returns {Array} Tokens
 */
Tokenizer.prototype.tokenize = function (text) {
    var tokens = [];
    var position = 1;
    var start = 0;
    var length = text.length;
    // Same as splitByPunctuation(), without making substrings
    for (var i = 0; i < length; i++) {
        var ch = text.charCodeAt(i);
        if (ch === 0x3001 || ch === 0x3002) {
            position = this._tokenizeRange(text, start, i + 1, position, tokens);
            start = i + 1;
        }
    }
    this._tokenizeRange(text, start, length, position, tokens);
    return tokens;
};

/**
 * Tokenize a sentence, which is not split by punctuation
 * @param {string} sentence Sentence to analyze
 * @param {Array} [tokens] Tokens of preceding sentences. New tokens are added to it.
 * @returns {Array} Tokens
 */
Tokenizer.prototype.tokenizeForSentence = function (sentence, tokens) {
    if (tokens == null) {
        tokens = [];
    }
    var position = 1;
    if (tokens.length > 0) {
        var last = tokens[tokens.length - 1];
        position = last.word_position + countCharacters(last.surface_form, 0, last.surface_form.length);
    }
    this._tokenizeRange(sentence, 0, sentence.length, position, tokens);
    return tokens;
};

/**
 * @param {string} text
 * @param {number} start Start index of the sentence
 * @param {number} end End index of the sentence
 * @param {number} position word_position of the first token. A surrogate pair counts as one character.
 * @param {Array} tokens Tokens are added to it
 * @returns {number} word_position of the token next to the sentence
 */
Tokenizer.prototype._tokenizeRange = function (text, start, end, position, tokens) {
    var decoder = this.viterbi_decoder;
    var count = decoder.decode(text, start, end);
    var path_info = decoder.path_info;
    var path_start = decoder.path_start;
    var has_pair = decoder.has_pair;

    for (var i = 0; i < count; i++) {
        var info = path_info[i];
        var word_start = path_start[i];
        var word_end = i + 1 < count ? path_start[i + 1] : end;
        if (info >= 0) {
            tokens.push(this.formatter.formatEntry(info, position, NODE_TYPE.KNOWN,
                this.token_info_dictionary.getFeaturesArray(info)));
        } else {
            tokens.push(this.formatter.formatUnknownEntry(~info, position, NODE_TYPE.UNKNOWN,
                this.unknown_dictionary.getFeaturesArray(~info), text.substring(word_start, word_end)));
        }
        position += has_pair ? countCharacters(text, word_start, word_end) : word_end - word_start;
    }
    return position;
};

/**
 * Build word lattice, to see all candidates. tokenize() does not use this.
 * @param {string} text Input text to analyze
 * @returns {ViterbiLattice} Word lattice
 */
Tokenizer.prototype.getLattice = function (text) {
    return this.viterbi_builder.build(text);
};

module.exports = Tokenizer;

},{"./util/IpadicFormatter":36,"./viterbi/ViterbiBuilder":39,"./viterbi/ViterbiDecoder":40,"./viterbi/ViterbiNode":42,"./viterbi/ViterbiSearcher":43}],4:[function(require,module,exports){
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

},{"./Tokenizer":3,"./loader/NodeDictionaryLoader":19,"./sudachi/SudachiTokenizer":29}],5:[function(require,module,exports){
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
 * CharacterClass
 * @param {number} class_id
 * @param {string} class_name
 * @param {boolean} is_always_invoke
 * @param {boolean} is_grouping
 * @param {number} max_length
 * @constructor
 */
function CharacterClass(class_id, class_name, is_always_invoke, is_grouping, max_length) {
    this.class_id = class_id;
    this.class_name = class_name;
    this.is_always_invoke = is_always_invoke;
    this.is_grouping = is_grouping;
    this.max_length = max_length;
}

module.exports = CharacterClass;

},{}],6:[function(require,module,exports){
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

var InvokeDefinitionMap = require("./InvokeDefinitionMap");
var CharacterClass = require("./CharacterClass");

var DEFAULT_CATEGORY = "DEFAULT";

/**
 * CharacterDefinition represents char.def file and
 * defines behavior of unknown word processing
 * @constructor
 */
function CharacterDefinition() {
    this.character_category_map = new Uint8Array(65536);  // for all UCS2 code points
    this.compatible_category_map = new Uint32Array(65536);  // for all UCS2 code points
    this.invoke_definition_map = null;
}

/**
 * Load CharacterDefinition
 * @param {Uint8Array} cat_map_buffer
 * @param {Uint32Array} compat_cat_map_buffer
 * @param {InvokeDefinitionMap} invoke_def_buffer
 * @returns {CharacterDefinition}
 */
CharacterDefinition.load = function (cat_map_buffer, compat_cat_map_buffer, invoke_def_buffer) {
    var char_def = new CharacterDefinition();
    char_def.character_category_map = cat_map_buffer;
    char_def.compatible_category_map = compat_cat_map_buffer;
    char_def.invoke_definition_map = InvokeDefinitionMap.load(invoke_def_buffer);
    return char_def;
};

CharacterDefinition.parseCharCategory = function (class_id, parsed_category_def) {
    var category = parsed_category_def[1];
    var invoke = parseInt(parsed_category_def[2]);
    var grouping = parseInt(parsed_category_def[3]);
    var max_length = parseInt(parsed_category_def[4]);
    if (!isFinite(invoke) || (invoke !== 0 && invoke !== 1)) {
        console.log("char.def parse error. INVOKE is 0 or 1 in:" + invoke);
        return null;
    }
    if (!isFinite(grouping) || (grouping !== 0 && grouping !== 1)) {
        console.log("char.def parse error. GROUP is 0 or 1 in:" + grouping);
        return null;
    }
    if (!isFinite(max_length) || max_length < 0) {
        console.log("char.def parse error. LENGTH is 1 to n:" + max_length);
        return null;
    }
    var is_invoke = (invoke === 1);
    var is_grouping = (grouping === 1);

    return new CharacterClass(class_id, category, is_invoke, is_grouping, max_length);
};

CharacterDefinition.parseCategoryMapping = function (parsed_category_mapping) {
    var start = parseInt(parsed_category_mapping[1]);
    var default_category = parsed_category_mapping[2];
    var compatible_category = (3 < parsed_category_mapping.length) ? parsed_category_mapping.slice(3) : [];
    if (!isFinite(start) || start < 0 || start > 0xFFFF) {
        console.log("char.def parse error. CODE is invalid:" + start);
    }
    return { start: start, default: default_category, compatible: compatible_category};
};

CharacterDefinition.parseRangeCategoryMapping = function (parsed_category_mapping) {
    var start = parseInt(parsed_category_mapping[1]);
    var end = parseInt(parsed_category_mapping[2]);
    var default_category = parsed_category_mapping[3];
    var compatible_category = (4 < parsed_category_mapping.length) ? parsed_category_mapping.slice(4) : [];
    if (!isFinite(start) || start < 0 || start > 0xFFFF) {
        console.log("char.def parse error. CODE is invalid:" + start);
    }
    if (!isFinite(end) || end < 0 || end > 0xFFFF) {
        console.log("char.def parse error. CODE is invalid:" + end);
    }
    return { start: start, end: end, default: default_category, compatible: compatible_category};
};

/**
 * Initializing method
 * @param {Array} category_mapping Array of category mapping
 */
CharacterDefinition.prototype.initCategoryMappings = function (category_mapping) {
    // Initialize map by DEFAULT class
    var code_point;
    if (category_mapping != null) {
        for (var i = 0; i < category_mapping.length; i++) {
            var mapping = category_mapping[i];
            var end = mapping.end || mapping.start;
            for (code_point = mapping.start; code_point <= end; code_point++) {

                // Default Category class ID
                this.character_category_map[code_point] = this.invoke_definition_map.lookup(mapping.default);

                for (var j = 0; j < mapping.compatible.length; j++) {
                    var bitset = this.compatible_category_map[code_point];
                    var compatible_category = mapping.compatible[j];
                    if (compatible_category == null) {
                        continue;
                    }
                    var class_id = this.invoke_definition_map.lookup(compatible_category);  // Default Category
                    if (class_id == null) {
                        continue;
                    }
                    var class_id_bit = 1 << class_id;
                    bitset = bitset | class_id_bit;  // Set a bit of class ID 例えば、class_idが3のとき、3ビット目に1を立てる
                    this.compatible_category_map[code_point] = bitset;
                }
            }
        }
    }
    var default_id = this.invoke_definition_map.lookup(DEFAULT_CATEGORY);
    if (default_id == null) {
        return;
    }
    for (code_point = 0; code_point < this.character_category_map.length; code_point++) {
        // 他に何のクラスも定義されていなかったときだけ DEFAULT
        if (this.character_category_map[code_point] === 0) {
            // DEFAULT class ID に対応するビットだけ1を立てる
            this.character_category_map[code_point] = 1 << default_id;
        }
    }
};

/**
 * Lookup compatible categories for a character (not included 1st category)
 * @param {string} ch UCS2 character (just 1st character is effective)
 * @returns {Array.<CharacterClass>} character classes
 */
CharacterDefinition.prototype.lookupCompatibleCategory = function (ch) {
    var classes = [];

    /*
     if (SurrogateAwareString.isSurrogatePair(ch)) {
     // Surrogate pair character codes can not be defined by char.def
     return classes;
     }*/
    var code = ch.charCodeAt(0);
    var integer;
    if (code < this.compatible_category_map.length) {
        integer = this.compatible_category_map[code];  // Bitset
    }

    if (integer == null || integer === 0) {
        return classes;
    }

    for (var bit = 0; bit < 32; bit++) {  // Treat "bit" as a class ID
        if (((integer << (31 - bit)) >>> 31) === 1) {
            var character_class = this.invoke_definition_map.getCharacterClass(bit);
            if (character_class == null) {
                continue;
            }
            classes.push(character_class);
        }
    }
    return classes;
};


/**
 * Lookup category for a character
 * @param {string} ch UCS2 character (just 1st character is effective)
 * @returns {CharacterClass} character class
 */
CharacterDefinition.prototype.lookup = function (ch) {

    var class_id;

    var code = ch.charCodeAt(0);
    if (code >= 0xD800 && code <= 0xDFFF) {
        // Characters out of BMP can not be defined by char.def, so set DEFAULT category
        class_id = this.invoke_definition_map.lookup(DEFAULT_CATEGORY);
    } else if (code < this.character_category_map.length) {
        class_id = this.character_category_map[code];  // Read as integer value
    }

    if (class_id == null) {
        class_id = this.invoke_definition_map.lookup(DEFAULT_CATEGORY);
    }

    return this.invoke_definition_map.getCharacterClass(class_id);
};

module.exports = CharacterDefinition;

},{"./CharacterClass":5,"./InvokeDefinitionMap":9}],7:[function(require,module,exports){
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
 * Connection costs matrix from cc.dat file.
 * 2 dimension matrix [forward_id][backward_id] -> cost
 * @constructor
 * @param {number} forward_dimension
 * @param {number} backward_dimension
 */
function ConnectionCosts(forward_dimension, backward_dimension) {
    this.forward_dimension = forward_dimension;
    this.backward_dimension = backward_dimension;

    // leading 2 integers for forward_dimension, backward_dimension, respectively
    this.buffer = new Int16Array(forward_dimension * backward_dimension + 2);
    this.buffer[0] = forward_dimension;
    this.buffer[1] = backward_dimension;
}

ConnectionCosts.prototype.put = function (forward_id, backward_id, cost) {
    var index = forward_id * this.backward_dimension + backward_id + 2;
    if (this.buffer.length < index + 1) {
        throw "ConnectionCosts buffer overflow";
    }
    this.buffer[index] = cost;
};

ConnectionCosts.prototype.get = function (forward_id, backward_id) {
    return this.buffer[forward_id * this.backward_dimension + backward_id + 2];
};

ConnectionCosts.prototype.loadConnectionCosts = function (connection_costs_buffer) {
    this.forward_dimension = connection_costs_buffer[0];
    this.backward_dimension = connection_costs_buffer[1];
    this.buffer = connection_costs_buffer;
};

module.exports = ConnectionCosts;

},{}],8:[function(require,module,exports){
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

var doublearray = require("doublearray");
var TokenInfoDictionary = require("./TokenInfoDictionary");
var ConnectionCosts = require("./ConnectionCosts");
var UnknownDictionary = require("./UnknownDictionary");

/**
 * Dictionaries container for Tokenizer
 * @param {DoubleArray} trie
 * @param {TokenInfoDictionary} token_info_dictionary
 * @param {ConnectionCosts} connection_costs
 * @param {UnknownDictionary} unknown_dictionary
 * @constructor
 */
function DynamicDictionaries(trie, token_info_dictionary, connection_costs, unknown_dictionary) {
    if (trie != null) {
        this.trie = trie;
    } else {
        this.trie = doublearray.builder(0).build([
            {k: "", v: 1}
        ]);
    }
    if (token_info_dictionary != null) {
        this.token_info_dictionary = token_info_dictionary;
    } else {
        this.token_info_dictionary = new TokenInfoDictionary();
    }
    if (connection_costs != null) {
        this.connection_costs = connection_costs;
    } else {
        // backward_size * backward_size
        this.connection_costs = new ConnectionCosts(0, 0);
    }
    if (unknown_dictionary != null) {
        this.unknown_dictionary = unknown_dictionary;
    } else {
        this.unknown_dictionary = new UnknownDictionary();
    }
}

// from base.dat & check.dat
DynamicDictionaries.prototype.loadTrie = function (base_buffer, check_buffer) {
    this.trie = doublearray.load(base_buffer, check_buffer);
    return this;
};

DynamicDictionaries.prototype.loadTokenInfoDictionaries = function (token_info_buffer, pos_buffer, target_map_buffer) {
    this.token_info_dictionary.loadDictionary(token_info_buffer);
    this.token_info_dictionary.loadPosVector(pos_buffer);
    this.token_info_dictionary.loadTargetMap(target_map_buffer);
    return this;
};

DynamicDictionaries.prototype.loadConnectionCosts = function (cc_buffer) {
    this.connection_costs.loadConnectionCosts(cc_buffer);
    return this;
};

DynamicDictionaries.prototype.loadUnknownDictionaries = function (unk_buffer, unk_pos_buffer, unk_map_buffer, cat_map_buffer, compat_cat_map_buffer, invoke_def_buffer) {
    this.unknown_dictionary.loadUnknownDictionaries(unk_buffer, unk_pos_buffer, unk_map_buffer, cat_map_buffer, compat_cat_map_buffer, invoke_def_buffer);
    return this;
};

module.exports = DynamicDictionaries;

},{"./ConnectionCosts":7,"./TokenInfoDictionary":12,"./UnknownDictionary":13,"doublearray":1}],9:[function(require,module,exports){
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
var CharacterClass = require("./CharacterClass");

/**
 * InvokeDefinitionMap represents invoke definition a part of char.def
 * @constructor
 */
function InvokeDefinitionMap() {
    this.map = [];
    this.lookup_table = {};  // Just for building dictionary
}

/**
 * Load InvokeDefinitionMap from buffer
 * @param {Uint8Array} invoke_def_buffer
 * @returns {InvokeDefinitionMap}
 */
InvokeDefinitionMap.load = function (invoke_def_buffer) {
    var invoke_def = new InvokeDefinitionMap();
    var character_category_definition = [];

    var buffer = new ByteBuffer(invoke_def_buffer);
    while (buffer.position + 1 < buffer.size()) {
        var class_id = character_category_definition.length;
        var is_always_invoke = buffer.get();
        var is_grouping = buffer.get();
        var max_length = buffer.getInt();
        var class_name = buffer.getString();
        character_category_definition.push(new CharacterClass(class_id, class_name, is_always_invoke, is_grouping, max_length));
    }

    invoke_def.init(character_category_definition);

    return invoke_def;
};

/**
 * Initializing method
 * @param {Array.<CharacterClass>} character_category_definition Array of CharacterClass
 */
InvokeDefinitionMap.prototype.init = function (character_category_definition) {
    if (character_category_definition == null) {
        return;
    }
    for (var i = 0; i < character_category_definition.length; i++) {
        var character_class = character_category_definition[i];
        this.map[i] = character_class;
        this.lookup_table[character_class.class_name] = i;
    }
};

/**
 * Get class information by class ID
 * @param {number} class_id
 * @returns {CharacterClass}
 */
InvokeDefinitionMap.prototype.getCharacterClass = function (class_id) {
    return this.map[class_id];
};

/**
 * For building character definition dictionary
 * @param {string} class_name character
 * @returns {number} class_id
 */
InvokeDefinitionMap.prototype.lookup = function (class_name) {
    var class_id = this.lookup_table[class_name];
    if (class_id == null) {
        return null;
    }
    return class_id;
};

/**
 * Transform from map to binary buffer
 * @returns {Uint8Array}
 */
InvokeDefinitionMap.prototype.toBuffer = function () {
    var buffer = new ByteBuffer();
    for (var i = 0; i < this.map.length; i++) {
        var char_class = this.map[i];
        buffer.put(char_class.is_always_invoke);
        buffer.put(char_class.is_grouping);
        buffer.putInt(char_class.max_length);
        buffer.putString(char_class.class_name);
    }
    buffer.shrink();
    return buffer.buffer;
};

module.exports = InvokeDefinitionMap;

},{"../util/ByteBuffer":35,"./CharacterClass":5}],10:[function(require,module,exports){
"use strict";

var ByteBuffer = require("../util/ByteBuffer");

// IPADIC の品詞表を共有し、基本形と表層形、発音と読みが同一なら一度だけ格納する。
// ヘッダーは識別子・元のバイト数・語数・品詞数。続いて各語の位置、品詞表、各語のデータ。
// 語の位置は tid.dat と同じ順序。元の辞書の語 ID や接続コストは変更しない。
function PackedFeatures(bytes) {
    this.bytes = bytes;
    var view = this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.size = view.getUint32(4, true);
    this.count = view.getUint32(8, true);
    var tagCount = view.getUint32(12, true);
    var start = 16 + 4 * (this.count + 1);
    if (view.getUint32(0, true) !== PackedFeatures.MAGIC || start > bytes.length || !this.count ||
        !tagCount || tagCount > 65536 || view.getUint32(start - 4, true) !== bytes.length) {
        throw new Error("IPADIC の圧縮品詞表が不正です");
    }
    var tags = this.tags = [];
    for (var i = 0; i < tagCount; i++) {
        var end = bytes.indexOf(0, start);
        if (end === -1) {
            throw new Error("IPADIC の品詞表が途中で切れています");
        }
        var tag = decoder.decode(bytes.subarray(start, end)).split(",");
        if (tag.length !== 6) {
            throw new Error("IPADIC の品詞数が不正です");
        }
        tags.push(tag);
        start = end + 1;
    }
    if (view.getUint32(16, true) !== start) {
        throw new Error("IPADIC の語の開始位置が不正です");
    }
    // 不正な参照を遅延デコード時に持ち越さず、読み込みの完了前に検出する。
    for (var j = 0; j < this.count; j++) {
        var next = view.getUint32(20 + j * 4, true);
        if (next < start + 3 || next > bytes.length || view.getUint16(start, true) >= tagCount) {
            throw new Error("IPADIC の語の位置または品詞が不正です");
        }
        start = next;
    }
}

var decoder = new TextDecoder("utf-8");
PackedFeatures.MAGIC = 0x014150ff;

PackedFeatures.prototype.get = function (index) {
    var start = this.view.getUint32(16 + index * 4, true);
    var end = this.view.getUint32(20 + index * 4, true);
    var tag = this.tags[this.view.getUint16(start, true)];
    var word = decoder.decode(this.bytes.subarray(start + 2, end)).split(",");
    return [word[0], tag[0], tag[1], tag[2], tag[3], tag[4], tag[5],
        word[2] || word[0], word[1], word[3] || word[1]];
};

// 互換用。外部から pos_buffer 自体を参照した場合だけ元の並びに戻す。
PackedFeatures.prototype.unpack = function () {
    var result = new ByteBuffer(this.size);
    for (var i = 0; i < this.count; i++) {
        result.putString(this.get(i).join(","));
    }
    result.position = 0;
    return result;
};

module.exports = PackedFeatures;

},{"../util/ByteBuffer":35}],11:[function(require,module,exports){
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

},{}],12:[function(require,module,exports){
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

},{"../util/ByteBuffer":35,"./PackedFeatures":10,"./WordIndex":14}],13:[function(require,module,exports){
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

var TokenInfoDictionary = require("./TokenInfoDictionary");
var CharacterDefinition = require("./CharacterDefinition");

/**
 * UnknownDictionary
 * @constructor
 */
function UnknownDictionary() {
    // target_map: class_id (of CharacterClass) -> token_info_id (of unknown class)
    TokenInfoDictionary.call(this);
    this.character_definition = null;
}

// Inherit from TokenInfoDictionary as a super class
UnknownDictionary.prototype = Object.create(TokenInfoDictionary.prototype);

UnknownDictionary.prototype.characterDefinition = function (character_definition) {
    this.character_definition = character_definition;
    return this;
};

UnknownDictionary.prototype.lookup = function (ch) {
    return this.character_definition.lookup(ch);
};

UnknownDictionary.prototype.lookupCompatibleCategory = function (ch) {
    return this.character_definition.lookupCompatibleCategory(ch);
};

UnknownDictionary.prototype.loadUnknownDictionaries = function (unk_buffer, unk_pos_buffer, unk_map_buffer, cat_map_buffer, compat_cat_map_buffer, invoke_def_buffer) {
    this.loadDictionary(unk_buffer);
    this.loadPosVector(unk_pos_buffer);
    this.loadTargetMap(unk_map_buffer);
    this.character_definition = CharacterDefinition.load(cat_map_buffer, compat_cat_map_buffer, invoke_def_buffer);
};

module.exports = UnknownDictionary;

},{"./CharacterDefinition":6,"./TokenInfoDictionary":12}],14:[function(require,module,exports){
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

},{}],15:[function(require,module,exports){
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

var CharacterDefinition = require("../CharacterDefinition");
var InvokeDefinitionMap = require("../InvokeDefinitionMap");

var CATEGORY_DEF_PATTERN = /^(\w+)\s+(\d)\s+(\d)\s+(\d)/;
var CATEGORY_MAPPING_PATTERN = /^(0x[0-9A-F]{4})(?:\s+([^#\s]+))(?:\s+([^#\s]+))*/;
var RANGE_CATEGORY_MAPPING_PATTERN = /^(0x[0-9A-F]{4})\.\.(0x[0-9A-F]{4})(?:\s+([^#\s]+))(?:\s+([^#\s]+))*/;

/**
 * CharacterDefinitionBuilder
 * @constructor
 */
function CharacterDefinitionBuilder() {
    this.char_def = new CharacterDefinition();
    this.char_def.invoke_definition_map = new InvokeDefinitionMap();
    this.character_category_definition = [];
    this.category_mapping = [];
}

CharacterDefinitionBuilder.prototype.putLine = function (line) {
    var parsed_category_def = CATEGORY_DEF_PATTERN.exec(line);
    if (parsed_category_def != null) {
        var class_id = this.character_category_definition.length;
        var char_class = CharacterDefinition.parseCharCategory(class_id, parsed_category_def);
        if (char_class == null) {
            return;
        }
        this.character_category_definition.push(char_class);
        return;
    }
    var parsed_category_mapping = CATEGORY_MAPPING_PATTERN.exec(line);
    if (parsed_category_mapping != null) {
        var mapping = CharacterDefinition.parseCategoryMapping(parsed_category_mapping);
        this.category_mapping.push(mapping);
    }
    var parsed_range_category_mapping = RANGE_CATEGORY_MAPPING_PATTERN.exec(line);
    if (parsed_range_category_mapping != null) {
        var range_mapping = CharacterDefinition.parseRangeCategoryMapping(parsed_range_category_mapping);
        this.category_mapping.push(range_mapping);
    }
};

CharacterDefinitionBuilder.prototype.build = function () {
    // TODO If DEFAULT category does not exist, throw error
    this.char_def.invoke_definition_map.init(this.character_category_definition);
    this.char_def.initCategoryMappings(this.category_mapping);
    return this.char_def;
};

module.exports = CharacterDefinitionBuilder;

},{"../CharacterDefinition":6,"../InvokeDefinitionMap":9}],16:[function(require,module,exports){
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

var ConnectionCosts = require("../ConnectionCosts");

/**
 * Builder class for constructing ConnectionCosts object
 * @constructor
 */
function ConnectionCostsBuilder() {
    this.lines = 0;
    this.connection_cost = null;
}

ConnectionCostsBuilder.prototype.putLine = function (line) {
    if (this.lines === 0) {
        var dimensions = line.split(" ");
        var forward_dimension = dimensions[0];
        var backward_dimension = dimensions[1];

        if (forward_dimension < 0 || backward_dimension < 0) {
            throw "Parse error of matrix.def";
        }

        this.connection_cost = new ConnectionCosts(forward_dimension, backward_dimension);
        this.lines++;
        return this;
    }

    var costs = line.split(" ");

    if (costs.length !== 3) {
        return this;
    }

    var forward_id = parseInt(costs[0]);
    var backward_id = parseInt(costs[1]);
    var cost = parseInt(costs[2]);

    if (forward_id < 0 || backward_id < 0 || !isFinite(forward_id) || !isFinite(backward_id) ||
        this.connection_cost.forward_dimension <= forward_id || this.connection_cost.backward_dimension <= backward_id) {
        throw "Parse error of matrix.def";
    }

    this.connection_cost.put(forward_id, backward_id, cost);
    this.lines++;
    return this;
};

ConnectionCostsBuilder.prototype.build = function () {
    return this.connection_cost;
};

module.exports = ConnectionCostsBuilder;

},{"../ConnectionCosts":7}],17:[function(require,module,exports){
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

var doublearray = require("doublearray");
var DynamicDictionaries = require("../DynamicDictionaries");
var TokenInfoDictionary = require("../TokenInfoDictionary");
var ConnectionCostsBuilder = require("./ConnectionCostsBuilder");
var CharacterDefinitionBuilder = require("./CharacterDefinitionBuilder");
var UnknownDictionary = require("../UnknownDictionary");

/**
 * Build dictionaries (token info, connection costs)
 *
 * Generates from matrix.def
 * cc.dat: Connection costs
 *
 * Generates from *.csv
 * dat.dat: Double array
 * tid.dat: Token info dictionary
 * tid_map.dat: targetMap
 * tid_pos.dat: posList (part of speech)
 */
function DictionaryBuilder() {
    // Array of entries, each entry in Mecab form
    // (0: surface form, 1: left id, 2: right id, 3: word cost, 4: part of speech id, 5-: other features)
    this.tid_entries = [];
    this.unk_entries = [];
    this.cc_builder = new ConnectionCostsBuilder();
    this.cd_builder = new CharacterDefinitionBuilder();
}

DictionaryBuilder.prototype.addTokenInfoDictionary = function (line) {
    var new_entry = line.split(",");
    this.tid_entries.push(new_entry);
    return this;
};

/**
 * Put one line of "matrix.def" file for building ConnectionCosts object
 * @param {string} line is a line of "matrix.def"
 */
DictionaryBuilder.prototype.putCostMatrixLine = function (line) {
    this.cc_builder.putLine(line);
    return this;
};

DictionaryBuilder.prototype.putCharDefLine = function (line) {
    this.cd_builder.putLine(line);
    return this;
};

/**
 * Put one line of "unk.def" file for building UnknownDictionary object
 * @param {string} line is a line of "unk.def"
 */
DictionaryBuilder.prototype.putUnkDefLine = function (line) {
    this.unk_entries.push(line.split(","));
    return this;
};

DictionaryBuilder.prototype.build = function () {
    var dictionaries = this.buildTokenInfoDictionary();
    var unknown_dictionary = this.buildUnknownDictionary();

    return new DynamicDictionaries(dictionaries.trie, dictionaries.token_info_dictionary, this.cc_builder.build(), unknown_dictionary);
};

/**
 * Build TokenInfoDictionary
 *
 * @returns {{trie: *, token_info_dictionary: *}}
 */
DictionaryBuilder.prototype.buildTokenInfoDictionary = function () {

    var token_info_dictionary = new TokenInfoDictionary();

    // using as hashmap, string -> string (word_id -> surface_form) to build dictionary
    var dictionary_entries = token_info_dictionary.buildDictionary(this.tid_entries);

    var trie = this.buildDoubleArray();

    for (var token_info_id in dictionary_entries) {
        var surface_form = dictionary_entries[token_info_id];
        var trie_id = trie.lookup(surface_form);

        // Assertion
        // if (trie_id < 0) {
        //     console.log("Not Found:" + surface_form);
        // }

        token_info_dictionary.addMapping(trie_id, token_info_id);
    }

    return {
        trie: trie,
        token_info_dictionary: token_info_dictionary
    };
};

DictionaryBuilder.prototype.buildUnknownDictionary = function () {

    var unk_dictionary = new UnknownDictionary();

    // using as hashmap, string -> string (word_id -> surface_form) to build dictionary
    var dictionary_entries = unk_dictionary.buildDictionary(this.unk_entries);

    var char_def = this.cd_builder.build(); // Create CharacterDefinition

    unk_dictionary.characterDefinition(char_def);

    for (var token_info_id in dictionary_entries) {
        var class_name = dictionary_entries[token_info_id];
        var class_id = char_def.invoke_definition_map.lookup(class_name);

        // Assertion
        // if (trie_id < 0) {
        //     console.log("Not Found:" + surface_form);
        // }

        unk_dictionary.addMapping(class_id, token_info_id);
    }

    return unk_dictionary;
};

/**
 * Build double array trie
 *
 * @returns {DoubleArray} Double-Array trie
 */
DictionaryBuilder.prototype.buildDoubleArray = function () {
    var trie_id = 0;
    var words = this.tid_entries.map(function (entry) {
        var surface_form = entry[0];
        return { k: surface_form, v: trie_id++ };
    });

    var builder = doublearray.builder(1024 * 1024);
    return builder.build(words);
};

module.exports = DictionaryBuilder;

},{"../DynamicDictionaries":8,"../TokenInfoDictionary":12,"../UnknownDictionary":13,"./CharacterDefinitionBuilder":15,"./ConnectionCostsBuilder":16,"doublearray":1}],18:[function(require,module,exports){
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

var TokenizerBuilder = require("./TokenizerBuilder");
var DictionaryBuilder = require("./dict/builder/DictionaryBuilder");

// Public methods
var kuromoji = {
    builder: function (option) {
        return new TokenizerBuilder(option);
    },
    dictionaryBuilder: function () {
        return new DictionaryBuilder();
    }
};

module.exports = kuromoji;

},{"./TokenizerBuilder":4,"./dict/builder/DictionaryBuilder":17}],19:[function(require,module,exports){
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

},{"./DictionaryLoader":20,"zlibjs/bin/gunzip.min.js":2}],20:[function(require,module,exports){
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
var PackedFeatures = require("../dict/PackedFeatures");
var SudachiDictionaryReader = require("../sudachi/SudachiDictionaryReader");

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
        var features = buffers[3];
        if (features instanceof PackedFeatures) {
            if (features.count * 10 !== buffers[2].byteLength) {
                return load_callback(new Error("IPADIC の辞書と圧縮品詞表の語数が一致しません"), dic);
            }
        } else if (!(features instanceof Uint8Array)) {
            features = new Uint8Array(features);
        }
        dic.loadTokenInfoDictionaries(new Uint8Array(buffers[2]), features, new Uint8Array(buffers[4]));
        // Connection cost matrix
        dic.loadConnectionCosts(new Int16Array(buffers[5]));
        // Unknown dictionaries
        dic.loadUnknownDictionaries(new Uint8Array(buffers[6]), new Uint8Array(buffers[7]), new Uint8Array(buffers[8]),
            new Uint8Array(buffers[9]), new Uint32Array(buffers[10]), new Uint8Array(buffers[11]));
        load_callback(null, dic);
    });
};

/**
 * Load a binary dictionary of Sudachi, whose path is dic_path. It may be gzipped.
 * @param {DictionaryLoader~onLoadSudachi} load_callback Callback function called after loaded
 */
DictionaryLoader.prototype.loadSudachi = function (load_callback) {
    // The callback is called out of the promise, so that an error in it is not taken as a rejection
    function finish(err, dictionary) {
        setTimeout(function () {
            load_callback(err, dictionary);
        }, 0);
    }
    this._openSource(this.dic_path).then(function (source) {
        return new SudachiDictionaryReader(source).read().then(function (dictionary) {
            return source.close().then(function () {
                return dictionary;
            });
        }, function (err) {
            function fail() {
                throw err;
            }
            return source.close().then(fail, fail);
        });
    }).then(function (dictionary) {
        finish(null, dictionary);
    }, finish);
};

/**
 * Open a file to read parts of it. This default implementation holds the whole file until it is closed.
 * @param {string} file
 * @returns {Promise.<Object>} Source for SudachiDictionaryReader, which also has close() to return a promise
 */
DictionaryLoader.prototype._openSource = function (file) {
    var loadArrayBuffer = this.loadArrayBuffer;
    return new Promise(function (resolve, reject) {
        loadArrayBuffer(file, function (err, buffer) {
            if (err) {
                return reject(err);
            }
            resolve({
                size: buffer.byteLength,
                read: function (start, size) {
                    return Promise.resolve(new Uint8Array(buffer, start, size));
                },
                close: function () {
                    buffer = null;
                    return Promise.resolve();
                }
            });
        });
    });
};

/**
 * Load files in parallel. The callback is called once, on the first error or after all files are loaded.
 */
DictionaryLoader.prototype._loadAll = function (filenames, callback) {
    var loadArrayBuffer = this.loadArrayBuffer;
    var loadFeatures = this.loadFeatures || loadArrayBuffer;
    var buffers = [];
    var rest = filenames.length;

    // Not path.join(), which breaks "//" in URL
    var prefix = this.dic_path;
    if (prefix !== "" && !/[\/\\]$/.test(prefix)) {
        prefix += "/";
    }

    filenames.forEach(function (filename, i) {
        var load = filename === "tid_pos.dat.gz" ? loadFeatures : loadArrayBuffer;
        load(prefix + filename, function (err, buffer) {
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

/**
 * Callback
 * @callback DictionaryLoader~onLoadSudachi
 * @param {Object} err Error object
 * @param {SudachiDictionary} dictionary Loaded dictionary
 */

module.exports = DictionaryLoader;

},{"../dict/DynamicDictionaries":8,"../dict/PackedFeatures":10,"../sudachi/SudachiDictionaryReader":26}],21:[function(require,module,exports){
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

},{}],22:[function(require,module,exports){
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

// 0 to 9
var DIGITS = { "〇": 0, "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9 };
// Exponents of 10
var SMALL_UNITS = { "十": 1, "百": 2, "千": 3 };
var LARGE_UNITS = { "万": 4, "億": 8, "兆": 12 };

/**
 * Decimal number of any length: significand * 10^scale, or with a decimal point at `point` of the significand
 */
function Decimal() {
    this.clear();
}

Decimal.prototype.clear = function () {
    this.significand = "";
    this.scale = 0;
    this.point = -1;
    this.is_all_zero = true;
};

Decimal.prototype.isEmpty = function () {
    return this.significand === "";
};

Decimal.prototype.append = function (digit) {
    if (digit !== 0) {
        this.is_all_zero = false;
    }
    this.significand += digit;
};

Decimal.prototype.shift = function (exponent) {
    if (this.isEmpty()) {
        this.significand = "1";  // 十 is 10
    }
    this.scale += exponent;
};

Decimal.prototype.setPoint = function () {
    if (this.scale !== 0 || this.point >= 0) {
        return false;
    }
    this.point = this.significand.length;
    return true;
};

Decimal.prototype._normalizeScale = function () {
    if (this.point < 0) {
        return;
    }
    var fraction = this.significand.length - this.point;
    if (fraction > this.scale) {
        this.point += this.scale;
        this.scale = 0;
    } else {
        this.scale -= fraction;
        this.point = -1;
    }
};

Decimal.prototype._getIntegerLength = function () {
    this._normalizeScale();
    return this.point >= 0 ? this.point : this.significand.length + this.scale;
};

/**
 * Add a smaller number, such as 五十 to 三百
 * @returns {boolean} false if it is not smaller than the last unit
 */
Decimal.prototype.add = function (number) {
    if (number.isEmpty()) {
        return true;
    }
    if (this.isEmpty()) {
        this.significand = number.significand;
        this.scale = number.scale;
        this.point = number.point;
        return true;
    }
    this._normalizeScale();
    var length = number._getIntegerLength();
    if (this.scale < length) {
        return false;
    }
    this.significand += "0".repeat(this.scale - length);
    if (number.point >= 0) {
        this.point = this.significand.length + number.point;
    }
    this.significand += number.significand;
    this.scale = number.scale;
    return true;
};

Decimal.prototype.toString = function () {
    if (this.isEmpty()) {
        return "0";
    }
    this._normalizeScale();
    if (this.scale > 0) {
        return this.significand + "0".repeat(this.scale);
    }
    if (this.point >= 0) {
        var integer = this.significand.slice(0, this.point) || "0";
        var fraction = this.significand.slice(this.point).replace(/0+$/, "");
        return fraction === "" ? integer : integer + "." + fraction;
    }
    return this.significand;
};

/**
 * NumericParser reads a number such as 1,234.5 and 一億二千万, one character at a time
 * @constructor
 */
function NumericParser() {
    this.total = new Decimal();
    this.subtotal = new Decimal();  // Less than 万
    this.current = new Decimal();
    this.clear();
}

NumericParser.prototype.clear = function () {
    this.total.clear();
    this.subtotal.clear();
    this.current.clear();
    this.digit_length = 0;
    this.is_first_digit = true;
    this.has_comma = false;
    this.has_hanging_point = false;
    this.error = null;  // "," or "." if it is wrong as a part of the number
};

NumericParser.prototype._fail = function (error) {
    this.error = error;
    return false;
};

NumericParser.prototype._isCommaValid = function () {
    if (this.is_first_digit) {
        return false;
    }
    if (this.has_comma) {
        return this.digit_length === 3;
    }
    return this.digit_length <= 3 && !this.current.isEmpty() && !this.current.is_all_zero;
};

NumericParser.prototype._endUnit = function () {
    this.current.clear();
    this.is_first_digit = true;
    this.digit_length = 0;
    this.has_comma = false;
};

/**
 * @param {string} ch
 * @returns {boolean} false if the character can not follow the preceding ones
 */
NumericParser.prototype.append = function (ch) {
    if (ch === ".") {
        this.has_hanging_point = true;
        if (this.is_first_digit) {
            return this._fail(".");
        }
        if (this.has_comma && !this._isCommaValid()) {
            return this._fail(",");
        }
        if (!this.current.setPoint()) {
            return this._fail(".");
        }
        this.has_comma = false;
        return true;
    }
    if (ch === ",") {
        if (!this._isCommaValid()) {
            return this._fail(",");
        }
        this.has_comma = true;
        this.digit_length = 0;
        return true;
    }
    if (SMALL_UNITS.hasOwnProperty(ch)) {
        this.current.shift(SMALL_UNITS[ch]);
        if (!this.subtotal.add(this.current)) {
            return false;
        }
        this._endUnit();
        return true;
    }
    if (LARGE_UNITS.hasOwnProperty(ch)) {
        if (!this.subtotal.add(this.current) || this.subtotal.isEmpty()) {
            return false;
        }
        this.subtotal.shift(LARGE_UNITS[ch]);
        if (!this.total.add(this.subtotal)) {
            return false;
        }
        this.subtotal.clear();
        this._endUnit();
        return true;
    }
    var digit = ch >= "0" && ch <= "9" ? Number(ch) : DIGITS[ch];
    if (digit === undefined) {
        return false;
    }
    this.current.append(digit);
    this.is_first_digit = false;
    this.digit_length++;
    this.has_hanging_point = false;
    return true;
};

/**
 * Finish the number
 * @returns {boolean} true if the number is valid
 */
NumericParser.prototype.done = function () {
    var is_valid = this.subtotal.add(this.current) && this.total.add(this.subtotal);
    if (this.has_hanging_point) {
        return this._fail(".");
    }
    if (this.has_comma && this.digit_length !== 3) {
        return this._fail(",");
    }
    return is_valid;
};

/**
 * @returns {string} Number in ASCII digits. Call this after done().
 */
NumericParser.prototype.getNormalized = function () {
    return this.total.toString();
};

module.exports = NumericParser;

},{}],23:[function(require,module,exports){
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

var characters = require("./characters");
var NumericParser = require("./NumericParser");

var COMMA = 0x2C;
var POINT = 0x2E;

// Katakana words shorter than this are joined with adjacent katakana
var MIN_KATAKANA_LENGTH = 3;

/**
 * Word in the path
 * @param {number} word_id word_id of a known word, or ~id of an unknown word
 * @param {number} start Start index in the normalized sentence
 * @param {number} end
 * @param {number} pos_id
 * @param {string} [normalized_form] Set if the word is made by joining words
 * @constructor
 */
function PathWord(word_id, start, end, pos_id, normalized_form) {
    this.word_id = word_id;
    this.start = start;
    this.end = end;
    this.pos_id = pos_id;
    this.normalized_form = normalized_form;
}

PathWord.prototype.isJoined = function () {
    return this.normalized_form !== undefined;
};

PathWord.prototype.isKnown = function () {
    return this.word_id >= 0 && !this.isJoined();
};

/**
 * PathRewriter corrects the best path: numbers and unknown katakana words are joined, and
 * compound words are split into shorter units
 * @param {SudachiDictionary} dictionary
 * @param {SudachiDecoder} decoder It has the lattice of the sentence when rewrite() is called
 * @param {string} mode "A", "B" or "C" (no split)
 * @constructor
 */
function PathRewriter(dictionary, decoder, mode) {
    this.dictionary = dictionary;
    this.decoder = decoder;
    this.mode = mode;
    this.numeral_pos_id = dictionary.findPosId(characters.NUMERAL);
    this.noun_pos_id = dictionary.findPosId(characters.NOUN);
    this.numeric_parser = new NumericParser();
}

/**
 * @param {SudachiInput} input
 * @param {Array.<PathWord>} path
 * @returns {Array.<PathWord>}
 */
PathRewriter.prototype.rewrite = function (input, path) {
    if ((input.all_categories & (characters.NUMERIC | characters.KANJINUMERIC)) !== 0) {
        this._joinNumbers(input, path);
    }
    if ((input.all_categories & characters.KATAKANA) !== 0) {
        this._joinKatakana(input, path);
    }
    return this.mode === "C" ? path : this._split(input, path);
};

function join(path, begin, end, pos_id, normalized_form) {
    var joined = new PathWord(path[begin].word_id, path[begin].start, path[end - 1].end, pos_id, normalized_form);
    path.splice(begin, end - begin, joined);
}

PathRewriter.prototype._getNormalizedForm = function (input, word) {
    return word.word_id >= 0 ? this.dictionary.getNormalizedForm(word.word_id) : input.substring(word.start, word.end);
};

PathRewriter.prototype._joinNumbers = function (input, path) {
    var parser = this.numeric_parser;
    var begin = -1;
    // A comma and a point are regarded as symbols, after the number turned out to be wrong because of it
    var is_comma_numeric = true;
    var is_point_numeric = true;

    for (var i = 0; i < path.length; i++) {
        var categories = input.getCommonCategories(path[i].start, path[i].end);
        var symbol = path[i].end - path[i].start === 1 ? input.codes[path[i].start] : 0;
        if ((categories & (characters.NUMERIC | characters.KANJINUMERIC)) !== 0 ||
            is_point_numeric && symbol === POINT || is_comma_numeric && symbol === COMMA) {
            if (begin < 0) {
                parser.clear();
                begin = i;
            }
            var form = this._getNormalizedForm(input, path[i]);
            for (var k = 0; k < form.length; k++) {
                if (!parser.append(form.charAt(k))) {
                    if (parser.error === ",") {
                        is_comma_numeric = false;
                        i = begin - 1;
                    } else if (parser.error === ".") {
                        is_point_numeric = false;
                        i = begin - 1;
                    }
                    begin = -1;
                    break;
                }
            }
            continue;
        }
        if (begin >= 0) {
            i = this._joinNumber(input, path, begin, i);
            begin = -1;
        }
        if (symbol !== COMMA) {
            is_comma_numeric = true;
        }
        if (symbol !== POINT) {
            is_point_numeric = true;
        }
    }
    if (begin >= 0) {
        this._joinNumber(input, path, begin, path.length);
    }
};

/**
 * @returns {number} Index of the word to skip, after which numbers are searched
 */
PathRewriter.prototype._joinNumber = function (input, path, begin, end) {
    var parser = this.numeric_parser;
    var last = end;
    if (!parser.done()) {
        // The last comma or point is not a part of the number
        if (parser.error === null || this._getNormalizedForm(input, path[end - 1]) !== parser.error) {
            return end;
        }
        last = end - 1;
    }
    var normalized_form = parser.getNormalized();
    if (path[begin].pos_id === this.numeral_pos_id &&
        (last - begin > 1 || normalized_form !== this._getNormalizedForm(input, path[begin]))) {
        join(path, begin, last, this.numeral_pos_id, normalized_form);
    }
    // If it is not joined, the rest may be another number
    return begin + 1 + (end - last);
};

PathRewriter.prototype._joinKatakana = function (input, path) {
    function isKatakana(word) {
        return (input.getCommonCategories(word.start, word.end) & characters.KATAKANA) !== 0;
    }

    for (var i = 0; i < path.length; i++) {
        var word = path[i];
        if (!isKatakana(word) || word.isKnown() && input.countCharacters(word.start, word.end) >= MIN_KATAKANA_LENGTH) {
            continue;
        }
        var begin = i;
        while (begin > 0 && isKatakana(path[begin - 1])) {
            begin--;
        }
        var end = i + 1;
        while (end < path.length && isKatakana(path[end])) {
            end++;
        }
        while (begin < end && input.can_start_unknown[path[begin].start] === 0) {
            begin++;
        }
        if (end - begin > 1) {
            this._joinUnknownWord(input, path, begin, end);
            i = begin + 1;
        }
    }
};

/**
 * Join words into the word in the lattice, or into a new noun if there is no such word
 */
PathRewriter.prototype._joinUnknownWord = function (input, path, begin, end) {
    var start = path[begin].start;
    var last = path[end - 1].end;
    var info = this.decoder.findNode(start, last);
    if (info === undefined) {
        join(path, begin, end, this.noun_pos_id, input.substring(start, last));
    } else {
        path.splice(begin, end - begin, new PathWord(info, start, last, this.decoder.getPosId(info)));
    }
};

PathRewriter.prototype._split = function (input, path) {
    var words = [];
    for (var i = 0; i < path.length; i++) {
        if (!path[i].isKnown() || !this._splitWord(input, path[i], words)) {
            words.push(path[i]);
        }
    }
    return words;
};

/**
 * @returns {boolean} false if the word can not be split
 */
PathRewriter.prototype._splitWord = function (input, word, words) {
    var units = this.dictionary.getUnits(word.word_id, this.mode);
    var count = words.length;
    var start = word.start;
    for (var i = 0; i < units.length; i++) {
        var end = skipBytes(input.codes, start, units[i].bytes);
        if (i === units.length - 1) {
            end = word.end;
        } else if (end >= word.end || input.is_boundary[end] === 0) {
            // It is in the middle of a character of the original text, such as ㍿
            words.length = count;
            return false;
        }
        var word_id = units[i].word_id;
        words.push(new PathWord(word_id, start, end, this.dictionary.getPosId(word_id)));
        start = end;
    }
    return units.length > 0;
};

/**
 * @returns {number} Index after the number of bytes in UTF-8
 */
function skipBytes(codes, at, bytes) {
    while (bytes > 0) {
        var code = codes[at++];
        // Each half of a surrogate pair is 2 bytes
        bytes -= code < 0x80 ? 1 : code < 0x800 || code >= 0xD800 && code <= 0xDFFF ? 2 : 3;
    }
    return at;
}

PathRewriter.PathWord = PathWord;

module.exports = PathRewriter;

},{"./NumericParser":22,"./characters":30}],24:[function(require,module,exports){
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

var LatticeDecoder = require("../viterbi/LatticeDecoder");
var SudachiMatcher = require("./SudachiMatcher");
var SudachiDictionary = require("./SudachiDictionary");
var characters = require("./characters");
var LAST_WORD = SudachiDictionary.LAST_WORD;

/**
 * SudachiDecoder finds the minimum cost path with a dictionary of Sudachi
 * @param {SudachiDictionary} dictionary
 * @constructor
 */
function SudachiDecoder(dictionary) {
    var connections = dictionary.connections;
    LatticeDecoder.call(this, connections.costs, connections.right_size);
    this.dictionary = dictionary;
    this.matcher = new SudachiMatcher(dictionary.trie);
    this.same_words = new Int32Array(2 + 3 * 64);  // Work area. See _appendWords.

    // Packed unknown words, in the form of _append()
    var packed = [0];
    this.unknown_pos_ids = [];  // Unknown word ID -> index of part of speech
    this.unknown_costs = [];  // Unknown word ID -> cost
    var pack = function (words) {
        var at = packed.length;
        packed.push(words.length);
        words.forEach(function (word) {
            packed.push(this.unknown_pos_ids.length, connections.getConnection(word[0], word[0]), word[1]);
            this.unknown_pos_ids.push(dictionary.findPosId(word[2]));
            this.unknown_costs.push(word[1]);
        }, this);
        return at;
    }.bind(this);
    this.unknown_rules = characters.UNKNOWN_WORDS.map(function (rule) {
        return { category: rule.category, invoke: rule.invoke, group: rule.group, length: rule.length, at: pack(rule.words) };
    });
    this.fallback_at = pack([characters.FALLBACK_WORD]);
    this.unknown_words = new Int32Array(packed);
}

SudachiDecoder.prototype = Object.create(LatticeDecoder.prototype);

/**
 * Find the best path for a sentence. The path is stored in path_info and path_start.
 * @param {SudachiInput} input
 * @returns {number} Number of words
 */
SudachiDecoder.prototype.decode = function (input) {
    var length = input.length;
    if (length === 0) {
        return 0;
    }
    this._begin(length);

    var matcher = this.matcher;
    var can_start = input.can_start;

    for (var pos = 0; pos < length; pos++) {
        if (!this._isReachable(pos)) {
            continue;
        }
        this._collectPrevious(pos);

        var has_words = false;
        var count = matcher.search(input.codes, pos, length);
        for (var i = 0; i < count; i++) {
            var end = matcher.ends[i];
            if (end === length || can_start[end] === 1) {
                this._appendWords(matcher.values[i], pos, end);
                has_words = true;
            }
        }
        var has_unknown_words = input.can_start_unknown[pos] === 1 && this._appendUnknownWords(input, pos, has_words);
        if (!has_words && !has_unknown_words) {
            // Extend to where the next word can start, so that the path never breaks
            var next = pos + 1;
            while (next < length && can_start[next] === 0) {
                next++;
            }
            this._append(this.unknown_words, this.fallback_at, -1, pos, next);
        }
    }
    return this._finish(0, length);
};

/**
 * @param {number} info Value of path_info
 * @returns {number} Index of part of speech
 */
SudachiDecoder.prototype.getPosId = function (info) {
    return info >= 0 ? this.dictionary.getPosId(info) : this.unknown_pos_ids[~info];
};

/**
 * Find a word in the lattice of the last sentence
 * @param {number} pos Start of the word
 * @param {number} end End of the word
 * @returns {number|undefined} The word of the lowest cost of its own, in the same form as path_info. Connections are
 *   not considered, as in Sudachi, so that a word in the dictionary is likely to be chosen (オススメ).
 *   undefined if there is no word exactly at the position, or if the sentence was so long that its lattice was released.
 */
SudachiDecoder.prototype.findNode = function (pos, end) {
    var found;
    var lowest = Infinity;
    if (end >= this.end_head.length) {
        return found;  // The lattice was released
    }
    for (var node = this.end_head[end]; node !== 0; node = this.node_next[node]) {
        if (this.node_start[node] !== pos) {
            continue;
        }
        var info = this.node_info[node];
        var cost = info >= 0 ? this.dictionary.word_costs[info] : this.unknown_costs[~info];
        if (cost < lowest) {
            lowest = cost;
            found = info;
        }
    }
    return found;
};

/**
 * Append all words of a surface form
 * @param {number} word_id The first word
 * @param {number} pos Start of the words
 * @param {number} end End of the words
 */
SudachiDecoder.prototype._appendWords = function (word_id, pos, end) {
    var kinds = this.dictionary.word_kinds;
    var costs = this.dictionary.word_costs;
    var connections = this.dictionary.kind_connections;
    var same_words = this.same_words;
    var at = 1;  // 0 means that there is no word in _append()
    var kind;
    do {
        if (at + 3 >= same_words.length) {
            this.same_words = new Int32Array(same_words.length * 2);
            this.same_words.set(same_words);
            same_words = this.same_words;
        }
        kind = kinds[word_id];
        same_words[at + 1] = word_id;
        same_words[at + 2] = connections[kind & ~LAST_WORD];
        same_words[at + 3] = costs[word_id];
        at += 3;
        word_id++;
    } while (kind < LAST_WORD);
    same_words[1] = (at - 1) / 3;
    this._append(same_words, 1, 0, pos, end);
};

/**
 * Look up the dictionary
 * @param {string} surface_form Normalized surface form
 * @returns {Array.<Object>} All words of the surface form
 */
SudachiDecoder.prototype.findWords = function (surface_form) {
    var codes = Uint16Array.from(surface_form, function (ch) {
        return ch.charCodeAt(0);
    });
    var words = [];
    var last = this.matcher.search(codes, 0, codes.length) - 1;
    if (last < 0 || this.matcher.ends[last] !== codes.length) {
        return words;
    }
    var dictionary = this.dictionary;
    var word_id = this.matcher.values[last];
    do {
        words.push({
            word_id: word_id,
            kind: dictionary.word_kinds[word_id] & ~LAST_WORD,
            reading: dictionary.getReading(word_id)
        });
    } while (dictionary.word_kinds[word_id++] < LAST_WORD);
    return words;
};

/**
 * @returns {boolean} true if any words are appended
 */
SudachiDecoder.prototype._appendUnknownWords = function (input, pos, has_words) {
    var is_boundary = input.is_boundary;
    var category = input.categories[pos];
    var run_end = input.run_ends[pos];
    var is_appended = false;
    for (var i = 0; i < this.unknown_rules.length; i++) {
        var rule = this.unknown_rules[i];
        if ((category & rule.category) === 0 || has_words && !rule.invoke) {
            continue;
        }
        if (rule.group && (run_end === input.length || is_boundary[run_end] === 1)) {
            this._append(this.unknown_words, rule.at, -1, pos, run_end);
            is_appended = true;
        }
        // The word of the whole run is already made if characters are grouped
        var limit = rule.group ? run_end - 1 : run_end;
        var end = pos;
        for (var length = 1; length <= rule.length; length++) {
            end++;
            while (end < input.length && is_boundary[end] === 0) {
                end++;
            }
            if (end > limit) {
                break;
            }
            this._append(this.unknown_words, rule.at, -1, pos, end);
            is_appended = true;
        }
    }
    return is_appended;
};

module.exports = SudachiDecoder;

},{"../viterbi/LatticeDecoder":38,"./SudachiDictionary":25,"./SudachiMatcher":28,"./characters":30}],25:[function(require,module,exports){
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

},{}],26:[function(require,module,exports){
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

var SudachiDictionary = require("./SudachiDictionary");
var SudachiMatcher = require("./SudachiMatcher");
var ConnectionTable = require("./ConnectionTable");
var characters = require("./characters");
var DetailsWriter = SudachiDictionary.DetailsWriter;
var LAST_WORD = SudachiDictionary.LAST_WORD;
var NO_WORD = SudachiMatcher.NO_WORD;

var MAGIC = "SudachiBinaryDic";
var SUPPORTED_VERSION = 1;
var HEADER_SIZE = 4096;

// Words are referred to by their position in Entries block, divided by this
var ENTRY_UNIT = 8;
var MIN_ENTRY_SIZE = 32;

// Number of units for A is stored as this value if they are the same as B
var SAME_AS_B = 255;

var IS_LEAF = 0x80000000;

/**
 * SudachiDictionaryReader converts system.dic (binary dictionary of Sudachi, format version 1) to SudachiDictionary.
 * Blocks are read one after another, and those to be converted are released soon, to use less memory.
 *
 * @param {Object} source
 * @param {number} source.size File size
 * @param {function(number, number): Promise.<Uint8Array>} source.read Read a part of the file: function (start, size).
 *   The array may be a view of a larger buffer. The reader modifies its content, so others must not use it.
 * @constructor
 */
function SudachiDictionaryReader(source) {
    this.source = source;
    this.header = null;
    this.fields = {};  // Of SudachiDictionary
}

/**
 * @returns {Promise.<SudachiDictionary>}
 */
SudachiDictionaryReader.prototype.read = function () {
    var self = this;
    var fields = this.fields;
    var kinds;
    return this.source.read(0, Math.min(HEADER_SIZE, this.source.size)).then(function (bytes) {
        self.header = readHeader(bytes, self.source.size);
        fields.version = self.header.reference;
        return self._readBlock("POS");
    }).then(function (bytes) {
        fields.parts_of_speech = readPartsOfSpeech(viewAs(Uint16Array, bytes));
        return self._readBlock("TrieIndex");
    }).then(function (bytes) {
        fields.trie = viewAs(Uint32Array, detach(bytes));
        return self._readBlock("WordPointers");
    }).then(function (word_pointers) {
        return self._readBlock("Entries").then(function (bytes) {
            var entries = new Entries(bytes);
            var words = self._numberWords(entries, word_pointers);
            release(word_pointers);
            kinds = self._convertEntries(entries, words);
            release(bytes);
        });
    }).then(function () {
        return self._readBlock("ConnMatrix");
    }).then(function (bytes) {
        self._convertConnections(viewAs(Int16Array, bytes), kinds);
        release(bytes);
        return self._readBlock("Strings");
    }).then(function (bytes) {
        fields.strings = viewAs(Uint16Array, detach(bytes));
        return new SudachiDictionary(fields);
    });
};

SudachiDictionaryReader.prototype._readBlock = function (name) {
    var block = this.header.blocks[name];
    return this.source.read(block.start, block.size);
};

function viewAs(TypedArray, bytes) {
    return new TypedArray(bytes.buffer, bytes.byteOffset, bytes.length / TypedArray.BYTES_PER_ELEMENT);
}

function hasOwnBuffer(bytes) {
    return bytes.length === bytes.buffer.byteLength;
}

/**
 * @returns {Uint8Array} The same content which does not retain a larger buffer
 */
function detach(bytes) {
    return hasOwnBuffer(bytes) ? bytes : bytes.slice();
}

/**
 * Free memory without waiting for garbage collection if possible, since blocks are large. The array becomes empty.
 */
function release(bytes) {
    if (hasOwnBuffer(bytes) && typeof bytes.buffer.transfer === "function") {
        bytes.buffer.transfer(0);
    }
}

function ByteReader(bytes, position) {
    this.bytes = bytes;
    this.position = position;
}

ByteReader.prototype.readInteger = function () {
    var value = 0;
    var unit = 1;
    var byte;
    do {
        byte = this.bytes[this.position++];
        value += (byte & 0x7F) * unit;
        unit *= 0x80;
    } while (byte >= 0x80);
    return value;
};

ByteReader.prototype.readString = function () {
    var length = this.readInteger();
    var string = "";
    for (var i = 0; i < length; i++) {
        string += String.fromCharCode(this.bytes[this.position++]);
    }
    return string;
};

function readHeader(bytes, file_size) {
    if (String.fromCharCode.apply(null, bytes.subarray(0, MAGIC.length)) !== MAGIC) {
        throw new Error("Not a binary dictionary of Sudachi, or its format is not supported");
    }
    // 64 bit integers: version, creation time, flags
    var version = bytes[MAGIC.length];
    if (version !== SUPPORTED_VERSION) {
        throw new Error("Unsupported format version of Sudachi dictionary: " + version);
    }
    var reader = new ByteReader(bytes, MAGIC.length + 24);
    var header = { signature: reader.readString(), reference: reader.readString(), comment: reader.readString() };
    reader.readInteger();  // Number of words in the trie
    reader.readInteger();  // Number of all words
    header.blocks = {};
    for (var count = reader.readInteger(); count > 0; count--) {
        var name = reader.readString();
        header.blocks[name] = { start: reader.readInteger(), size: reader.readInteger() };
    }
    ["ConnMatrix", "POS", "WordPointers", "TrieIndex", "Strings", "Entries"].forEach(function (required) {
        var block = header.blocks[required];
        if (block === undefined || block.start + block.size > file_size) {
            throw new Error("Sudachi dictionary is broken: " + required);
        }
    });
    return header;
}

function readPartsOfSpeech(shorts) {
    var at = 1;
    var parts_of_speech = [];
    for (var count = shorts[0]; count > 0; count--) {
        var fields = [];
        for (var i = 0; i < 6; i++) {
            var length = shorts[at++];
            fields.push(String.fromCharCode.apply(null, shorts.subarray(at, at + length)));
            at += length;
        }
        parts_of_speech.push(fields);
    }
    return parts_of_speech;
}

/**
 * Entries block. Each entry consists of
 *   left_id, right_id, cost, part of speech (short),
 *   headword, reading (string pointers), normalized form, basic form (entries),
 *   length in UTF-8 (short), number of units for C, B and A, and others (byte), and units (entries)
 */
function Entries(bytes) {
    this.shorts = viewAs(Int16Array, bytes);
    this.ints = viewAs(Int32Array, bytes);
    this.bytes = bytes;
    this.is_numbered = new Uint8Array(Math.ceil(bytes.length / ENTRY_UNIT / 8));  // 1 bit for each entry
}

/**
 * Give a word_id to the entry. It is stored in place of the headword, not to make a large table.
 * @returns {boolean} false if the entry already has a word_id
 */
Entries.prototype.setWordId = function (entry, word_id) {
    if (!(entry > 0 && (entry * ENTRY_UNIT + MIN_ENTRY_SIZE) <= this.bytes.length)) {
        throw new Error("Sudachi dictionary is broken: no word at " + entry);
    }
    var bit = 1 << (entry & 7);
    if ((this.is_numbered[entry >> 3] & bit) !== 0) {
        return false;
    }
    this.is_numbered[entry >> 3] |= bit;
    this.ints[entry * 2 + 2] = word_id;
    return true;
};

Entries.prototype.getWordId = function (entry) {
    return this.ints[entry * 2 + 2];
};

/**
 * @returns {number} String pointer. It is lost after setWordId().
 */
Entries.prototype.getHeadword = function (entry) {
    return this.ints[entry * 2 + 2];
};

/**
 * @returns {boolean} false if the word is only referred to by other words
 */
Entries.prototype.isIndexed = function (entry) {
    return this.shorts[entry * 4] >= 0;
};

Entries.prototype.getNormalizedForm = function (entry) {
    return this.ints[entry * 2 + 4];
};

Entries.prototype.getBasicForm = function (entry) {
    return this.ints[entry * 2 + 5];
};

Entries.prototype.getByteLength = function (entry) {
    return this.shorts[entry * 4 + 12] & 0xFFFF;
};

/**
 * Units are ints[start] to ints[start + count - 1], which are entries
 * @param {string} mode "A" or "B"
 */
Entries.prototype.getUnitsStart = function (entry, mode) {
    var at = entry * ENTRY_UNIT + 26;
    var start = entry * 2 + 8 + this.bytes[at];
    return mode === "A" && this.bytes[at + 2] !== SAME_AS_B ? start + this.bytes[at + 1] : start;
};

Entries.prototype.getUnitsCount = function (entry, mode) {
    var at = entry * ENTRY_UNIT + 26;
    return mode === "A" && this.bytes[at + 2] !== SAME_AS_B ? this.bytes[at + 2] : this.bytes[at + 1];
};

/**
 * @returns {boolean} true if A units are what B units are split into. See SudachiDictionary#splitUnits.
 */
Entries.prototype.isSplitOfB = function (entry) {
    var ints = this.ints;
    var a = this.getUnitsStart(entry, "A");
    var a_end = a + this.getUnitsCount(entry, "A");
    var b = this.getUnitsStart(entry, "B");
    var b_end = b + this.getUnitsCount(entry, "B");
    for (; b < b_end; b++) {
        var count = this.getUnitsCount(ints[b], "A");
        if (count === 0 && ints[a++] !== ints[b]) {
            return false;
        }
        var start = this.getUnitsStart(ints[b], "A");
        for (var i = 0; i < count; i++) {
            if (ints[a++] !== ints[start + i]) {
                return false;
            }
        }
    }
    return a === a_end;
};

/**
 * Gives a serial number to each combination of two integers, which are less than 32768
 */
function Numbering() {
    this.numbers = new Map();
}

Numbering.prototype.get = function (a, b) {
    var key = a << 15 | b;
    var number = this.numbers.get(key);
    if (number === undefined) {
        number = this.numbers.size;
        this.numbers.set(key, number);
    }
    return number;
};

/**
 * Give words serial numbers, so that words of the same surface form are successive. They replace leaves of the trie.
 * Words which can not be found by surface forms follow, if they are referred to by other words.
 * Headwords are set to the fields here, since entries lose them.
 * @returns {Object} entries: word_id -> entry, last_words: word_id -> 1 if it is the last word of the surface form
 */
SudachiDictionaryReader.prototype._numberWords = function (entries, word_pointers) {
    var trie = this.fields.trie;
    var order = new Int32Array(Math.floor(entries.bytes.length / MIN_ENTRY_SIZE));
    var headwords = new Int32Array(order.length);
    var last_words = new Uint8Array(order.length);
    var count = 0;

    function add(entry) {
        var headword = entries.getHeadword(entry);
        if (entries.setWordId(entry, count)) {
            order[count] = entry;
            headwords[count] = headword;
            count++;
        }
    }

    function addUnits(entry, mode) {
        var start = entries.getUnitsStart(entry, mode);
        for (var i = entries.getUnitsCount(entry, mode) - 1; i >= 0; i--) {
            add(entries.ints[start + i]);
        }
    }

    var reader = new ByteReader(word_pointers, 0);
    for (var i = 0; i < trie.length; i++) {
        if (trie[i] >= IS_LEAF) {
            var first = count;
            reader.position = trie[i] - IS_LEAF;
            var entry = 0;
            for (var rest = reader.readInteger(); rest > 0; rest--) {
                entry += reader.readInteger();
                if (entries.isIndexed(entry)) {
                    add(entry);
                }
            }
            trie[i] = IS_LEAF + (count > first ? first : NO_WORD);
            if (count > first) {
                last_words[count - 1] = 1;
            }
        }
    }
    for (var word_id = 0; word_id < count; word_id++) {
        add(entries.getNormalizedForm(order[word_id]));
        add(entries.getBasicForm(order[word_id]));
        addUnits(order[word_id], "B");
        addUnits(order[word_id], "A");
    }
    this.fields.headwords = headwords.slice(0, count);
    return { entries: order.subarray(0, count), last_words: last_words };
};

/**
 * @returns {Array.<Array.<number>>} Kinds of words. The first two values of each are left_id and right_id.
 */
SudachiDictionaryReader.prototype._convertEntries = function (entries, words) {
    var count = words.entries.length;
    var word_kinds = new Uint16Array(count);
    var word_costs = new Int16Array(count);
    var readings = new Int32Array(count);
    var details = new DetailsWriter(count);
    var connections = new Numbering();
    var kinds = new Numbering();
    var kind_values = [];  // [left_id, right_id, index of part of speech, 1 if words have units]

    function addUnits(entry, mode) {
        var start = entries.getUnitsStart(entry, mode);
        var end = start + entries.getUnitsCount(entry, mode);
        details.startUnits(mode, end - start);
        for (var i = start; i < end; i++) {
            details.addUnit(entries.getWordId(entries.ints[i]), entries.getByteLength(entries.ints[i]));
        }
    }

    for (var word_id = 0; word_id < count; word_id++) {
        var entry = words.entries[word_id];
        var left_id = entries.shorts[entry * 4];
        var right_id = entries.shorts[entry * 4 + 1];
        var pos_id = entries.shorts[entry * 4 + 3];
        // IDs of words which are not indexed are -1
        var has_units = entries.getUnitsCount(entry, "A") + entries.getUnitsCount(entry, "B") > 0 ? 1 : 0;
        var kind = kinds.get(connections.get(left_id + 1, right_id + 1), pos_id << 1 | has_units);
        if (kind === kind_values.length) {
            if (kind === LAST_WORD) {
                throw new Error("Sudachi dictionary has too many kinds of words");
            }
            kind_values.push([left_id, right_id, pos_id, has_units]);
        }
        word_kinds[word_id] = kind | (words.last_words[word_id] === 1 ? LAST_WORD : 0);
        word_costs[word_id] = entries.shorts[entry * 4 + 2];
        readings[word_id] = entries.ints[entry * 2 + 3];

        var normalized_form = entries.getNormalizedForm(entry);
        var basic_form = entries.getBasicForm(entry);
        details.start(entries.getWordId(basic_form), entries.getWordId(normalized_form),
            basic_form !== entry && entries.getNormalizedForm(basic_form) === normalized_form);
        if (entries.getUnitsCount(entry, "B") > 0) {
            addUnits(entry, "B");
        }
        if (!entries.isSplitOfB(entry)) {
            addUnits(entry, "A");
        }
        details.finish();
    }

    var fields = this.fields;
    fields.word_kinds = word_kinds;
    fields.word_costs = word_costs;
    fields.readings = readings;
    fields.details = details.getBytes();
    fields.detail_positions = details.positions;
    fields.kind_pos_ids = Uint16Array.from(kind_values, function (values) {
        return values[2];
    });
    fields.kind_has_units = Uint8Array.from(kind_values, function (values) {
        return values[3];
    });
    return kind_values;
};

/**
 * @param {Int16Array} shorts Number of right_id, number of left_id, and the matrix
 */
SudachiDictionaryReader.prototype._convertConnections = function (shorts, kinds) {
    var right_size = shorts[0];
    var left_size = shorts[1];
    var used_lefts = new Uint8Array(left_size);
    var used_rights = new Uint8Array(right_size);
    characters.getConnectionIds().forEach(function (id) {
        used_lefts[id] = used_rights[id] = 1;
    });
    // Words which are only referred to by other words do not have connection IDs
    kinds.forEach(function (kind) {
        if (kind[0] >= 0) {
            used_lefts[kind[0]] = 1;
            used_rights[kind[1]] = 1;
        }
    });
    var table = new ConnectionTable(shorts.subarray(2, 2 + left_size * right_size), right_size, used_lefts, used_rights);
    this.fields.connections = table;
    this.fields.kind_connections = Int32Array.from(kinds, function (kind) {
        return kind[0] >= 0 ? table.getConnection(kind[0], kind[1]) : 0;
    });
};

module.exports = SudachiDictionaryReader;

},{"./ConnectionTable":21,"./SudachiDictionary":25,"./SudachiMatcher":28,"./characters":30}],27:[function(require,module,exports){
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

var characters = require("./characters");

var PROLONGED_SOUND_MARK = 0x30FC;  // ー
var UNBREAKABLE_LETTERS = characters.ALPHA | characters.GREEK | characters.CYRILLIC;

/**
 * SudachiInput holds a normalized sentence, and maps it to the original text.
 *
 * Words in the dictionary are in lower case and NFKC, so the text needs to be normalized in the same way.
 * All arrays are indexed by UTF-16 code units of the normalized sentence.
 * @constructor
 */
function SudachiInput() {
    this.category_map = characters.buildCategoryMap();
    this.normalized_characters = [];  // Cache for BMP. null: the character does not change.
    this.length = 0;
    this._allocate(256);
}

SudachiInput.prototype._allocate = function (size) {
    this.codes = new Uint16Array(size);
    // Index in the original text. Items from 0 to length are valid.
    this.origins = new Int32Array(size + 1);
    // 1 if the code unit is the beginning of a character in the original text
    this.is_boundary = new Uint8Array(size);
    this.categories = new Uint16Array(size);
    // 1 if a word can start with the character
    this.can_start = new Uint8Array(size);
    // 1 if an unknown word can start with the character
    this.can_start_unknown = new Uint8Array(size);
    // End of successive characters which have a category in common
    this.run_ends = new Int32Array(size);
};

SudachiInput.prototype._grow = function () {
    var codes = this.codes;
    var origins = this.origins;
    var is_boundary = this.is_boundary;
    this._allocate(codes.length * 2);
    this.codes.set(codes);
    this.origins.set(origins);
    this.is_boundary.set(is_boundary);
};

/**
 * Set a sentence
 * @param {string} text
 * @param {number} start Start index of the sentence in text
 * @param {number} end End index of the sentence in text
 */
SudachiInput.prototype.set = function (text, start, end) {
    this._normalize(text, start, end);
    this._classify();
};

SudachiInput.prototype._normalize = function (text, start, end) {
    var cache = this.normalized_characters;
    this.length = 0;
    for (var i = start; i < end;) {
        var origin = i;
        var code = text.charCodeAt(i++);
        var next = i < end ? text.charCodeAt(i) : 0;
        if (isVoicedSoundMark(next)) {
            var voiced = composeVoicedSound(code, next);
            if (voiced !== 0) {
                this._push(voiced, origin, 1);
                i++;
                continue;
            }
        }
        var normalized;
        if (code >= 0xD800 && code <= 0xDBFF && next >= 0xDC00 && next <= 0xDFFF) {
            normalized = normalizeCharacter(text.substring(origin, ++i));
        } else {
            normalized = cache[code];
            if (normalized === undefined) {
                normalized = normalizeCharacter(text.charAt(origin));
                normalized = cache[code] = normalized === text.charAt(origin) ? null : normalized;
            }
            if (normalized === null) {
                this._push(code, origin, 1);
                continue;
            }
        }
        for (var k = 0; k < normalized.length; k++) {
            this._push(normalized.charCodeAt(k), origin, k === 0 ? 1 : 0);
        }
    }
    this.origins[this.length] = end;
};

SudachiInput.prototype._push = function (code, origin, is_boundary) {
    var at = this.length;
    // Successive prolonged sound marks are regarded as one
    if (isProlongedSoundMark(code) && at > 0 && isProlongedSoundMark(this.codes[at - 1])) {
        this.codes[at - 1] = PROLONGED_SOUND_MARK;
        return;
    }
    if (at === this.codes.length) {
        this._grow();
    }
    this.codes[at] = code;
    this.origins[at] = origin;
    this.is_boundary[at] = is_boundary;
    this.length++;
};

/**
 * Get categories of characters, and find where words can start
 */
SudachiInput.prototype._classify = function () {
    var length = this.length;
    var codes = this.codes;
    var categories = this.categories;
    var can_start = this.can_start;
    var can_start_unknown = this.can_start_unknown;
    var preceding = 0;
    var is_joined = false;  // The preceding character is a joiner
    var i;

    this.all_categories = 0;
    for (i = 0; i < length; i++) {
        var code = codes[i];
        var category = this.category_map[code];
        var pair = 0;
        if (code >= 0xD800 && code <= 0xDBFF && i + 1 < length && codes[i + 1] >= 0xDC00 && codes[i + 1] <= 0xDFFF) {
            pair = codes[i + 1];
            category = characters.getSupplementaryCategory((code - 0xD800) * 0x400 + (pair - 0xDC00) + 0x10000);
        }

        // Do not start a word in the middle of successive letters
        can_start[i] = (category & preceding & UNBREAKABLE_LETTERS) === 0 ? this.is_boundary[i] : 0;
        can_start_unknown[i] = is_joined || (category & (characters.NO_START | characters.NO_START_NEXT)) !== 0 ?
            0 : can_start[i];
        is_joined = (category & characters.NO_START_NEXT) !== 0;
        preceding = category;
        categories[i] = category;
        this.all_categories |= category;
        if (pair !== 0) {
            i++;
            categories[i] = category;
            can_start[i] = 0;
            can_start_unknown[i] = 0;
            this.is_boundary[i] = 0;
        }
    }

    var run_ends = this.run_ends;
    for (i = 0; i < length;) {
        var end = i + 1;
        var common = categories[i] & characters.ALL;
        while (end < length && (common &= categories[end]) !== 0) {
            end++;
        }
        run_ends.fill(end, i, end);
        i = end;
    }
};

/**
 * @returns {number} Bits of categories to which all characters in the range belong
 */
SudachiInput.prototype.getCommonCategories = function (start, end) {
    var common = characters.ALL;
    for (var i = start; i < end; i++) {
        common &= this.categories[i];
    }
    return common;
};

/**
 * @returns {number} Number of characters, regarding a surrogate pair as one character
 */
SudachiInput.prototype.countCharacters = function (start, end) {
    var count = 0;
    for (var i = start; i < end; i++) {
        if (this.codes[i] < 0xDC00 || this.codes[i] > 0xDFFF) {
            count++;
        }
    }
    return count;
};

/**
 * @returns {string} Part of the normalized sentence
 */
SudachiInput.prototype.substring = function (start, end) {
    var string = "";
    for (var i = start; i < end; i += 4096) {
        string += String.fromCharCode.apply(null, this.codes.subarray(i, Math.min(i + 4096, end)));
    }
    return string;
};

function isProlongedSoundMark(code) {
    return code === PROLONGED_SOUND_MARK || code === 0x2D || code === 0x2053 || code === 0x301C || code === 0x3030;
}

function isVoicedSoundMark(code) {
    return code >= 0x3099 && code <= 0x309C || code === 0xFF9E || code === 0xFF9F;
}

/**
 * Compose kana and a voiced (or semi-voiced) sound mark which is a separate character
 * @returns {number} Composed character, or 0 if they can not be composed
 */
function composeVoicedSound(code, mark) {
    var is_half_width = code >= 0xFF73 && code <= 0xFF8E;
    if (is_half_width) {
        if (mark < 0xFF9E) {
            return 0;
        }
        code = String.fromCharCode(code).normalize("NFKC").charCodeAt(0);
    }
    // う, か to と, は to ほ
    var hiragana = code >= 0x30A1 ? code - 0x60 : code;
    if (hiragana !== 0x3046 && !(hiragana >= 0x304B && hiragana <= 0x3068) && !(hiragana >= 0x306F && hiragana <= 0x307B)) {
        return 0;
    }
    var is_semi_voiced = mark === 0x309A || mark === 0x309C || mark === 0xFF9F;
    var composed = String.fromCharCode(code, is_semi_voiced ? 0x309A : 0x3099).normalize("NFC");
    return composed.length === 1 ? composed.charCodeAt(0) : 0;
}

function normalizeCharacter(character) {
    var lower = character.toLowerCase();
    return characters.isNormalizationIgnored(lower.charCodeAt(0)) ? lower : lower.normalize("NFKC");
}

module.exports = SudachiInput;

},{"./characters":30}],28:[function(require,module,exports){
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

},{}],29:[function(require,module,exports){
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

var SudachiInput = require("./SudachiInput");
var SudachiDecoder = require("./SudachiDecoder");
var PathRewriter = require("./PathRewriter");
var readNumber = require("./readNumber");
var correctReadings = require("./correctReadings");
var PathWord = PathRewriter.PathWord;

// Longer text is analyzed in parts to save memory
var MAX_PART_LENGTH = 4096;

// The dictionary prefers formal readings of these words. Use everyday ones, which are the same as IPADIC.
// [surface form, reading in the dictionary, preferred reading]
var PREFERRED_READINGS = [
    ["私", "ワタクシ", "ワタシ"],
    ["明日", "アス", "アシタ"]
];

var INTEGER_OR_DECIMAL = /^[0-9]+(\.[0-9]+)?$/;

// Bound of the cache of words
var MAX_CACHED_WORDS = 65536;

/**
 * Tokenizer for a dictionary of Sudachi. Its tokens have the same properties as Tokenizer, and normalized_form.
 * @param {SudachiDictionary} dictionary
 * @param {string} split_mode "A" (short units), "B" (middle) or "C" (named entities)
 * @constructor
 */
function SudachiTokenizer(dictionary, split_mode) {
    this.dictionary = dictionary;
    this.input = new SudachiInput();
    this.decoder = new SudachiDecoder(dictionary);
    this.rewriter = new PathRewriter(dictionary, this.decoder, split_mode);
    this.cache = new Map();  // word_id -> strings of the word
    this.preferred_words = findPreferredWords(this.decoder);  // word_id -> word_id of the preferred reading
}

/**
 * Only a word of the same kind (part of speech and connection) is replaced, so it has no influence on other words
 */
function findPreferredWords(decoder) {
    var preferred_words = new Map();
    PREFERRED_READINGS.forEach(function (item) {
        var words = decoder.findWords(item[0]);
        words.forEach(function (from) {
            words.forEach(function (to) {
                if (from.reading === item[1] && to.reading === item[2] && from.kind === to.kind) {
                    preferred_words.set(from.word_id, to.word_id);
                }
            });
        });
    });
    return preferred_words;
}

/**
 * Tokenize text
 * @param {string} text Input text to analyze
 * @returns {Array} Tokens
 */
SudachiTokenizer.prototype.tokenize = function (text) {
    var tokens = [];
    var position = 1;
    for (var start = 0; start < text.length;) {
        var end = findPartEnd(text, start);
        position = this._tokenizeRange(text, start, end, position, tokens);
        start = end;
    }
    return tokens;
};

/**
 * Long text is divided after a newline or 。, where there is little influence on the result
 */
function findPartEnd(text, start) {
    var limit = start + MAX_PART_LENGTH;
    if (text.length <= limit) {
        return text.length;
    }
    var end = text.lastIndexOf("\n", limit - 1) + 1;
    if (end <= start) {
        end = text.lastIndexOf("。", limit - 1) + 1;
    }
    if (end <= start) {
        end = limit + text.substring(limit).search(/[\n。]/) + 1;
        end = end === limit ? text.length : end;
    }
    // Successive spaces are a word
    while (end < text.length && /\s/.test(text.charAt(end))) {
        end++;
    }
    return end;
}

SudachiTokenizer.prototype._tokenizeRange = function (text, start, end, position, tokens) {
    var input = this.input;
    var decoder = this.decoder;
    input.set(text, start, end);
    var count = decoder.decode(input);

    var path = [];
    for (var i = 0; i < count; i++) {
        var info = decoder.path_info[i];
        path.push(new PathWord(info, decoder.path_start[i], i + 1 < count ? decoder.path_start[i + 1] : input.length,
            decoder.getPosId(info)));
    }
    path = this.rewriter.rewrite(input, path);

    var first = tokens.length;
    for (var k = 0; k < path.length; k++) {
        var word = path[k];
        var surface_form = text.substring(input.origins[word.start], input.origins[word.end]);
        tokens.push(this._format(word, surface_form, position));
        position += countCharacters(surface_form);
    }
    correctReadings(tokens, first);
    return position;
};

SudachiTokenizer.prototype._getStrings = function (word_id) {
    var strings = this.cache.get(word_id);
    if (strings === undefined) {
        if (this.cache.size >= MAX_CACHED_WORDS) {
            this.cache.clear();
        }
        strings = {
            basic_form: this.dictionary.getBasicForm(word_id),
            normalized_form: this.dictionary.getNormalizedForm(word_id),
            reading: this.dictionary.getReading(word_id)
        };
        this.cache.set(word_id, strings);
    }
    return strings;
};

/**
 * Get strings of a word which is not in the dictionary
 */
SudachiTokenizer.prototype._makeStrings = function (word, surface_form) {
    var normalized_form = word.isJoined() ? word.normalized_form : this.input.substring(word.start, word.end);
    return {
        basic_form: surface_form,
        normalized_form: normalized_form,
        reading: INTEGER_OR_DECIMAL.test(normalized_form) ? readNumber(normalized_form) : undefined
    };
};

SudachiTokenizer.prototype._format = function (word, surface_form, position) {
    var is_known = word.isKnown();
    var preferred_id = is_known ? this.preferred_words.get(word.word_id) : undefined;
    var word_id = preferred_id === undefined ? word.word_id : preferred_id;
    var strings = is_known ? this._getStrings(word_id) : this._makeStrings(word, surface_form);
    var pos = this.dictionary.parts_of_speech[word.pos_id];
    return {
        word_id: is_known ? word_id : word.isJoined() ? -1 : ~word_id,
        word_type: is_known ? "KNOWN" : "UNKNOWN",
        word_position: position,
        surface_form: surface_form,
        pos: pos[0],
        pos_detail_1: pos[1],
        pos_detail_2: pos[2],
        pos_detail_3: pos[3],
        conjugated_type: pos[4],
        conjugated_form: pos[5],
        basic_form: strings.basic_form,
        reading: strings.reading,
        pronunciation: undefined,  // Not in the dictionary
        normalized_form: strings.normalized_form
    };
};

/**
 * Count characters, regarding a surrogate pair as one character
 */
function countCharacters(string) {
    var count = string.length;
    for (var i = 1; i < string.length; i++) {
        var code = string.charCodeAt(i);
        var preceding = string.charCodeAt(i - 1);
        if (code >= 0xDC00 && code <= 0xDFFF && preceding >= 0xD800 && preceding <= 0xDBFF) {
            count--;
        }
    }
    return count;
}

module.exports = SudachiTokenizer;

},{"./PathRewriter":23,"./SudachiDecoder":24,"./SudachiInput":27,"./correctReadings":31,"./readNumber":34}],30:[function(require,module,exports){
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

// Definitions of characters and unknown words, which are not in system.dic.
// Ported from char.def, unk.def and rewrite.def of Sudachi (Apache License 2.0, Works Applications Co., Ltd.)
// https://github.com/WorksApplications/sudachi.rs/tree/develop/resources

// A character may belong to two or more categories. Unknown words are made in this order.
var DEFAULT = 1;
var SPACE = 1 << 1;
var KANJI = 1 << 2;
var SYMBOL = 1 << 3;
var NUMERIC = 1 << 4;
var ALPHA = 1 << 5;
var HIRAGANA = 1 << 6;
var KATAKANA = 1 << 7;
var KANJINUMERIC = 1 << 8;
var GREEK = 1 << 9;
var CYRILLIC = 1 << 10;
var ALL = (1 << 11) - 1;
// Unknown word can not start with the character
var NO_START = 1 << 11;
// Unknown word can not start with the character, nor the next one
var NO_START_NEXT = 1 << 12;

var RANGES = [
    0x0009, 0x000B, SPACE, 0x000D, 0x000D, SPACE, 0x0020, 0x0020, SPACE,
    // ASCII and Latin
    0x0021, 0x002F, SYMBOL, 0x0030, 0x0039, NUMERIC, 0x003A, 0x0040, SYMBOL, 0x0041, 0x005A, ALPHA,
    0x005B, 0x0060, SYMBOL, 0x0061, 0x007A, ALPHA, 0x007B, 0x007E, SYMBOL, 0x00A1, 0x00BF, SYMBOL,
    0x00C0, 0x00D6, ALPHA, 0x00D7, 0x00D7, SYMBOL, 0x00D8, 0x00F6, ALPHA, 0x00F7, 0x00F7, SYMBOL,
    0x00F8, 0x0236, ALPHA, 0x1E00, 0x1EF9, ALPHA,
    // Cyrillic and Greek
    0x0400, 0x04F9, CYRILLIC, 0x0500, 0x050F, CYRILLIC, 0x0374, 0x03FB, GREEK,
    // Kana. Small letters and prolonged sound marks do not start an unknown word.
    0x3041, 0x309F, HIRAGANA, 0x309B, 0x309C, KATAKANA, 0x30A1, 0x30FA, KATAKANA, 0x30FC, 0x30FF, KATAKANA,
    0x31F0, 0x31FF, KATAKANA, 0xFF66, 0xFF9F, KATAKANA,
    0x30A1, 0x30A1, NO_START, 0x30A3, 0x30A3, NO_START, 0x30A5, 0x30A5, NO_START, 0x30A7, 0x30A7, NO_START,
    0x30A9, 0x30A9, NO_START, 0x30E3, 0x30E3, NO_START, 0x30E5, 0x30E5, NO_START, 0x30E7, 0x30E7, NO_START,
    0x30EE, 0x30EE, NO_START, 0x30FC, 0x30FE, NO_START,
    // Kanji
    0x2E80, 0x2EF3, KANJI, 0x2F00, 0x2FD5, KANJI, 0x3005, 0x3005, KANJI | NO_START, 0x3007, 0x3007, KANJI | KANJINUMERIC,
    0x3400, 0x4DB5, KANJI, 0x4E00, 0x9FFF, KANJI, 0xF900, 0xFA2D, KANJI, 0xFA30, 0xFA6A, KANJI,
    0x4E00, 0x4E00, KANJINUMERIC, 0x4E8C, 0x4E8C, KANJINUMERIC, 0x4E09, 0x4E09, KANJINUMERIC,  // 一二三
    0x56DB, 0x56DB, KANJINUMERIC, 0x4E94, 0x4E94, KANJINUMERIC, 0x516D, 0x516D, KANJINUMERIC,  // 四五六
    0x4E03, 0x4E03, KANJINUMERIC, 0x516B, 0x516B, KANJINUMERIC, 0x4E5D, 0x4E5D, KANJINUMERIC,  // 七八九
    0x5341, 0x5341, KANJINUMERIC, 0x767E, 0x767E, KANJINUMERIC, 0x5343, 0x5343, KANJINUMERIC,  // 十百千
    0x4E07, 0x4E07, KANJINUMERIC, 0x5104, 0x5104, KANJINUMERIC, 0x5146, 0x5146, KANJINUMERIC,  // 万億兆
    // Full width forms
    0xFF10, 0xFF19, NUMERIC, 0xFF21, 0xFF3A, ALPHA, 0xFF41, 0xFF5A, ALPHA, 0xFF01, 0xFF0F, SYMBOL,
    0xFF1A, 0xFF20, SYMBOL, 0xFF3B, 0xFF40, SYMBOL, 0xFF5B, 0xFF65, SYMBOL, 0xFFE0, 0xFFEF, SYMBOL,
    // Symbols
    0x2000, 0x206F, SYMBOL, 0x2070, 0x209F, NUMERIC, 0x20A0, 0x20CF, SYMBOL, 0x2100, 0x214F, SYMBOL,
    0x2150, 0x218F, NUMERIC, 0x2190, 0x23FF, SYMBOL, 0x2460, 0x24FF, SYMBOL, 0x2501, 0x26FE, SYMBOL,
    0x2700, 0x2BFF, SYMBOL, 0x3000, 0x303F, SYMBOL, 0x3200, 0x32FE, SYMBOL, 0x3300, 0x33FF, SYMBOL,
    0xFE30, 0xFE4F, SYMBOL, 0xFE50, 0xFE6B, SYMBOL,
    // Combining marks, variation selectors and joiners belong to the preceding word
    0x0300, 0x036F, ALL | NO_START, 0x1AB0, 0x1AFF, ALL | NO_START, 0x1DC0, 0x1DFF, ALL | NO_START,
    0x20D0, 0x20FF, ALL | NO_START, 0xFE00, 0xFE0F, ALL | NO_START, 0xFE20, 0xFE2F, ALL | NO_START,
    0x200C, 0x200D, ALL | NO_START_NEXT
];

/**
 * @returns {Uint16Array} UTF-16 code unit -> bits of categories
 */
function buildCategoryMap() {
    var map = new Uint16Array(0x10000);
    for (var i = 0; i < RANGES.length; i += 3) {
        for (var code = RANGES[i]; code <= RANGES[i + 1]; code++) {
            map[code] |= RANGES[i + 2];
        }
    }
    for (var c = 0; c < map.length; c++) {
        if (map[c] === 0) {
            map[c] = DEFAULT;
        }
    }
    return map;
}

/**
 * @param {number} code_point Code point out of BMP
 * @returns {number} Bits of categories
 */
function getSupplementaryCategory(code_point) {
    // Emoji modifiers (skin tone)
    return code_point >= 0x1F3FB && code_point <= 0x1F3FE ? ALL | NO_START : DEFAULT;
}

/**
 * Compatibility characters which are different words from normalized ones, such as Ⅲ, radicals and 﨑
 * @returns {boolean} true if the character should not be normalized
 */
function isNormalizationIgnored(code) {
    return code >= 0x2160 && code <= 0x217F || code >= 0x2E80 && code <= 0x2FD5 ||
        code === 0x309B || code === 0x309C || code >= 0xF900 && code <= 0xFAD9;
}

var NOUN = "名詞,普通名詞,一般,*,*,*";
var NOUN_VERBAL = "名詞,普通名詞,サ変可能,*,*,*";
var PROPER = "名詞,固有名詞,一般,*,*,*";
var PERSON = "名詞,固有名詞,人名,一般,*,*";
var PLACE = "名詞,固有名詞,地名,一般,*,*";
var INTERJECTION = "感動詞,一般,*,*,*,*";
var NUMERAL = "名詞,数詞,*,*,*,*";
var SYMBOL_POS = "補助記号,一般,*,*,*,*";

/**
 * Behavior for unknown words of each category.
 * invoke: make unknown words even if there are known words
 * group: make a word of all successive characters in the same category
 * length: make words from 1 to this number of characters
 * words: [left_id and right_id, cost, part of speech]
 */
var UNKNOWN_WORDS = [
    { category: DEFAULT, invoke: false, group: true, length: 0, words: [[5968, 3857, SYMBOL_POS]] },
    { category: SPACE, invoke: false, group: true, length: 0, words: [[5966, 6056, "空白,*,*,*,*,*"]] },
    { category: KANJI, invoke: false, group: false, length: 2, words: [
        [5139, 14657, NOUN], [5129, 17308, NOUN_VERBAL], [4785, 18181, PROPER], [4787, 18086, PERSON], [4791, 19198, PLACE]] },
    { category: SYMBOL, invoke: true, group: true, length: 0, words: [[5129, 17094, NOUN_VERBAL]] },
    { category: NUMERIC, invoke: true, group: true, length: 0, words: [[4794, 12450, NUMERAL]] },
    { category: ALPHA, invoke: true, group: true, length: 0, words: [
        [5139, 11633, NOUN], [4785, 13620, PROPER], [4787, 14228, PERSON], [4791, 15793, PLACE], [5687, 15246, INTERJECTION]] },
    { category: HIRAGANA, invoke: false, group: true, length: 2, words: [
        [5139, 16012, NOUN], [5129, 20012, NOUN_VERBAL], [4785, 18282, PROPER], [4787, 18269, PERSON],
        [4791, 20474, PLACE], [5687, 17786, INTERJECTION]] },
    { category: KATAKANA, invoke: true, group: true, length: 2, words: [
        [5139, 10980, NOUN], [5129, 14802, NOUN_VERBAL], [4785, 13451, PROPER], [4787, 13759, PERSON],
        [4791, 14554, PLACE], [5687, 15272, INTERJECTION]] },
    { category: KANJINUMERIC, invoke: false, group: true, length: 0, words: [[4794, 14170, NUMERAL]] },
    { category: GREEK, invoke: true, group: true, length: 0, words: [
        [5139, 11051, NOUN], [4785, 13353, PROPER], [4787, 13671, PERSON], [4791, 14862, PLACE]] },
    { category: CYRILLIC, invoke: true, group: true, length: 0, words: [
        [5139, 11140, NOUN], [4785, 13174, PROPER], [4787, 13495, PERSON], [4791, 14700, PLACE]] }
];

// Used where no word can be made by the rules above
var FALLBACK_WORD = [5968, 3857, SYMBOL_POS];

/**
 * @returns {Array.<number>} Connection IDs of unknown words
 */
function getConnectionIds() {
    return UNKNOWN_WORDS.reduce(function (words, rule) {
        return words.concat(rule.words);
    }, [FALLBACK_WORD]).map(function (word) {
        return word[0];
    });
}

module.exports = {
    NUMERIC: NUMERIC,
    ALPHA: ALPHA,
    KATAKANA: KATAKANA,
    KANJINUMERIC: KANJINUMERIC,
    GREEK: GREEK,
    CYRILLIC: CYRILLIC,
    ALL: ALL,
    NO_START: NO_START,
    NO_START_NEXT: NO_START_NEXT,
    UNKNOWN_WORDS: UNKNOWN_WORDS,
    FALLBACK_WORD: FALLBACK_WORD,
    NOUN: NOUN,
    NUMERAL: NUMERAL,
    buildCategoryMap: buildCategoryMap,
    getSupplementaryCategory: getSupplementaryCategory,
    isNormalizationIgnored: isNormalizationIgnored,
    getConnectionIds: getConnectionIds
};

},{}],31:[function(require,module,exports){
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


var readNumber = require("./readNumber");
var readDay = require("./readDay");
var readCounter = require("./readCounter");

// The dictionary chooses a reading by costs, which do not know most of the words around it. This corrects readings which
// depend on them. Only `reading` is changed. The others, such as word_id, are those of the word which was chosen by costs.

var INTEGER_OR_DECIMAL = /^[0-9]+(\.[0-9]+)?$/;
// Normalized forms of numbers in words of the dictionary, such as 一 of 一回
var KANJI_NUMBERS = new Map([["一", "1"], ["二", "2"], ["三", "3"], ["四", "4"], ["五", "5"], ["六", "6"], ["七", "7"], ["八", "8"],
    ["九", "9"], ["十", "10"], ["百", "100"], ["千", "1000"]]);

// Numbers which are one word with the counter, and have a wrong reading or that of a name. [surface form, wrong, correct]
var NUMBER_WORDS = new Map([
    ["一回", ["イチカイ", "イッカイ"]], ["一区", ["イチク", "イック"]], ["一章", ["カズアキ", "イッショウ"]], ["一世", ["カズヨ", "イッセイ"]],
    ["三本", ["ミモト", "サンボン"]], ["三軒", ["ミノキ", "サンゲン"]], ["数本", ["カズモト", "スウホン"]], ["数人", ["カズヒト", "スウニン"]]
]);

// Readings of a digit which are only for a few counters. correctCounter() gives them where they are right.
var ONLY_FOR_DAYS = new Set(["フツ", "ミッ", "ヨッ", "イツ", "ムイ", "ナノ", "ヨウ", "ココノ"]);
var ONLY_FOR_MONTHS_AND_HOURS = new Set(["シ", "シチ"]);

// 今 before them is not イマ but コン
var PERIODS = new Set(["回", "度", "年度", "期", "季", "春", "夏", "秋", "冬", "次", "作", "節", "後", "学期", "世紀", "場所", "国会", "大会",
    "公演", "シーズン", "クール"]);

// 中 after them is ジュウ. It is チュウ after most of the others, such as 今週 and 会議
var WHOLE = new Set(["今日", "本日", "明日", "世界", "日本", "学校", "部屋", "身体", "町", "村"]);

var AFTER_NANI = new Set(["を", "が", "も", "は", "に", "か", "から", "まで", "より", "やら"]);
var SENTENCE_END = /^[。？！?!]/;

function isParticle(token, surface_forms) {
    return token !== undefined && token.pos === "助詞" && surface_forms.indexOf(token.surface_form) >= 0;
}

/**
 * @returns {string|undefined} Digits such as "10" for 10 and 十, or undefined if it is not such a number
 */
function getDigits(token) {
    if (token === undefined || token.pos_detail_1 !== "数詞") {
        return undefined;
    }
    var normalized_form = token.normalized_form;
    if (INTEGER_OR_DECIMAL.test(normalized_form)) {
        return normalized_form;
    }
    return token.surface_form === normalized_form ? KANJI_NUMBERS.get(normalized_form) : undefined;  // Not ぷた of まっぷたつ
}

function isDigits(token) {
    return getDigits(token) !== undefined;
}

function isPersonName(token) {
    return token !== undefined && token.pos_detail_1 === "固有名詞" && token.pos_detail_2 === "人名";
}

/**
 * Is it a word which makes a compound word with the noun after it? Neither a number, a counter nor an adverbial noun (今日) does.
 */
function isModifier(token) {
    return token !== undefined && (token.pos === "名詞" || token.pos === "接尾辞") && token.pos_detail_1 !== "数詞" &&
        !/^(助数詞|助数詞可能|副詞可能)$/.test(token.pos_detail_2);
}

/**
 * Is it a word such as 忙しい which modifies the noun after it?
 */
function isAttributive(token) {
    return token !== undefined && /^(形容詞|動詞|助動詞)$/.test(token.pos) && /^(連体形|終止形)/.test(token.conjugated_form);
}

/**
 * Does 中 make a word with it, such as 中小? ご対応 and 対応 after お忙しい中 do not.
 */
function isCompound(next) {
    return next !== undefined && (next.pos === "名詞" && next.pos_detail_2 !== "サ変可能" ||
        next.pos === "接頭辞" && next.normalized_form !== "御");
}

// Surface form -> function (token, previous, next, after_next, before_previous) which gets the reading by words before and
// after it, or undefined to leave it as it is
var RULES = new Map([
    ["何", function (token, previous, next, after_next) {
        var is_nani = next === undefined || next.pos === "動詞" || SENTENCE_END.test(next.surface_form) ||
            next.pos === "助詞" && AFTER_NANI.has(next.surface_form) ||
            next.surface_form === "一" && after_next !== undefined && after_next.surface_form === "つ";
        return is_nani ? "ナニ" : undefined;
    }],
    ["何時", function (token, previous, next, after_next) {
        if (isParticle(next, ["も", "し", "しか", "でも"]) || isParticle(next, ["まで", "で"]) && isParticle(after_next, ["も"]) ||
            isParticle(next, ["の"]) && after_next !== undefined && after_next.surface_form === "間") {
            return "イツ";
        }
        return isParticle(next, ["か"]) ? undefined : "ナンジ";  // Both イツカ and ナンジカ are possible
    }],
    ["今", function (token, previous, next) {
        return next !== undefined && PERIODS.has(next.surface_form) ? "コン" : "イマ";
    }],
    ["今日", function (token, previous, next) {
        var is_either = next === undefined || next.pos === "助詞" || next.pos === "補助記号" || next.surface_form === "的";
        return is_either ? undefined : "キョウ";
    }],
    ["中", function (token, previous, next, after_next, before_previous) {
        var is_whole = previous !== undefined && (WHOLE.has(previous.surface_form) ||
            /^[日年晩]$/.test(previous.surface_form) && getDigits(before_previous) === "1");
        return is_whole ? "ジュウ" : isAttributive(previous) && !isCompound(next) ? "ナカ" : undefined;
    }],
    ["後", function (token, previous, next) {
        if (previous === undefined || previous.pos !== "連体詞") {
            return undefined;
        }
        if (previous.surface_form === "この" || previous.surface_form === "あの") {
            return "アト";
        }
        return previous.surface_form === "その" && !isParticle(next, ["で", "に", "から"]) ? "ゴ" : undefined;
    }],
    ["他", function (token, previous, next) {
        var is_sonota = previous !== undefined && previous.surface_form === "その";
        var is_hoka = next !== undefined && (next.pos === "助詞" && next.surface_form !== "を" || /^[、,]$/.test(next.surface_form));
        return is_hoka && !is_sonota ? "ホカ" : undefined;
    }],
    ["会社", function (token, previous) {
        return isModifier(previous) ? "ガイシャ" : undefined;
    }],
    ["川", function (token, previous) {
        return isModifier(previous) ? "ガワ" : undefined;
    }],
    ["通り", function (token, previous) {
        var is_adverbial = previous !== undefined && previous.pos_detail_2 === "副詞可能";  // いつも通り
        return isModifier(previous) || is_adverbial || isParticle(previous, ["まで"]) ? "ドオリ" : undefined;
    }],
    ["人", function (token, previous) {
        return previous !== undefined && previous.pos_detail_2 === "地名" ? "ジン" : undefined;
    }],
    ["組", function (token, previous) {
        return isPersonName(previous) ? "グミ" : undefined;
    }],
    ["付", readDated],
    ["付け", readDated]
]);

// Most words are neither of the above nor a number. Their first character tells it without looking up the whole word.
var RULE_CHARACTERS = new Set(Array.from(RULES.keys()).concat(Array.from(NUMBER_WORDS.keys())).map(getFirstCharacter));
var NUMBER_CHARACTERS = new Set(["何", "数", "十", "百", "千", "万", "億", "兆"].map(getFirstCharacter));

function getFirstCharacter(word) {
    return word.charCodeAt(0);
}

/**
 * 付 and 付け of 5日付け, but not of the verb 付ける
 */
function readDated(token, previous) {
    var is_date = previous !== undefined && (/^助数詞/.test(previous.pos_detail_2) && /^[年月日]$/.test(previous.surface_form) ||
        /^[本昨即同前翌当]日$/.test(previous.surface_form));
    return is_date && token.pos !== "動詞" ? "ヅケ" : undefined;
}

function correctNumberWord(token, previous, next) {
    var readings = NUMBER_WORDS.get(token.surface_form);
    var is_name = isPersonName(previous) || next !== undefined && /^(さん|様|氏|君|ちゃん)$/.test(next.surface_form);
    if (readings !== undefined && readings[0] === token.reading && !is_name) {
        token.reading = readings[1];
    }
}

/**
 * 2羽 is not フツ / ワ, and 7台 is ナナ / ダイ. But シチ is right in other words, such as 七変化.
 */
function correctDigit(token, digits, next) {
    var is_before_counter = next !== undefined && /^助数詞/.test(next.pos_detail_2);
    if (digits.length === 1 && (ONLY_FOR_DAYS.has(token.reading) ||
        is_before_counter && ONLY_FOR_MONTHS_AND_HOURS.has(token.reading))) {
        token.reading = readNumber(digits);
    }
}

/**
 * Readings of a number and the counter after it depend on each other, but they are chosen separately by costs,
 * such as ジュウ / フン for 10分 and ニ / ニチ for 2日
 */
function correctCounter(number, token, before_number, next, after_next) {
    var digits = getDigits(number);
    var counter = token.normalized_form;
    var readings;
    if (token.pos !== "名詞" && token.pos !== "接尾辞" || token.surface_form === "ら") {  // ら is 等 in normalized form
        return;
    }
    if (counter === "日" || counter === "日間") {
        readings = digits && readDayOrOrdinal(digits, token, before_number);
    } else if (counter === "分" && digits !== undefined && isParticle(next, ["の"]) && isDigits(after_next)) {
        readings = [number.reading, "ブン"];  // 3分の1
    } else if (counter === "分" && /^[二三四]$/.test(number.surface_form) && next !== undefined && next.normalized_form === "為る") {
        readings = undefined;  // 二分する
    } else if (counter === "対" && isDigits(next)) {
        readings = [number.reading.replace(/ジュウ$/, "ジュッ"), "タイ"];  // 10対1
    } else if (counter === "対" && next !== undefined && next.pos !== "助詞") {
        readings = undefined;  // 1対多
    } else {
        readings = readCounter(digits || number.surface_form, counter);
    }
    if (readings !== undefined) {
        number.reading = readings[0];
        token.reading = readings[1];
    }
}

function readDayOrOrdinal(digits, token, before_number) {
    var suffix = token.normalized_form === "日" ? "" : "カン";
    if (token.reading !== "ニチ" + suffix && token.reading !== "カ" + suffix) {
        return undefined;
    }
    var is_ordinal = before_number !== undefined && before_number.surface_form === "第";  // 第2日 is ダイニニチ
    var readings = is_ordinal ? [readNumber(digits), "ニチ"] : readDay(digits);
    return [readings[0], readings[1] + suffix];
}

/**
 * Correct readings which depend on the words before and after them
 * @param {Array} tokens Tokens of SudachiTokenizer
 * @param {number} first Index of the first token to correct. The preceding ones are neither changed nor considered
 */
function correctReadings(tokens, first) {
    var is_after_digits = false;
    var is_after_number = false;
    for (var i = first; i < tokens.length; i++) {
        var token = tokens[i];
        var previous = i > first ? tokens[i - 1] : undefined;
        var before_previous = i > first + 1 ? tokens[i - 2] : undefined;
        var digits = getDigits(token);
        var first_character = token.surface_form.charCodeAt(0);
        if (is_after_number) {
            correctCounter(previous, token, before_previous, tokens[i + 1], tokens[i + 2]);
        }
        if (digits !== undefined) {
            correctDigit(token, digits, tokens[i + 1]);
        } else if (RULE_CHARACTERS.has(first_character)) {
            correctNumberWord(token, previous, tokens[i + 1]);
            var rule = is_after_digits ? undefined : RULES.get(token.surface_form);
            var reading = rule && rule(token, previous, tokens[i + 1], tokens[i + 2], before_previous);
            token.reading = reading || token.reading;
        }
        is_after_digits = digits !== undefined;
        is_after_number = is_after_digits || NUMBER_CHARACTERS.has(first_character);
    }
}

module.exports = correctReadings;

},{"./readCounter":32,"./readDay":33,"./readNumber":34}],32:[function(require,module,exports){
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

var readNumber = require("./readNumber");

// Counters by how the end of a number changes before them. Keys are normalized forms, so 箇月 is also for ヶ月 and か月.
var K_COUNTERS = {  // イッ, ロッ, ハッ, ジュッ, ヒャッ
    "回": "カイ", "階": "カイ", "課": "カ", "巻": "カン", "機": "キ", "期": "キ", "基": "キ", "脚": "キャク", "球": "キュウ", "級": "キュウ",
    "曲": "キョク", "局": "キョク", "句": "ク", "区": "ク", "軒": "ケン", "件": "ケン", "県": "ケン", "個": "コ", "校": "コウ",
    "箇月": "カゲツ", "箇所": "カショ", "箇国": "カコク"
};
var S_T_COUNTERS = {  // イッ, ハッ, ジュッ
    "歳": "サイ", "作": "サク", "冊": "サツ", "社": "シャ", "車線": "シャセン", "周": "シュウ", "集": "シュウ", "周年": "シュウネン", "週": "シュウ", "週間": "シュウカン", "種": "シュ",
    "種類": "シュルイ", "章": "ショウ", "勝": "ショウ", "審": "シン", "世": "セイ", "世紀": "セイキ", "席": "セキ", "隻": "セキ",
    "節": "セツ", "戦": "セン", "銭": "セン", "足": "ソク", "体": "タイ", "着": "チャク", "丁": "チョウ", "丁目": "チョウメ",
    "対": "ツイ", "通": "ツウ", "店": "テン", "点": "テン", "店舗": "テンポ", "等": "トウ", "頭": "トウ"
};
// イッ, ロッ, ハッ, ジュッ, ヒャッ. The counter also changes after them (パ), and after ン (the second reading here).
var H_COUNTERS = {
    "本": ["ホン", "ボン"], "匹": ["ヒキ", "ビキ"], "杯": ["ハイ", "バイ"], "票": ["ヒョウ", "ビョウ"],
    "分": ["フン", "プン"], "分間": ["フンカン", "プンカン"], "泊": ["ハク", "パク"], "敗": ["ハイ", "パイ"], "発": ["ハツ", "パツ"], "歩": ["ホ", "ポ"], "編": ["ヘン", "ペン"],
    "品": ["ヒン", "ピン"], "版": ["ハン", "パン"]
};
// No change, but the dictionary often chooses another reading, such as ハナシ and コウ
var PLAIN_COUNTERS = { "話": "ワ", "羽": "ワ", "口": "クチ" };
// Changes only after サン and 何
var VOICED_AFTER_THREE = { "階": "ガイ", "軒": "ゲン" };

// Counters which only a few numbers change before. The other numbers are left to the dictionary.
var LAST_DIGITS = {
    "年": ["ネン", { "4": "ヨ" }], "年間": ["ネンカン", { "4": "ヨ" }], "年度": ["ネンド", { "4": "ヨ" }], "人": ["ニン", { "4": "ヨ" }],
    "時": ["ジ", { "4": "ヨ", "7": "シチ", "9": "ク" }], "時間": ["ジカン", { "4": "ヨ", "7": "シチ", "9": "ク" }]
};
var WHOLE_NUMBERS = {
    "月": ["ガツ", { "4": "シ", "7": "シチ", "9": "ク" }],
    "つ": ["ツ", { "1": "ヒト", "2": "フタ", "3": "ミッ", "4": "ヨッ", "5": "イツ", "6": "ムッ", "7": "ナナ", "8": "ヤッ", "9": "ココノ" }]
};
[["皿", "サラ"], ["箱", "ハコ"], ["袋", "フクロ"], ["粒", "ツブ"], ["束", "タバ"], ["切れ", "キレ"], ["晩", "バン"], ["口", "クチ"],
    ["部屋", "ヘヤ"], ["株", "カブ"], ["桁", "ケタ"], ["通り", "トオリ"]].forEach(function (counter) {
    WHOLE_NUMBERS[counter[0]] = [counter[1], { "1": "ヒト", "2": "フタ" }];
});

// Numbers which are not digits, such as 何, 数十 and 万 (which follows 数 as a separate word)
var INDEFINITE_NUMBER = /^([何数]?)([十百千万億兆]?)$/;
var PREFIXES = { "": "", "何": "ナン", "数": "スウ" };
var UNITS = { "": "", "十": "ジュウ", "百": "ヒャク", "千": "セン", "万": "マン", "億": "オク", "兆": "チョウ" };

var SEMI_VOICED = { "ハ": "パ", "ヒ": "ピ", "フ": "プ", "ヘ": "ペ", "ホ": "ポ" };

function has(table, key) {
    return Object.prototype.hasOwnProperty.call(table, key);
}

/**
 * @returns {string|undefined} Reading of a number without a counter, or undefined if it is not a number
 */
function readNumberAlone(number) {
    if (/^[0-9]+(\.[0-9]+)?$/.test(number)) {
        return readNumber(number);
    }
    var parts = INDEFINITE_NUMBER.exec(number);
    if (parts === null || number === "") {
        return undefined;
    }
    var reading = PREFIXES[parts[1]] + UNITS[parts[2]];
    return reading.replace("ナンヒャク", "ナンビャク").replace("ナンセン", "ナンゼン");
}

/**
 * The end of a number becomes ッ, such as イチ -> イッ
 */
function shorten(number_reading, is_before_k_or_h) {
    var shortened = number_reading.replace(/イチ$/, "イッ").replace(/ハチ$/, "ハッ").replace(/ジュウ$/, "ジュッ");
    return is_before_k_or_h ? shortened.replace(/ロク$/, "ロッ").replace(/([ヒビピ]ャ)ク$/, "$1ッ") : shortened;
}

function readBeforeH(number_reading, counter) {
    var readings = H_COUNTERS[counter];
    var shortened = shorten(number_reading, true);
    if (shortened !== number_reading) {
        return [shortened, SEMI_VOICED[readings[0].charAt(0)] + readings[0].slice(1)];
    }
    var is_after_n = /ン$/.test(number_reading) && !/ヨン$/.test(number_reading) || /^分/.test(counter) && /ヨン$/.test(number_reading);
    return [number_reading, readings[is_after_n ? 1 : 0]];
}

function readFewNumbers(number, counter) {
    var item;
    if (has(LAST_DIGITS, counter) && /^[0-9]+$/.test(number)) {
        item = LAST_DIGITS[counter];
        var last_digit = number.slice(-1);
        return has(item[1], last_digit) ? [readNumber(number).replace(/(ヨン|ナナ|キュウ)$/, item[1][last_digit]), item[0]] : undefined;
    }
    if (has(WHOLE_NUMBERS, counter) && has(WHOLE_NUMBERS[counter][1], number)) {
        item = WHOLE_NUMBERS[counter];
        return [item[1][number], item[0]];
    }
    return undefined;
}

/**
 * Get readings of a number and the counter after it, which depend on each other, such as ジュッ / プン for 10分.
 * See readDay for 日.
 * @param {string} number Digits which may have a decimal point, or a word such as 何, 数 and 数十
 * @param {string} counter Normalized form of the counter
 * @returns {Array.<string>|undefined} Readings of the number and the counter, or undefined if this has no knowledge of them
 */
function readCounter(number, counter) {
    var readings = readFewNumbers(number, counter);
    var number_reading = readNumberAlone(number);
    if (readings !== undefined || number_reading === undefined) {
        return readings;
    }
    if (has(H_COUNTERS, counter)) {
        return readBeforeH(number_reading, counter);
    }
    if (has(VOICED_AFTER_THREE, counter) && /(サン|^ナン)$/.test(number_reading)) {
        return [number_reading, VOICED_AFTER_THREE[counter]];
    }
    if (has(K_COUNTERS, counter)) {
        return [shorten(number_reading, true), K_COUNTERS[counter]];
    }
    if (has(S_T_COUNTERS, counter)) {
        return [shorten(number_reading, false), S_T_COUNTERS[counter]];
    }
    return has(PLAIN_COUNTERS, counter) ? [number_reading, PLAIN_COUNTERS[counter]] : undefined;
}

module.exports = readCounter;

},{"./readNumber":34}],33:[function(require,module,exports){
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

var readNumber = require("./readNumber");

// Readings of numbers before カ
var DAYS = {
    "2": "フツ", "3": "ミッ", "4": "ヨッ", "5": "イツ", "6": "ムイ", "7": "ナノ", "8": "ヨウ", "9": "ココノ", "10": "トオ", "20": "ハツ"
};

/**
 * Get reading of a number which is followed by 日, for a day of the month or a number of days
 * @param {string} number Digits which may have a decimal point, such as "14"
 * @returns {Array.<string>} Readings of the number and 日, such as ["ジュウヨッ", "カ"]. 1日 is not ツイタチ but イチニチ.
 */
function readDay(number) {
    var day = number.replace(/^0(?=[0-9]$)/, "");  // 05日
    if (DAYS[day] !== undefined) {
        return [DAYS[day], "カ"];
    }
    var reading = readNumber(day);
    if (/^[0-9]*4$/.test(day)) {
        return [reading.replace(/ヨン$/, "ヨッ"), "カ"];
    }
    if (/^[12][79]$/.test(day)) {
        reading = reading.replace(/ナナ$/, "シチ").replace(/キュウ$/, "ク");
    }
    return [reading, "ニチ"];
}

module.exports = readDay;

},{"./readNumber":34}],34:[function(require,module,exports){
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

var DIGITS = ["ゼロ", "イチ", "ニ", "サン", "ヨン", "ゴ", "ロク", "ナナ", "ハチ", "キュウ"];
var TENS = ["", "ジュウ", "ヒャク", "セン"];
var LARGE_UNITS = ["", "マン", "オク", "チョウ"];

// Readings which are not just concatenation of a digit and a unit
var IRREGULARS = {
    "イチジュウ": "ジュウ", "イチヒャク": "ヒャク", "イチセン": "セン",
    "サンヒャク": "サンビャク", "ロクヒャク": "ロッピャク", "ハチヒャク": "ハッピャク",
    "サンセン": "サンゼン", "ハチセン": "ハッセン"
};

function readDigits(digits) {
    return digits.split("").map(function (digit) {
        return DIGITS[digit];
    }).join("");
}

/**
 * @param {string} digits 1 to 4 digits
 */
function readBelowTenThousand(digits) {
    var reading = "";
    for (var i = 0; i < digits.length; i++) {
        var digit = Number(digits.charAt(i));
        if (digit !== 0) {
            var part = DIGITS[digit] + TENS[digits.length - 1 - i];
            reading += IRREGULARS[part] || part;
        }
    }
    return reading;
}

function readInteger(digits) {
    if (digits.charAt(0) === "0" || digits.length > 4 * LARGE_UNITS.length) {
        return readDigits(digits);  // Not a quantity, but a code such as 007
    }
    var reading = "";
    for (var end = digits.length, unit = 0; end > 0; end -= 4, unit++) {
        var part = readBelowTenThousand(digits.slice(Math.max(end - 4, 0), end));
        if (part === "") {
            continue;
        }
        if (unit > 0) {
            part = part.replace(/^セン$/, "イッセン");
        }
        if (LARGE_UNITS[unit] === "チョウ") {
            part = part.replace(/イチ$/, "イッ").replace(/ハチ$/, "ハッ").replace(/ジュウ$/, "ジュッ");
        }
        reading = part + LARGE_UNITS[unit] + reading;
    }
    return reading;
}

/**
 * Get reading of a number. Sound changes by the following counter, such as 10分 (ジュップン), are not considered.
 * See readCounter, and readDay for 日.
 * @param {string} number Digits which may have a decimal point, such as "1234.5"
 * @returns {string} Reading in katakana
 */
function readNumber(number) {
    var parts = number.split(".");
    if (parts.length === 1) {
        return readInteger(number);
    }
    return (parts[0] === "0" ? "レイ" : readInteger(parts[0])) + "テン" + readDigits(parts[1]);
}

module.exports = readNumber;

},{}],35:[function(require,module,exports){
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

// Use native TextEncoder/TextDecoder for performance
var encoder = new TextEncoder();
var decoder = new TextDecoder("utf-8");

/**
 * Convert String (UTF-16) to UTF-8 ArrayBuffer
 *
 * @param {String} str UTF-16 string to convert
 * @return {Uint8Array} Byte sequence encoded by UTF-8
 */
var stringToUtf8Bytes = function (str) {
    return encoder.encode(str);
};

/**
 * Utilities to manipulate byte sequence
 * @param {(number|Uint8Array)} arg Initial size of this buffer (number), or buffer to set (Uint8Array)
 * @constructor
 */
function ByteBuffer(arg) {
    var initial_size;
    if (arg == null) {
        initial_size = 1024 * 1024;
    } else if (typeof arg === "number") {
        initial_size = arg;
    } else if (arg instanceof Uint8Array) {
        this.buffer = arg;
        this.position = 0;
        this._dataView = new DataView(arg.buffer, arg.byteOffset, arg.byteLength);
        return;
    } else {
        // typeof arg -> String
        throw typeof arg + " is invalid parameter type for ByteBuffer constructor";
    }
    // arg is null or number
    this.buffer = new Uint8Array(initial_size);
    this.position = 0;
    this._dataView = new DataView(this.buffer.buffer);
}

ByteBuffer.prototype.size = function () {
    return this.buffer.length;
};

ByteBuffer.prototype.reallocate = function () {
    var new_array = new Uint8Array(this.buffer.length * 2);
    new_array.set(this.buffer);
    this.buffer = new_array;
    this._dataView = new DataView(new_array.buffer);
};

ByteBuffer.prototype.shrink = function () {
    // Not subarray(), which leaves unused area behind and it gets into dictionary files
    this.buffer = this.buffer.slice(0, this.position);
    this._dataView = new DataView(this.buffer.buffer);
    return this.buffer;
};

ByteBuffer.prototype.put = function (b) {
    if (this.buffer.length < this.position + 1) {
        this.reallocate();
    }
    this.buffer[this.position++] = b;
};

ByteBuffer.prototype.get = function (index) {
    if (index == null) {
        index = this.position;
        this.position += 1;
    }
    if (this.buffer.length < index + 1) {
        return 0;
    }
    return this.buffer[index];
};

// Write short to buffer by little endian
ByteBuffer.prototype.putShort = function (num) {
    if (0xFFFF < num) {
        throw num + " is over short value";
    }
    var lower = (0x00FF & num);
    var upper = (0xFF00 & num) >> 8;
    this.put(lower);
    this.put(upper);
};

// Read short from buffer by little endian (hot path - no bounds check when index provided)
ByteBuffer.prototype.getShort = function (index) {
    if (index == null) {
        index = this.position;
        this.position += 2;
        if (this.buffer.length < index + 2) {
            return 0;
        }
    }
    return this._dataView.getInt16(index, true);
};

// Write integer to buffer by little endian
ByteBuffer.prototype.putInt = function (num) {
    if (0xFFFFFFFF < num) {
        throw num + " is over integer value";
    }
    var b0 = (0x000000FF & num);
    var b1 = (0x0000FF00 & num) >> 8;
    var b2 = (0x00FF0000 & num) >> 16;
    var b3 = (0xFF000000 & num) >> 24;
    this.put(b0);
    this.put(b1);
    this.put(b2);
    this.put(b3);
};

// Read integer from buffer by little endian
ByteBuffer.prototype.getInt = function (index) {
    if (index == null) {
        index = this.position;
        this.position += 4;
    }
    if (this.buffer.length < index + 4) {
        return 0;
    }
    return this._dataView.getUint32(index, true);
};

ByteBuffer.prototype.readInt = function () {
    var pos = this.position;
    this.position += 4;
    if (this.buffer.length < pos + 4) {
        return 0;
    }
    return this._dataView.getUint32(pos, true);
};

ByteBuffer.prototype.putString = function (str) {
    var bytes = stringToUtf8Bytes(str);
    for (var i = 0; i < bytes.length; i++) {
        this.put(bytes[i]);
    }
    // put null character as terminal character
    this.put(0);
};

ByteBuffer.prototype.getString = function (index) {
    if (index == null) {
        index = this.position;
    }
    // Find null terminator
    var start = index;
    var buffer = this.buffer;
    var len = buffer.length;
    while (index < len && buffer[index] !== 0) {
        index++;
    }
    this.position = index + 1;
    // Use subarray for zero-copy and decode directly
    return decoder.decode(buffer.subarray(start, index));
};

module.exports = ByteBuffer;

},{}],36:[function(require,module,exports){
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

// Names of NODE_TYPE in ViterbiNode.js
var TYPE_NAMES = ["BOS", "EOS", "KNOWN", "UNKNOWN"];

/**
 * Mappings between IPADIC dictionary features and tokenized results
 * @constructor
 */
function IpadicFormatter() {
}

IpadicFormatter.prototype.formatEntry = function (word_id, position, type, features) {
    return {
        word_id: word_id,
        word_type: TYPE_NAMES[type],
        word_position: position,
        surface_form: features[0],
        pos: features[1],
        pos_detail_1: features[2],
        pos_detail_2: features[3],
        pos_detail_3: features[4],
        conjugated_type: features[5],
        conjugated_form: features[6],
        basic_form: features[7],
        reading: features[8],
        pronunciation: features[9]
    };
};

IpadicFormatter.prototype.formatUnknownEntry = function (word_id, position, type, features, surface_form) {
    return {
        word_id: word_id,
        word_type: TYPE_NAMES[type],
        word_position: position,
        surface_form: surface_form,
        pos: features[1],
        pos_detail_1: features[2],
        pos_detail_2: features[3],
        pos_detail_3: features[4],
        conjugated_type: features[5],
        conjugated_form: features[6],
        basic_form: features[7],
        reading: undefined,
        pronunciation: undefined
    };
};

module.exports = IpadicFormatter;

},{}],37:[function(require,module,exports){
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
 * Whether a surrogate pair is at the index. A lone surrogate is not a pair.
 */
function isPairAt(str, index) {
    var upper = str.charCodeAt(index);
    if (upper < 0xD800 || upper > 0xDBFF || index + 1 >= str.length) {
        return false;
    }
    var lower = str.charCodeAt(index + 1);
    return lower >= 0xDC00 && lower <= 0xDFFF;
}

/**
 * String wrapper for UTF-16 surrogate pair (4 bytes)
 * Optimized: Fast-path for strings without surrogate pairs
 * @param {string} str String to wrap
 * @constructor
 */
function SurrogateAwareString(str) {
    this.str = str;
    this.index_mapping = null;

    // Quick scan for surrogates (most Japanese text doesn't have them)
    var has_surrogates = false;
    var len = str.length;
    for (var i = 0; i < len; i++) {
        var code = str.charCodeAt(i);
        if (code >= 0xD800 && code <= 0xDBFF) {
            has_surrogates = true;
            break;
        }
    }

    if (has_surrogates) {
        // Build index mapping only when needed
        this.index_mapping = [];
        for (var pos = 0; pos < len; pos++) {
            this.index_mapping.push(pos);
            if (isPairAt(str, pos)) {
                pos++;
            }
        }
        this.length = this.index_mapping.length;
    } else {
        // Fast path: no surrogates, length equals string length
        this.length = len;
    }
}

SurrogateAwareString.prototype.slice = function (index) {
    if (this.length <= index) {
        return "";
    }
    if (this.index_mapping === null) {
        // Fast path: direct string access
        return this.str.slice(index);
    }
    var surrogate_aware_index = this.index_mapping[index];
    return this.str.slice(surrogate_aware_index);
};

SurrogateAwareString.prototype.charAt = function (index) {
    if (this.length <= index) {
        return "";
    }
    if (this.index_mapping === null) {
        // Fast path: direct character access
        return this.str.charAt(index);
    }
    var surrogate_aware_start_index = this.index_mapping[index];
    var surrogate_aware_end_index = this.index_mapping[index + 1];

    if (surrogate_aware_end_index == null) {
        return this.str.slice(surrogate_aware_start_index);
    }
    return this.str.slice(surrogate_aware_start_index, surrogate_aware_end_index);
};

SurrogateAwareString.prototype.charCodeAt = function (index) {
    if (this.length <= index) {
        return NaN;
    }
    if (this.index_mapping === null) {
        // Fast path: direct charCode access
        return this.str.charCodeAt(index);
    }
    var surrogate_aware_index = this.index_mapping[index];
    var upper = this.str.charCodeAt(surrogate_aware_index);
    var lower;
    if (upper >= 0xD800 && upper <= 0xDBFF && surrogate_aware_index < this.str.length) {
        lower = this.str.charCodeAt(surrogate_aware_index + 1);
        if (lower >= 0xDC00 && lower <= 0xDFFF) {
            return (upper - 0xD800) * 0x400 + lower - 0xDC00 + 0x10000;
        }
    }
    return upper;
};

SurrogateAwareString.prototype.toString = function () {
    return this.str;
};

SurrogateAwareString.isSurrogatePair = function (ch) {
    var utf16_code = ch.charCodeAt(0);
    return utf16_code >= 0xD800 && utf16_code <= 0xDBFF;
};

module.exports = SurrogateAwareString;

},{}],38:[function(require,module,exports){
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

// Work area over this size is released after use
var MAX_RETAINED_SIZE = 1 << 18;

/**
 * LatticeDecoder finds the minimum cost path without building a lattice of objects.
 *
 * Nodes are in typed arrays which are reused for every sentence, and costs are settled while nodes are
 * appended from left to right. It does not know where words come from. Subclasses look up words and append them:
 *   _begin(length), then for each position which _isReachable(), _collectPrevious(pos) and _append(...),
 *   and finally _finish(start, length).
 *
 * @param {Int16Array} costs Connection costs. [left_id * right_size + right_id] -> cost
 * @param {number} right_size Number of right_id
 * @constructor
 */
function LatticeDecoder(costs, right_size) {
    this.costs = costs;
    this.right_size = right_size;

    this._allocateNodes(1024);
    this._allocatePositions(256);
    this._allocatePrevious(256);

    // Result: path_info[i] is token_info_id if it is not negative, otherwise ~token_info_id of unknown word.
    // path_start[i] is an index in text. The token ends where the next one starts.
    this.path_info = [];
    this.path_start = [];
}

function resize(array, size) {
    var resized = new array.constructor(size);
    resized.set(array);
    return resized;
}

// Nodes of the lattice. Index 0 is BOS.
LatticeDecoder.prototype._allocateNodes = function (size) {
    this.node_info = new Int32Array(size);  // token_info_id, or ~token_info_id of unknown word
    this.node_start = new Int32Array(size);
    this.node_right = new Int32Array(size);  // right_id
    this.node_prev = new Int32Array(size);  // The best previous node
    this.node_next = new Int32Array(size);  // The next node which ends at the same position (0: last)
    this.node_total = new Float64Array(size);  // Total cost. It goes over 32 bits if text is very long.
};

LatticeDecoder.prototype._growNodes = function (size) {
    this.node_info = resize(this.node_info, size);
    this.node_start = resize(this.node_start, size);
    this.node_right = resize(this.node_right, size);
    this.node_prev = resize(this.node_prev, size);
    this.node_next = resize(this.node_next, size);
    this.node_total = resize(this.node_total, size);
};

LatticeDecoder.prototype._allocatePositions = function (size) {
    this.end_head = new Int32Array(size);  // The first node which ends at the position (0: none)
    this.end_tail = new Int32Array(size);  // The last one
};

// Nodes which end at the current position
LatticeDecoder.prototype._allocatePrevious = function (size) {
    this.prev_node = new Int32Array(size);
    this.prev_right = new Int32Array(size);
    this.prev_total = new Float64Array(size);
    this.prev_count = 0;
};

/**
 * Prepare for a sentence
 * @param {number} length Length of the sentence
 */
LatticeDecoder.prototype._begin = function (length) {
    if (this.end_head.length <= length) {
        this._allocatePositions(Math.max(length + 1, this.end_head.length * 2));
    }
    this.end_head.fill(0, 0, length + 1);
    this.node_count = 1;
};

/**
 * @returns {boolean} false if no word ends at the position, so that no word can start there
 */
LatticeDecoder.prototype._isReachable = function (pos) {
    return pos === 0 || this.end_head[pos] !== 0;
};

/**
 * Collect nodes which end at the position
 */
LatticeDecoder.prototype._collectPrevious = function (pos) {
    var count = 0;
    if (pos === 0) {
        // BOS
        this.prev_node[0] = 0;
        this.prev_right[0] = 0;
        this.prev_total[0] = 0;
        count = 1;
    } else {
        var node_right = this.node_right;
        var node_total = this.node_total;
        var node_next = this.node_next;
        for (var node = this.end_head[pos]; node !== 0; node = node_next[node]) {
            if (count === this.prev_node.length) {
                this.prev_node = resize(this.prev_node, count * 2);
                this.prev_right = resize(this.prev_right, count * 2);
                this.prev_total = resize(this.prev_total, count * 2);
            }
            this.prev_node[count] = node;
            this.prev_right[count] = node_right[node];
            this.prev_total[count] = node_total[node];
            count++;
        }
    }
    this.prev_count = count;
};

/**
 * Append nodes for all words which have the same surface form, and connect them to the best previous nodes
 * @param {Int32Array} data Packed words. See WordIndex.
 * @param {number} at Position in data where the number of words is. 0 if there is no word.
 * @param {number} mask 0 for known words, -1 for unknown words
 * @param {number} pos Start of the words
 * @param {number} end End of the words
 */
LatticeDecoder.prototype._append = function (data, at, mask, pos, end) {
    if (at === 0) {
        return;
    }
    var last = at + 3 * data[at];
    var node = this.node_count;
    if (node + data[at] > this.node_info.length) {
        this._growNodes(Math.max(this.node_info.length * 2, node + data[at]));
    }

    // This is the hottest loop, so fields are held in local variables
    var node_info = this.node_info;
    var node_start = this.node_start;
    var node_right = this.node_right;
    var node_prev = this.node_prev;
    var node_next = this.node_next;
    var node_total = this.node_total;
    var prev_node = this.prev_node;
    var prev_right = this.prev_right;
    var prev_total = this.prev_total;
    var prev_count = this.prev_count;
    var costs = this.costs;
    var right_size = this.right_size;

    if (this.end_head[end] === 0) {
        this.end_head[end] = node;
    } else {
        node_next[this.end_tail[end]] = node;
    }

    for (var i = at + 1; i <= last; i += 3, node++) {
        var row = (data[i + 1] & 0xFFFF) * right_size;  // left_id
        var best = 0;
        var best_total = Infinity;
        for (var k = 0; k < prev_count; k++) {
            var total = prev_total[k] + costs[row + prev_right[k]];
            if (total < best_total) {  // The former one wins if costs are the same
                best_total = total;
                best = k;
            }
        }
        node_info[node] = data[i] ^ mask;
        node_start[node] = pos;
        node_right[node] = data[i + 1] >>> 16;
        node_prev[node] = prev_node[best];
        node_next[node] = node + 1;
        node_total[node] = best_total + data[i + 2];
    }
    node_next[node - 1] = 0;
    this.end_tail[end] = node - 1;
    this.node_count = node;
};

/**
 * Settle the best path after all nodes are appended
 * @param {number} start Start index of the sentence in text
 * @param {number} length Length of the sentence
 * @returns {number} Number of tokens
 */
LatticeDecoder.prototype._finish = function (start, length) {
    var path_length = this._backtrack(start, length);

    // Do not keep a large work area for an exceptionally long sentence
    if (this.node_info.length > MAX_RETAINED_SIZE || this.end_head.length > MAX_RETAINED_SIZE) {
        this._allocateNodes(1024);
        this._allocatePositions(256);
    }
    return path_length;
};

/**
 * Follow the best path from EOS
 */
LatticeDecoder.prototype._backtrack = function (start, length) {
    if (this.end_head[length] === 0) {
        return 0;
    }

    // left_id of EOS is 0
    this._collectPrevious(length);
    var tail = 0;
    var best_total = Infinity;
    for (var k = 0; k < this.prev_count; k++) {
        var total = this.prev_total[k] + this.costs[this.prev_right[k]];
        if (total < best_total) {
            best_total = total;
            tail = this.prev_node[k];
        }
    }

    var node;
    var count = 0;
    for (node = tail; node !== 0; node = this.node_prev[node]) {
        count++;
    }
    var i = count;
    for (node = tail; node !== 0; node = this.node_prev[node]) {
        i--;
        this.path_info[i] = this.node_info[node];
        this.path_start[i] = start + this.node_start[node];
    }
    return count;
};

module.exports = LatticeDecoder;

},{}],39:[function(require,module,exports){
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

var ViterbiNode = require("./ViterbiNode");
var NODE_TYPE = ViterbiNode.NODE_TYPE;
var ViterbiLattice = require("./ViterbiLattice");
var PrefixMatcher = require("../dict/PrefixMatcher");
var SurrogateAwareString = require("../util/SurrogateAwareString");

/**
 * ViterbiBuilder builds word lattice (ViterbiLattice), which holds all candidates as objects.
 * Tokenizer#tokenize uses ViterbiDecoder instead.
 * @param {DynamicDictionaries} dic dictionary
 * @param {PrefixMatcher} [matcher] PrefixMatcher to share, if it already exists
 * @constructor
 */
function ViterbiBuilder(dic, matcher) {
    this.matcher = matcher || new PrefixMatcher(dic.trie);
    this.unknown_dictionary = dic.unknown_dictionary;
    this.known_index = dic.token_info_dictionary.getWordIndex();
    this.unknown_index = dic.unknown_dictionary.getWordIndex();
}

/**
 * Build word lattice
 * @param {string} sentence_str Input text
 * @returns {ViterbiLattice} Word lattice
 */
ViterbiBuilder.prototype.build = function (sentence_str) {
    var lattice = new ViterbiLattice();
    var sentence = new SurrogateAwareString(sentence_str);
    var matcher = this.matcher;

    var start = 0;  // Index of UTF-16 code unit, while pos counts a surrogate pair as one character
    for (var pos = 0; pos < sentence.length; pos++) {
        var head_char = sentence.charAt(pos);

        var count = matcher.search(sentence_str, start, sentence_str.length);
        for (var n = 0; n < count; n++) {
            var key = sentence_str.substring(start, matcher.ends[n]);
            this._append(lattice, this.known_index, matcher.trie_ids[n], pos, key, NODE_TYPE.KNOWN);
        }

        // Unknown word processing
        var head_char_class = this.unknown_dictionary.lookup(head_char);
        if (count === 0 || head_char_class.is_always_invoke) {
            var end = start + head_char.length;
            if (head_char_class.is_grouping) {
                for (var k = pos + 1; k < sentence.length; k++) {
                    var next_char = sentence.charAt(k);
                    if (head_char_class.class_id !== this.unknown_dictionary.lookup(next_char).class_id) {
                        break;
                    }
                    end += next_char.length;
                }
            }
            this._append(lattice, this.unknown_index, head_char_class.class_id, pos,
                sentence_str.substring(start, end), NODE_TYPE.UNKNOWN);
        }
        start += head_char.length;
    }
    lattice.appendEos();

    return lattice;
};

/**
 * Append nodes for all words which have the same surface form
 */
ViterbiBuilder.prototype._append = function (lattice, index, key, pos, surface_form, type) {
    var at = index.find(key);
    if (at === 0) {
        return;
    }
    var data = index.data;
    var length = new SurrogateAwareString(surface_form).length;
    for (var i = at + 1, last = at + 3 * data[at]; i <= last; i += 3) {
        var left_id = data[i + 1] & 0xFFFF;
        var right_id = data[i + 1] >>> 16;
        lattice.append(new ViterbiNode(data[i], data[i + 2], pos + 1, length, type, left_id, right_id, surface_form));
    }
};

module.exports = ViterbiBuilder;

},{"../dict/PrefixMatcher":11,"../util/SurrogateAwareString":37,"./ViterbiLattice":41,"./ViterbiNode":42}],40:[function(require,module,exports){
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

var PrefixMatcher = require("../dict/PrefixMatcher");
var LatticeDecoder = require("./LatticeDecoder");

// Class of the latter half of a surrogate pair
var CONTINUATION = 255;

/**
 * ViterbiDecoder finds the minimum cost path with a dictionary of MeCab format.
 * It gives the same result as ViterbiBuilder + ViterbiSearcher.
 *
 * @param {DynamicDictionaries} dic
 * @constructor
 */
function ViterbiDecoder(dic) {
    LatticeDecoder.call(this, transpose(dic.connection_costs), dic.connection_costs.forward_dimension);

    var char_def = dic.unknown_dictionary.character_definition;
    var classes = char_def.invoke_definition_map.map;

    this.matcher = new PrefixMatcher(dic.trie);
    this.known_index = dic.token_info_dictionary.getWordIndex();
    this.unknown_index = dic.unknown_dictionary.getWordIndex();

    this.category_map = char_def.character_category_map;
    this.default_class = char_def.invoke_definition_map.lookup("DEFAULT") || 0;
    // Flags are numbers in a loaded dictionary, but booleans in a dictionary just built
    this.is_always_invoke = new Uint8Array(256);
    this.is_grouping = new Uint8Array(256);
    for (var i = 0; i < classes.length; i++) {
        this.is_always_invoke[i] = classes[i].is_always_invoke ? 1 : 0;
        this.is_grouping[i] = classes[i].is_grouping ? 1 : 0;
    }
    this.has_pair = false;
}

ViterbiDecoder.prototype = Object.create(LatticeDecoder.prototype);

/**
 * Transpose connection costs, because costs are compared among previous nodes for each left_id
 * @returns {Int16Array} [left_id * right_size + right_id] -> cost
 */
function transpose(connection_costs) {
    var right_size = connection_costs.forward_dimension;
    var left_size = connection_costs.backward_dimension;
    var buffer = connection_costs.buffer;
    var transposed = new Int16Array(right_size * left_size);
    var from = 2;  // See ConnectionCosts
    for (var right_id = 0; right_id < right_size; right_id++) {
        for (var left_id = 0; left_id < left_size; left_id++) {
            transposed[left_id * right_size + right_id] = buffer[from++];
        }
    }
    return transposed;
}

ViterbiDecoder.prototype._allocatePositions = function (size) {
    LatticeDecoder.prototype._allocatePositions.call(this, size);
    this.char_class = new Uint8Array(size);
};

/**
 * Find the best path for a sentence. The path is stored in path_info and path_start.
 *
 * @param {string} text
 * @param {number} start Start index of the sentence in text
 * @param {number} end End index of the sentence in text
 * @returns {number} Number of tokens
 */
ViterbiDecoder.prototype.decode = function (text, start, end) {
    var length = end - start;
    if (length <= 0) {
        return 0;
    }
    this._begin(length);
    this._classify(text, start, length);

    var matcher = this.matcher;
    var char_class = this.char_class;
    var known_index = this.known_index;
    var unknown_index = this.unknown_index;

    this.run_class = -1;
    this.run_end = 0;

    for (var pos = 0; pos < length; pos++) {
        if (!this._isReachable(pos)) {
            continue;
        }
        this._collectPrevious(pos);

        var count = matcher.search(text, start + pos, end);
        for (var i = 0; i < count; i++) {
            this._append(known_index.data, known_index.find(matcher.trie_ids[i]), 0, pos, matcher.ends[i] - start);
        }

        // Unknown word processing
        var class_id = char_class[pos];
        if (count === 0 || this.is_always_invoke[class_id] === 1) {
            this._append(unknown_index.data, unknown_index.find(class_id), -1, pos, this._findUnknownEnd(pos, length));
        }
    }
    return this._finish(start, length);
};

/**
 * Get classes of characters
 */
ViterbiDecoder.prototype._classify = function (text, start, length) {
    var char_class = this.char_class;
    var category_map = this.category_map;
    this.has_pair = false;
    for (var i = 0; i < length; i++) {
        var code = text.charCodeAt(start + i);
        if (code < 0xD800 || code > 0xDFFF) {
            char_class[i] = category_map[code];
            continue;
        }
        // Characters out of BMP can not be defined by char.def
        char_class[i] = this.default_class;
        if (code <= 0xDBFF && i + 1 < length) {
            var low = text.charCodeAt(start + i + 1);
            if (low >= 0xDC00 && low <= 0xDFFF) {
                char_class[++i] = CONTINUATION;
                this.has_pair = true;
            }
        }
    }
};

/**
 * Get the end of the unknown word which starts at the position
 */
ViterbiDecoder.prototype._findUnknownEnd = function (pos, length) {
    var char_class = this.char_class;
    var class_id = char_class[pos];
    var end = pos + 1;
    if (this.is_grouping[class_id] === 0) {
        return end < length && char_class[end] === CONTINUATION ? end + 1 : end;
    }
    // Remember the run of characters in the same class, not to scan it from every position in it
    if (class_id !== this.run_class || this.run_end <= pos) {
        while (end < length && (char_class[end] === class_id || char_class[end] === CONTINUATION)) {
            end++;
        }
        this.run_class = class_id;
        this.run_end = end;
    }
    return this.run_end;
};

module.exports = ViterbiDecoder;

},{"../dict/PrefixMatcher":11,"./LatticeDecoder":38}],41:[function(require,module,exports){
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

var ViterbiNode = require("./ViterbiNode");
var NODE_TYPE = ViterbiNode.NODE_TYPE;

/**
 * ViterbiLattice is a lattice in Viterbi algorithm
 * @constructor
 */
function ViterbiLattice() {
    this.nodes_end_at = [];
    this.nodes_end_at[0] = [ new ViterbiNode(-1, 0, 0, 0, NODE_TYPE.BOS, 0, 0, "") ];
    this.eos_pos = 1;
}

/**
 * Append node to ViterbiLattice
 * @param {ViterbiNode} node
 */
ViterbiLattice.prototype.append = function (node) {
    var last_pos = node.start_pos + node.length - 1;
    if (this.eos_pos < last_pos) {
        this.eos_pos = last_pos;
    }

    var nodes_end_at = this.nodes_end_at;
    var prev_nodes = nodes_end_at[last_pos];
    if (prev_nodes == null) {
        nodes_end_at[last_pos] = [node];
    } else {
        prev_nodes.push(node);
    }
};

/**
 * Set ends with EOS (End of Statement)
 */
ViterbiLattice.prototype.appendEos = function () {
    var last_index = this.nodes_end_at.length;
    this.eos_pos++;
    this.nodes_end_at[last_index] = [ new ViterbiNode(-1, 0, this.eos_pos, 0, NODE_TYPE.EOS, 0, 0, "") ];
};

module.exports = ViterbiLattice;

},{"./ViterbiNode":42}],42:[function(require,module,exports){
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

// Node type constants for V8 hidden class optimization
var NODE_TYPE = {
    BOS: 0,
    EOS: 1,
    KNOWN: 2,
    UNKNOWN: 3
};

// Costs of very long text exceed 1000000000
var MAX_COST = Number.MAX_VALUE;

/**
 * ViterbiNode is a node of ViterbiLattice
 * @param {number} node_name Word ID
 * @param {number} node_cost Word cost to generate
 * @param {number} start_pos Start position from 1
 * @param {number} length Word length
 * @param {number} type Node type (use NODE_TYPE constants)
 * @param {number} left_id Left context ID
 * @param {number} right_id Right context ID
 * @param {string} surface_form Surface form of this word
 * @constructor
 */
function ViterbiNode(node_name, node_cost, start_pos, length, type, left_id, right_id, surface_form) {
    // Fixed property order for V8 hidden class stability
    this.name = node_name;
    this.cost = node_cost;
    this.start_pos = start_pos;
    this.length = length;
    this.left_id = left_id;
    this.right_id = right_id;
    this.prev = null;
    this.surface_form = surface_form;
    this.shortest_cost = type === NODE_TYPE.BOS ? 0 : MAX_COST;
    this.type = type;
}

module.exports = ViterbiNode;
module.exports.NODE_TYPE = NODE_TYPE;
module.exports.MAX_COST = MAX_COST;

},{}],43:[function(require,module,exports){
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

var ViterbiNode = require("./ViterbiNode");
var NODE_TYPE = ViterbiNode.NODE_TYPE;
var MAX_COST = ViterbiNode.MAX_COST;

/**
 * ViterbiSearcher is for searching best Viterbi path
 * @param {ConnectionCosts} connection_costs Connection costs matrix
 * @constructor
 */
function ViterbiSearcher(connection_costs) {
    this.connection_costs = connection_costs;
    // Cache for inline connection cost lookup
    this._cc_buffer = connection_costs.buffer;
    this._cc_backward_dim = connection_costs.backward_dimension;
}

/**
 * Search best path by forward-backward algorithm
 * @param {ViterbiLattice} lattice Viterbi lattice to search
 * @returns {Array} Shortest path
 */
ViterbiSearcher.prototype.search = function (lattice) {
    lattice = this.forward(lattice);
    return this.backward(lattice);
};

ViterbiSearcher.prototype.forward = function (lattice) {
    var nodes_end_at = lattice.nodes_end_at;
    var eos_pos = lattice.eos_pos;
    // Inline connection costs lookup for speed
    var cc_buffer = this._cc_buffer;
    var cc_backward_dim = this._cc_backward_dim;

    for (var i = 1; i <= eos_pos; i++) {
        var nodes = nodes_end_at[i];
        if (nodes == null) {
            continue;
        }
        var nodesLen = nodes.length;
        for (var j = 0; j < nodesLen; j++) {
            var node = nodes[j];
            var cost = MAX_COST;
            var shortest_prev_node;
            var node_cost = node.cost;
            var node_left_id = node.left_id;

            var prev_nodes = nodes_end_at[node.start_pos - 1];
            if (prev_nodes == null) {
                continue;
            }
            var prevLen = prev_nodes.length;
            for (var k = 0; k < prevLen; k++) {
                var prev_node = prev_nodes[k];
                // Inline: connection_costs.get(forward_id, backward_id) = buffer[forward_id * backward_dimension + backward_id + 2]
                var cc = cc_buffer[prev_node.right_id * cc_backward_dim + node_left_id + 2];
                var _cost = prev_node.shortest_cost + cc + node_cost;
                if (_cost < cost) {
                    shortest_prev_node = prev_node;
                    cost = _cost;
                }
            }

            node.prev = shortest_prev_node;
            node.shortest_cost = cost;
        }
    }
    return lattice;
};

ViterbiSearcher.prototype.backward = function (lattice) {
    var nodes_end_at = lattice.nodes_end_at;
    var eos = nodes_end_at[nodes_end_at.length - 1][0];

    var node_back = eos.prev;
    if (node_back == null) {
        return [];
    }

    // Count path length first to avoid reverse()
    var count = 0;
    var node = node_back;
    while (node.type !== NODE_TYPE.BOS) {
        count++;
        if (node.prev == null) {
            return [];
        }
        node = node.prev;
    }

    // Build path in correct order
    var shortest_path = new Array(count);
    var idx = count - 1;
    node = node_back;
    while (node.type !== NODE_TYPE.BOS) {
        shortest_path[idx--] = node;
        node = node.prev;
    }

    return shortest_path;
};

module.exports = ViterbiSearcher;

},{"./ViterbiNode":42}]},{},[18])(18)
});
