kuromoji.js (Optimized Fork)
============================

High-performance JavaScript implementation of Japanese morphological analyzer.
This is an **optimized fork** of [kuromoji.js](https://github.com/takuyaa/kuromoji.js) with significant performance improvements.

## Performance

Tokens are the same as kuromoji.js 0.1.2 (see [Differences](#differences-from-the-original)).
For better accuracy, [SudachiDict](#higher-accuracy-with-sudachidict) can be used instead of the bundled IPADIC.

| Node.js 22 | Original 0.1.2 | This package | |
|---|---|---|---|
| Tokenize 12 chars | 25.5 us | 2.6 us | 10x |
| Tokenize 69 chars | 198.6 us | 15.3 us | 13x |
| Tokenize 380 chars | 1155.8 us | 87.4 us | 13x |
| Tokenize novels (1.2M chars) | 5.2 s | 0.60 s | 8.8x |
| Load dictionary | 0.5 s | 0.15 s | 3x |
| Memory after loading (RSS) | 418 MB | 134 MB | 1/3 |
| Dictionary files (gzipped) | 17.8 MB | 14.8 MB | -17% |

Measured on Intel Xeon 2.1 GHz. Run `npm run benchmark` to try it on your machine.

### How it works

1. **No lattice of objects**: nodes are in typed arrays which are reused, and the best path is settled in a single scan (`ViterbiDecoder`)
2. **Trie traversal on UTF-16**: no UTF-8 conversion of the text, and the first character is looked up in a table (`PrefixMatcher`)
3. **Memory layout**: words with the same surface form are packed together (`WordIndex`), and connection costs are transposed
4. **Smaller dictionary**: unused area of dictionary files (40 MB after decompression) is removed. The format is not changed
5. **Faster loading**: files are decompressed at once in Node.js, and by `DecompressionStream` in browsers

## Differences from the original

- Text is not lost after consecutive emoji (surrogate pairs) such as `😀🍣東京`
- `word_position` is correct after an unknown word which ends with `、` or `。`, such as `／\、`
- Lone surrogates and NUL do not throw an error
- Tens of thousands of characters in the same class (Base64, for example) do not take quadratic time and memory
- `build()` does not pass a tokenizer to the callback on error

## Installation

This package is not on npm. `npm install kuromoji` installs the original.

```bash
npm install github:tsuyoshi-otake/kuromoji-optimized#v1.1.0
```

Node.js 12 or later is required.

## Usage

### Node.js

```javascript
var kuromoji = require("kuromoji-optimized");

kuromoji.builder({ dicPath: "node_modules/kuromoji-optimized/dict/" }).build(function (err, tokenizer) {
    var tokens = tokenizer.tokenize("すもももももももものうち");
    console.log(tokens);
});
```

### Browser

```html
<script src="build/kuromoji.js"></script>
<script>
kuromoji.builder({ dicPath: "/dict/" }).build(function (err, tokenizer) {
    var tokens = tokenizer.tokenize("すもももももももものうち");
    console.log(tokens);
});
</script>
```

## Higher accuracy with SudachiDict

The bundled dictionary is IPADIC of 2007, which does not have words such as 令和.
[SudachiDict](https://github.com/WorksApplications/SudachiDict) is updated every few months. It is not included in this package:

1. Download `sudachi-dictionary-*-core.zip` from [releases](https://github.com/WorksApplications/SudachiDict/releases) (20261015 or later), and extract `system_core.dic`
2. Pass its path to `sudachiDicPath`. No conversion is necessary

```javascript
kuromoji.builder({ sudachiDicPath: "path/to/system_core.dic", splitMode: "A" }).build(function (err, tokenizer) {
    var tokens = tokenizer.tokenize("令和6年の外国人参政権");
});
```

| | IPADIC (default) | SudachiDict core |
|---|---|---|
| 令和 | 令 / 和 | 令和 |
| 外国人参政権 | 外国 / 人参 / 政権 | 外国 / 人 / 参政 / 権 |
| 障がい者 | 障 / が / い / 者 | 障がい / 者 |
| 15日 | (no reading) / ニチ | ジュウゴ / ニチ |
| 2日 | (no reading) / ニチ | フツ / カ |
| Tokens which cross a boundary of correct words, per 1,000 words (UD Japanese-GSD) | 1.05 | 0.71 |
| Misread parts with kanji (UD Japanese-GSD) | 5.65% | 2.94% |
| Misread words with kanji (1,463 conversational sentences) | 2.14% | 1.56% |
| Speed | 1.1M chars/s | 0.8M chars/s |
| Memory after loading (RSS, Node.js 26) | 142 MB | 206 MB |

* [UD Japanese-GSD](https://github.com/UniversalDependencies/UD_Japanese-GSD) has 7,970 sentences without spaces. Its words are those of UniDic, which is slightly favorable to SudachiDict
* `splitMode` is `"A"` (short units, default), `"B"` (middle) or `"C"` (named entities, 外国人参政権 is a word)
* Tokens have the same properties as IPADIC, and `normalized_form` (附属 → 付属). `pronunciation` is always `undefined`
* **Values of parts of speech and conjugation are different from IPADIC**, since they are those of UniDic. For example, 名詞,サ変接続 is 名詞,普通名詞,サ変可能
* Words are split in the same way as SudachiPy 0.7.0, except that readings in parentheses such as 徳島(とくしま) are not removed, and compatibility characters such as … and ㍿ are kept in one word
* Text longer than 4,096 characters is divided after a newline or 。 and analyzed in parts
* 私 and 明日 are read as ワタシ and アシタ, instead of ワタクシ and アス of the dictionary
* A number and 日 are read together: 2日 is フツ / カ, 27日 is ニジュウシチ / ニチ and 第2日 is ダイ / ニ / ニチ. 1日 is イチ / ニチ, or ツイタチ if the dictionary chooses it. Other counters are read as the dictionary says
* `word_id` is a serial number given by this package, and not that of SudachiPy
* The dictionary is compacted from about 200 MB to 117 MB while it is loaded, which takes about 1 second. The file itself is not small, so IPADIC or the small edition is recommended for browsers

## API

The `tokenize()` function returns an array of token objects:

```javascript
[{
    word_id: 509800,          // Dictionary word ID
    word_type: 'KNOWN',       // KNOWN or UNKNOWN
    word_position: 1,         // Position in text, from 1 (a surrogate pair counts as 1)
    surface_form: '黒文字',    // Surface form
    pos: '名詞',               // Part of speech
    pos_detail_1: '一般',      // POS detail 1
    pos_detail_2: '*',        // POS detail 2
    pos_detail_3: '*',        // POS detail 3
    conjugated_type: '*',     // Conjugation type
    conjugated_form: '*',     // Conjugation form
    basic_form: '黒文字',      // Base form
    reading: 'クロモジ',       // Reading
    pronunciation: 'クロモジ'  // Pronunciation
}]
```

## Directory Structure

```
build/        -- Browserified JavaScript
demo/         -- Demo application
dict/         -- Dictionary files (gzipped)
example/      -- Node.js examples
scripts/      -- Dictionary builder
src/          -- Source code (src/sudachi/ is for SudachiDict)
test/         -- Unit tests
```

## Development

```bash
npm test            # Unit tests, and comparison with the original. Set SUDACHI_DIC to compare with SudachiPy, too
npm run lint
npm run build       # Update build/kuromoji.js. Run this after changing src/
npm run benchmark
npm run build-dict  # Rebuild dict/ from mecab-ipadic. word_id will change
```

## Original Project

This is a fork of [kuromoji.js](https://github.com/takuyaa/kuromoji.js) by Takuya Asano.
The original project is a pure JavaScript porting of [Kuromoji](https://www.atilika.com/ja/kuromoji/).

## License

Apache License 2.0
