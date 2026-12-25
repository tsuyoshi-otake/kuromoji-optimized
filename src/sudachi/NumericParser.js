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
