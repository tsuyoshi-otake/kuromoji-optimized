<a name="1.4.0"></a>
## [1.4.0](https://github.com/tsuyoshi-otake/kuromoji-optimized/compare/v1.3.0...v1.4.0) (2026-12-25)

The bundled IPADIC and the token format are unchanged. Browsers still use the original dictionary files.

### Features

* add an optional [compact IPADIC table for Node.js](README.md#compact-ipadic-for-nodejs). The packer verifies all 392,126 entries
  in the bundled dictionary by restoring the original bytes. The table takes 16.0 MB in memory after decompression, down from 36.0 MB
* load `tid_pos.compact.dat.gz` automatically when present and use `tid_pos.dat.gz` when it is absent

### Performance Improvements

* avoid an extra output buffer when decompressing the IPADIC feature table in Node.js
* limit the IPADIC feature cache to 32,768 entries and replace the oldest entry when full



<a name="1.3.0"></a>
## [1.3.0](https://github.com/tsuyoshi-otake/kuromoji-optimized/compare/v1.2.0...v1.3.0) (2026-12-25)

Tokens with the default dictionary are not changed. With SudachiDict, only `reading` is changed.

### Features

* read a number and its counter together with SudachiDict, such as ジュッ / プン for 10分, ヨ / ジ for 4時 and ヒト / ツ for 一つ
* choose readings of 何, 今, 後, 他, 会社, 通り and so on by the words before and after them with SudachiDict. Misread parts with kanji
  are reduced from 2.94% to 2.37% (UD Japanese-GSD)

### Miscellaneous

* rewrite README.md with explanations of dictionaries, the API and how it works, and with recipes



<a name="1.2.0"></a>
## [1.2.0](https://github.com/tsuyoshi-otake/kuromoji-optimized/compare/v1.1.0...v1.2.0) (2026-12-25)

Tokens with the default dictionary are not changed.

### Features

* support SudachiDict by the option `sudachiDicPath`, which has better accuracy than IPADIC for modern text. `splitMode` is also added
* read a number and 日 together with SudachiDict, such as フツ / カ for 2日
* hold SudachiDict in 117 MB of memory, though its file is 202 MB. Connection costs are shared, derivable values are omitted, and the others are packed

### Miscellaneous

* dictionary files may be decompressed in Node.js, as in browsers
* move the part of `ViterbiDecoder` which does not depend on the dictionary to `LatticeDecoder`



<a name="1.1.0"></a>
## [1.1.0](https://github.com/tsuyoshi-otake/kuromoji-optimized/compare/bb5cc59...v1.1.0) (2026-12-23)

Tokens and `word_id` are the same as 1.0.0 except for the bug fixes below.

### Bug Fixes

* tokens after a surrogate pair (emoji, 𠮷 and so on) were broken, which the original does not have
* text was lost after consecutive surrogate pairs
* `word_position` was wrong after an unknown word which ends with `、` or `。`
* process ran out of memory by a long run of characters in the same class
* lone surrogates and NUL threw an error, or broke tokens
* `build/kuromoji.js` was the same as the original, without any optimization
* `https://` in `dicPath` was broken in browsers, and an error of HTTP/2 was ignored

### Performance Improvements

* tokenization is about 2x faster than 1.0.0
* dictionary loading is about 3x faster, and memory usage is about 1/3
* remove unused area of dictionary files

### Miscellaneous

* `build()` does not pass a tokenizer to the callback on error
* Node.js 12 or later is required
* replace gulp with npm scripts. Tasks for jsdoc, demo, coverage and release are removed, which did not work on any version of Node.js that can run src/
* remove `async` from dependencies
* remove `ViterbiNodePool`, which was not used



<a name="0.1.2"></a>
## [0.1.2](https://github.com/takuyaa/kuromoji.js/compare/0.1.1...0.1.2) (2018-03-20)

### Bug Fixes

* tokenization of `研/究` ([#16](https://github.com/takuyaa/kuromoji.js/pull/16)) and `協/会` ([#23](https://github.com/takuyaa/kuromoji.js/pull/23)) is not valid

### Bump deps

* update dependencies and devDependencies in package.json



<a name="0.1.1"></a>
## [0.1.1](https://github.com/takuyaa/kuromoji.js/compare/0.1.0...0.1.1) (2016-08-07)

### Breaking Changes

* dictionary directory path is changed from `dist/dict/` to `dict/`, and browserified file `kuromoji.js` is moved from `dist/browser/kuromoji.js` to `build/kuromoji.js` ([#13](https://github.com/takuyaa/kuromoji.js/pull/13))

### Bug Fixes

* browserified `kuromoji.js` does not work in browser ([#13](https://github.com/takuyaa/kuromoji.js/pull/13))



<a name="0.1.0"></a>
## [0.1.0](https://github.com/takuyaa/kuromoji.js/compare/0.0.5...0.1.0) (2016-08-06)

### Breaking Changes

* change binary format of `cc.dat.gz` (connection costs dictionary) ([761eaf2](https://github.com/takuyaa/kuromoji.js/commit/761eaf299ff5db4887974cbbdc74eaf42fe39cc7), [c64cc22](https://github.com/takuyaa/kuromoji.js/commit/c64cc22c6100edaf95665f9b208837893608a287))

### Bug Fixes

* word_position returns the real position in the text ([#10](https://github.com/takuyaa/kuromoji.js/pull/10))

### Performance Improvements

* read seed dictionary line-by-line to reduce memory consumption when building dictionary

### Bump deps

* update dependencies in package.json

### Miscellaneous

* separate mecab-ipadic seed dictionary to different repo as a npm package [mecab-ipadic-seed](https://www.npmjs.com/package/mecab-ipadic-seed) ([#12](https://github.com/takuyaa/kuromoji.js/pull/12))
* remove jsdoc directory from git repo ([817c23e](https://github.com/takuyaa/kuromoji.js/commit/817c23e6f57160c48655356762a5e6c059d54633))
* define `deploy` gulp task to publish [jsdoc](https://takuyaa.github.io/kuromoji.js/jsdoc/) and [demo](http://takuyaa.github.io/kuromoji.js/demo/tokenize.html) as GitHub Pages ([2d638aa](https://github.com/takuyaa/kuromoji.js/commit/2d638aa57d4ec150c0f03656e05fb327e40d0ef9))



<a name="0.0.5"></a>
## [0.0.5](https://github.com/takuyaa/kuromoji.js/compare/0.0.4...0.0.5) (2015-11-19)

### Bug Fixes

* add error handling when DictionaryLoader try to load non-exist dictionaries ([#7](https://github.com/takuyaa/kuromoji.js/pull/7))
* work with Atom editor ([#8](https://github.com/takuyaa/kuromoji.js/pull/8))



<a name="0.0.4"></a>
## [0.0.4](https://github.com/takuyaa/kuromoji.js/compare/0.0.3...0.0.4) (2015-09-07)

### Bump deps

* update dependencies in package.json ([#5](https://github.com/takuyaa/kuromoji.js/pull/5))

### Performance Improvements

* use built-in zlib module instead of zlib.js on node.js ([#6](https://github.com/takuyaa/kuromoji.js/pull/6))



<a name="0.0.3"></a>
## [0.0.3](https://github.com/takuyaa/kuromoji.js/compare/0.0.2...0.0.3) (2015-09-06)


### Miscellaneous

* introduce Travis CI, Coveralls.io and Code Climate
* update README.md



<a name="0.0.2"></a>
## [0.0.2](https://github.com/takuyaa/kuromoji.js/compare/0.0.1...0.0.2) (2014-12-04)


### Miscellaneous

* version to 0.0.2 because of failure to npm publish ([1cdad3c](https://github.com/takuyaa/kuromoji.js/commit/1cdad3cfc9ec7add7bbe83ed2c8019991bc9d39b))
