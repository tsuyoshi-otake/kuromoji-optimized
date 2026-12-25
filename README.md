kuromoji.js (Optimized Fork)
============================

A Japanese morphological analyzer in pure JavaScript, for Node.js and browsers.
It splits Japanese text into words, and gives the part of speech, the base form and the reading of each word.

This is an **optimized fork** of [kuromoji.js](https://github.com/takuyaa/kuromoji.js) by Takuya Asano:

- **Fast**: about 9 to 13 times faster than kuromoji.js 0.1.2, with 1/3 of the memory
- **Compatible**: tokens are the same as kuromoji.js 0.1.2 by default, except for [a few bug fixes](#differences-from-the-original)
- **More accurate if you need it**: [SudachiDict](#sudachidict), a dictionary for modern Japanese, can be used instead of the bundled IPADIC.
  It makes 32% fewer errors in word boundaries, and 58% fewer in readings of kanji

```
すもももももももものうち  ->  すもも / も / もも / も / もも / の / うち
```

## Contents

- [Installation](#installation)
- [Quick start](#quick-start): [Node.js](#nodejs), [compact IPADIC](#compact-ipadic-for-nodejs), [browser](#browser)
- [Choosing a dictionary](#choosing-a-dictionary)
- [SudachiDict](#sudachidict): [setup](#setup), [split modes](#split-modes), [normalized forms](#normalized-forms), [corrected readings](#corrected-readings)
- [API](#api)
- [Recipes](#recipes)
- [How it works](#how-it-works)
- [Performance and accuracy](#performance-and-accuracy)
- [Differences from the original](#differences-from-the-original)
- [Limitations](#limitations)
- [Troubleshooting](#troubleshooting)
- [Development](#development)

## Installation

```bash
npm install github:tsuyoshi-otake/kuromoji-optimized#v1.4.0
```

This package is not on npm. `npm install kuromoji` installs the original.
Node.js 12 or later is required. There is no native code to compile.

## Quick start

### Node.js

```javascript
var kuromoji = require("kuromoji-optimized");

kuromoji.builder({ dicPath: "node_modules/kuromoji-optimized/dict/" }).build(function (err, tokenizer) {
    if (err) {
        throw err;
    }
    var tokens = tokenizer.tokenize("食べました");
    console.log(tokens[0]);
});
```

```javascript
{
    word_id: 3037610,
    word_type: 'KNOWN',
    word_position: 1,
    surface_form: '食べ',
    pos: '動詞',
    pos_detail_1: '自立',
    pos_detail_2: '*',
    pos_detail_3: '*',
    conjugated_type: '一段',
    conjugated_form: '連用形',
    basic_form: '食べる',
    reading: 'タベ',
    pronunciation: 'タベ'
}
```

Loading the dictionary is the slow part, so build a tokenizer once and use it for all of your text. `tokenize()` is synchronous.

#### Compact IPADIC for Node.js

When packaging a Node.js application, you can generate a smaller part-of-speech table once at build time. Run this from the package directory, using a staging directory that already contains the other IPADIC files.

```sh
node src/dict/builder/packFeatures.js dict/tid_pos.dat.gz staging/dict/tid_pos.compact.dat.gz
```

Set `dicPath` to the staged dictionary. The Node.js loader prefers `tid_pos.compact.dat.gz` and falls back to `tid_pos.dat.gz` if the compact file is absent. Generate the table from the same dictionary version as `tid.dat.gz`. The packer verifies the restored bytes before writing the file. With the bundled IPADIC, the uncompressed table shrinks from 36,028,025 to 16,022,690 bytes for 392,126 entries.

The two gzip files are about the same size on disk. A Node.js application can ship just the compact table with the other 11 dictionary files. If the loader cannot read an existing compact table, `build()` reports the error through its callback.

Normal tokenization reads the compact data directly. Accessing the internal `pos_buffer` property reconstructs the original table for compatibility. Browser deployments still need the original dictionary.

### Browser

Put `build/kuromoji.js` and the `dict/` directory of this package on your server.

```html
<script src="/build/kuromoji.js"></script>
<script>
kuromoji.builder({ dicPath: "/dict/" }).build(function (err, tokenizer) {
    if (err) {
        throw err;
    }
    console.log(tokenizer.tokenize("すもももももももものうち"));
});
</script>
```

`dicPath` is a URL here. The browser downloads 12 files, 14.8 MB in total. They are already gzipped, so the server does not need to compress them,
but it does no harm if it sends them with `Content-Encoding: gzip`.

## Choosing a dictionary

An analyzer is only as good as its dictionary. The bundled one, IPADIC, was made in 2007 and does not have words such as 令和.
[SudachiDict](https://github.com/WorksApplications/SudachiDict) is updated every few months.

| | IPADIC (default) | SudachiDict core |
|---|---|---|
| 令和 | 令 / 和 | 令和 |
| 外国人参政権 | 外国 / 人参 / 政権 | 外国 / 人 / 参政 / 権 |
| 障がい者 | 障 / が / い / 者 | 障がい / 者 |
| Reading of 10分 | (none) / フン | ジュッ / プン |
| Reading of お忙しい中 | オイソガシイ / チュウ | オ / イソガシイ / ナカ |
| Wrong word boundaries, per 1,000 words | 1.05 | **0.71** |
| Misread parts with kanji | 5.65% | **2.37%** |
| `pronunciation` (今日 → キョー) | yes | no |
| `normalized_form` (附属 → 付属) | no | yes |
| Units of words | one | three (`splitMode`) |
| Entries | 392,126 | 1.6 million |
| Download | included (14.8 MB) | 77 MB, or 202 MB after extraction |
| Loading | 0.15 s | about 1 s |
| Memory after loading | 142 MB | 206 MB |
| Speed | 1.1M chars/s | 0.8M chars/s |

See [Performance and accuracy](#performance-and-accuracy) for how these are measured.

- **Use IPADIC** if you need the same tokens as kuromoji.js, if you use values such as `サ変接続` in your code, or if the page has to load quickly in a browser.
- **Use SudachiDict** if you analyze modern text, if readings matter (furigana, text-to-speech, sorting), or if you make a search index
  which has to absorb variations of spelling.

**Values of parts of speech and conjugation are different** between them, since SudachiDict follows UniDic. Check your code before switching:

| Word | IPADIC | SudachiDict |
|---|---|---|
| 東京 | 名詞, 固有名詞, 地域, 一般 | 名詞, 固有名詞, 地名, 一般 |
| 勉強 | 名詞, サ変接続 | 名詞, 普通名詞, サ変可能 |
| 人 | 名詞, 一般 | 名詞, 普通名詞, 一般 |
| する | 動詞, 自立 (サ変・スル, 基本形) | 動詞, 非自立可能 (サ行変格, 連体形-一般) |
| です | 助動詞 (特殊・デス, 基本形) | 助動詞 (助動詞-デス, 終止形-一般) |
| 。 | 記号, 句点 | 補助記号, 句点 |

The values in parentheses are `conjugated_type` and `conjugated_form` in 東京で勉強する人です。

## SudachiDict

### Setup

SudachiDict is not included in this package, because it is large.

1. Download `sudachi-dictionary-*-core.zip` from [releases of SudachiDict](https://github.com/WorksApplications/SudachiDict/releases) (20261015 or later)
2. Extract `system_core.dic`
3. Pass its path to `sudachiDicPath`. No conversion is necessary, and `dicPath` is not used

```javascript
kuromoji.builder({ sudachiDicPath: "path/to/system_core.dic" }).build(function (err, tokenizer) {
    if (err) {
        throw err;
    }
    var tokens = tokenizer.tokenize("令和6年の外国人参政権");
    console.log(tokens.map(function (token) { return token.surface_form; }).join(" / "));
    // 令和 / 6 / 年 / の / 外国 / 人 / 参政 / 権
});
```

SudachiDict has three editions: small, core and full. The figures in this document are those of core.
The file may be gzipped, which is useful for browsers.

### Split modes

There is no single correct length of a word in Japanese. 外国人参政権 is one term, but a search for 参政権 should find it, too.
`splitMode` chooses the unit:

| | `"A"` (default) | `"B"` | `"C"` |
|---|---|---|---|
| Unit | short | middle | named entities and compound words |
| 東京都 | 東京 / 都 | 東京都 | 東京都 |
| 選挙管理委員会 | 選挙 / 管理 / 委員 / 会 | 選挙 / 管理 / 委員会 | 選挙管理委員会 |
| 外国人参政権 | 外国 / 人 / 参政 / 権 | 外国人 / 参政権 | 外国人参政権 |

A is good for search and statistics, and C for extracting terms. The best path is always found with the longest units,
and then split by the information in the dictionary, so A does not divide 外国人参政権 at a wrong place such as 外国 / 人参 / 政権.

```javascript
kuromoji.builder({ sudachiDicPath: "path/to/system_core.dic", splitMode: "C" })
```

### Normalized forms

`normalized_form` is the same for different spellings of a word. Use it as a key for search or counting:

| Text | `normalized_form` | |
|---|---|---|
| 附属 | 付属 | variant of kanji |
| 引越し | 引っ越し | okurigana |
| シュミレーション | シミュレーション | common mistake |
| 見れる | 見る | potential form |
| ＡＢＣ | ABC | width |
| １,２３４ | 1234 | number |
| 二十三万 | 230000 | number in kanji |

### Corrected readings

SudachiDict chooses a reading by the parts of speech of neighboring words, not by the words themselves.
That is not enough for words whose reading depends on what is next to them, so this package corrects some readings after the analysis.
Only `reading` is changed. Boundaries and the other properties are those of the dictionary.

| Kind | Example | Without correction | This package |
|---|---|---|---|
| Number and counter | 10分 | ジュウ / フン | ジュッ / プン |
| | 3本 | サン / ポン | サン / ボン |
| | 4時 | ヨン / ジ | ヨ / ジ |
| Day of the month | 2日 | ニ / ニチ | フツ / カ |
| | 27日に | ニジュウナナ / カ / ニ | ニジュウシチ / ニチ / ニ |
| Words around it | 何も | ナン / モ | ナニ / モ |
| | 今日中に | コンニチ / チュウ / ニ | キョウ / ジュウ / ニ |
| | その後 | ソノ / アト | ソノ / ゴ |
| Second part of a compound word | 予定通り | ヨテイ / トオリ | ヨテイ / ドオリ |
| | 旅行会社 | リョコウ / カイシャ | リョコウ / ガイシャ |
| Everyday reading | 私, 明日 | ワタクシ, アス | ワタシ, アシタ |

- Numbers are also read as a whole: 1,234 is センニヒャクサンジュウヨン, and 二〇二六 is ニセンニジュウロク
- A reading is changed only if a rule is sure about it. Otherwise that of the dictionary remains
- Rules for words around it are for 何, 何時, 今, 今日, 後, 他 and 中, and those for compound words are for 会社, 川, 通り, 人, 組 and 付け

### Differences from SudachiPy

Words are split in the same way as SudachiPy 0.7.0, except for the following:

- Readings in parentheses such as 徳島(とくしま) are not removed. They are tokens like the others
- Compatibility characters which become two or more characters by normalization, such as … and ㍿, are kept in one word
- Text longer than 4,096 characters is divided after a newline or 。 and analyzed in parts
- `reading` is corrected as above
- `word_id` is a serial number given by this package

## API

### kuromoji.builder(options)

| Option | Default | |
|---|---|---|
| `dicPath` | `"dict/"` | Directory of IPADIC. A path in Node.js, or a URL in browsers. A relative path is from the current directory, not from your script |
| `sudachiDicPath` | | Path or URL of a dictionary **file** of Sudachi. `dicPath` is ignored if this is given |
| `splitMode` | `"A"` | `"A"`, `"B"` or `"C"`. Only for SudachiDict. Any other value throws an error |

### builder.build(callback)

Loads the dictionary, and calls `callback(err, tokenizer)`. `tokenizer` is `undefined` if there is an error.

### tokenizer.tokenize(text)

Returns an array of tokens in order of position. All of the text is in the tokens, including spaces and newlines,
so joining every `surface_form` gives the original text. An empty string gives an empty array.

| Property | |
|---|---|
| `word_id` | ID of the word in the dictionary. It has a meaning only if `word_type` is `KNOWN` |
| `word_type` | `KNOWN` if the word is in the dictionary, otherwise `UNKNOWN` |
| `word_position` | Position in the text, from **1**. An emoji or a kanji of a surrogate pair counts as 1, so this is not an index of the string |
| `surface_form` | The word as it is in the text |
| `pos` | Part of speech |
| `pos_detail_1` to `pos_detail_3` | Details of the part of speech, or `*` |
| `conjugated_type` | Type of conjugation, or `*` |
| `conjugated_form` | Form of conjugation, or `*` |
| `basic_form` | Base form, such as 食べる for 食べ. `*` for unknown words with IPADIC |
| `reading` | Reading in katakana, as it is written in kana (は is ハ). `undefined` for unknown words |
| `pronunciation` | How it is pronounced (は is ワ, 今日 is キョー). `undefined` for unknown words. **IPADIC only** |
| `normalized_form` | [Normalized form](#normalized-forms). **SudachiDict only** |

## Recipes

These use a `tokenizer` made as above.

### Use a Promise

```javascript
function buildTokenizer(options) {
    return new Promise(function (resolve, reject) {
        kuromoji.builder(options).build(function (err, tokenizer) {
            if (err) {
                reject(err);
            } else {
                resolve(tokenizer);
            }
        });
    });
}
```

### Separate words by spaces

```javascript
function separate(text) {
    return tokenizer.tokenize(text).map(function (token) { return token.surface_form; }).join(" ");
}
separate("東京都に住んでいます");  // "東京 都 に 住ん で い ます"
```

### Get the reading of a sentence

`reading` is `undefined` for unknown words, so fall back to the surface form.

```javascript
function read(text) {
    return tokenizer.tokenize(text).map(function (token) { return token.reading || token.surface_form; }).join("");
}
read("今日は東京へ行きました");  // "キョウハトウキョウヘイキマシタ"
```

With SudachiDict, punctuation and spaces have the reading キゴウ. Use the surface form if `pos` is `補助記号` or `空白`.

### Extract keywords

```javascript
function getKeywords(text) {
    return tokenizer.tokenize(text).filter(function (token) {
        return token.pos === "名詞" || token.pos === "動詞" || token.pos === "形容詞";
    }).map(function (token) {
        return token.normalized_form || (token.basic_form === "*" ? token.surface_form : token.basic_form);
    });
}
getKeywords("美しい花を見た");  // [ "美しい", "花", "見る" ]
```

## How it works

### Finding the best split

Japanese has no spaces, so there are many ways to split a sentence. This is what the analyzer does, in the same way as MeCab:

1. **Look up words.** Every word of the dictionary which starts at each position is found. For 東京都, they are 東, 東京, 京, 京都 and 都.
   Characters which are not in the dictionary become unknown words by their type, such as a run of katakana
2. **Build a lattice.** The words are nodes of a graph from the beginning (BOS) to the end (EOS) of the sentence
3. **Add costs.** A word has a cost, which is lower if it is common. A pair of neighboring words also has a cost, which is lower if they are
   likely to be next to each other, such as a noun and a particle
4. **Choose the path with the lowest total.** The Viterbi algorithm keeps only the best path to each node, so it does not need to try every combination

These are the actual costs of IPADIC for 東京都, where connections and words are alternate:

```
BOS - 東京 - 都 - EOS     -310 + 3003 - 9617 + 9428 +   5  =  2509   <- chosen
BOS - 東 - 京都 - EOS     -283 + 6245 -  368 + 2135 - 770  =  6959
```

京都 (2135) is a cheaper word than 都 (9428), but the connection of a place name and the suffix 都 is so likely (-9617) that 東京 / 都 wins.

### Why it is fast

The algorithm is the same as the original. The difference is in how data is held:

1. **No objects for nodes.** The original makes an object for each node. This package writes them in typed arrays, which are reused for every sentence,
   so there is almost no garbage. The best previous node is settled as soon as a node is added, in a single scan from left to right
   ([LatticeDecoder.js](src/viterbi/LatticeDecoder.js), [ViterbiDecoder.js](src/viterbi/ViterbiDecoder.js))
2. **No conversion to UTF-8.** Words are in a trie of UTF-8 bytes. The bytes are computed from UTF-16 while walking on it,
   and the first character is looked up in a table ([PrefixMatcher.js](src/dict/PrefixMatcher.js))
3. **Data used together is placed together.** Words with the same surface form are next to each other in memory ([WordIndex.js](src/dict/WordIndex.js)),
   and the table of connection costs is transposed, so that the innermost loop reads one row
4. **Less to load.** Unused area of the dictionary files (40 MB after decompression) is removed. Files are decompressed at once in Node.js,
   and by `DecompressionStream` in browsers which have it

### How SudachiDict fits in memory

The file is 202 MB, and it would take more if it were parsed into objects. While it is loaded, it is compacted to 117 MB:

- **Share duplicates.** Many rows and columns of the table of connection costs are identical, and some are never used. Sharing them reduces it from 68 MB to 38 MB
  without any extra step to look up a cost ([ConnectionTable.js](src/sudachi/ConnectionTable.js))
- **Omit what can be derived.** The normalized form and the base form are not stored if they are the same as the word itself
- **Pack the rest.** The remaining details are variable-length integers in one array of bytes, which are parsed only for the words in the result

In Node.js, only the necessary parts of the file are read, so the peak is 250 MB of RSS.

### From a path to tokens with SudachiDict

1. **Normalize** the text by NFKC and lower case, keeping the original position of each character ([SudachiInput.js](src/sudachi/SudachiInput.js))
2. **Find the best path** in the same way as above ([SudachiDecoder.js](src/sudachi/SudachiDecoder.js))
3. **Rewrite the path**: join digits into a number and pieces of unknown katakana into a word, and split compound words by `splitMode` ([PathRewriter.js](src/sudachi/PathRewriter.js))
4. **Correct readings** by neighboring words ([correctReadings.js](src/sudachi/correctReadings.js))

## Performance and accuracy

### Speed and memory

IPADIC, compared with the original:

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
Memory in [Choosing a dictionary](#choosing-a-dictionary) was measured on Node.js 26, so it is slightly different from this table.

### Accuracy

Measured with [UD Japanese-GSD](https://github.com/UniversalDependencies/UD_Japanese-GSD), 7,970 sentences with correct words and readings:

| | IPADIC | SudachiDict without correction | SudachiDict |
|---|---|---|---|
| Wrong word boundaries, per 1,000 words | 1.05 | 0.71 | 0.71 |
| Misread parts with kanji | 5.65% | 3.29% | **2.37%** |

- **Wrong word boundaries** are tokens which cross a boundary of the correct words, such as 人参 in 外国 / 人参 / 政権.
  Splitting a word into smaller pieces is not counted, since units are different among dictionaries
- **Misread parts** are the shortest parts where boundaries agree with the correct ones. Differences in writing of long vowels are ignored
- Spaces are removed from the sentences beforehand
- The correct words are those of UniDic, which is slightly favorable to SudachiDict
- Rules of readings were made by looking at errors in the train part. In the dev and test parts, which were not looked at for the rules of 1.3.0,
  they reduced misread parts from 2.51% to 2.06%
- In another set of 1,463 conversational sentences, misread words with kanji are 2.14% with IPADIC and 0.77% with SudachiDict.
  This is slightly optimistic, since some rules were made by looking at them

## Differences from the original

- Text is not lost after consecutive emoji (surrogate pairs) such as `😀🍣東京`
- `word_position` is correct after an unknown word which ends with `、` or `。`, such as `／\、`
- Lone surrogates and NUL do not throw an error
- Tens of thousands of characters in the same class (Base64, for example) do not take quadratic time and memory
- `build()` does not pass a tokenizer to the callback on error

## Limitations

- **User dictionaries are not supported**, either of MeCab or of Sudachi
- **Some readings need the meaning of the sentence.** 1日 is イチニチ or ツイタチ, and 日本 is ニホン or ニッポン. This package gives one of them,
  which is not always what you want
- **IPADIC does not read numbers** in half-width digits. They are unknown words, and their `reading` is `undefined`
- **SudachiDict is heavy for browsers.** It works, but the core edition is a download of about 77 MB. Consider IPADIC or the small edition

## Troubleshooting

| Symptom | Cause and solution |
|---|---|
| `ENOENT ... base.dat.gz` in Node.js | `dicPath` is relative to the current directory. Make it absolute, for example `require("path").join(__dirname, "node_modules/kuromoji-optimized/dict")` |
| `Failed to load ... (404 Not Found)` in a browser | The files are not at the URL of `dicPath`. Open `<dicPath>/base.dat.gz` in the browser to check it |
| `Not a binary dictionary of Sudachi, or its format is not supported` | Pass `system_core.dic` itself, not the zip file. Old releases are in another format, so use 20261015 or later |
| `Cannot read properties of undefined (reading 'tokenize')` | `build()` failed. Check `err` in the callback |
| The dictionary is loaded each time and it is slow | Build a tokenizer once, and share it |
| Text after emoji is cut out at a wrong place | `word_position` counts characters, not UTF-16 code units. Use `Array.from(text)`, or add up `surface_form.length` |

## Development

```bash
npm test            # Unit tests, and comparison with the original kuromoji.js
npm run lint
npm run build       # Update build/kuromoji.js. Run this after changing src/
npm run benchmark
npm run build-dict  # Rebuild dict/ from mecab-ipadic. word_id will change
```

Set `SUDACHI_DIC` to the path of `system_core.dic` to compare tokens with SudachiPy in `npm test`, too. Otherwise those tests are skipped.

### Adding a reading

If SudachiDict reads something wrong, there are two places to look at. Write a failing test first, in the test file of the same name in `test/sudachi/`.

- **A number and its counter** (10分, 3本): add the counter to a table in [readCounter.js](src/sudachi/readCounter.js). Tables are divided by how sounds change.
  冊 is in the same table as 歳, since イッサツ and イッサイ change in the same way. Days are in [readDay.js](src/sudachi/readDay.js)
- **A word which depends on its neighbors** (何, 中): add a rule to `RULES` in [correctReadings.js](src/sudachi/correctReadings.js).
  A rule gets the words before and after it, and returns a reading, or `undefined` to leave it as it is

### Directories

```
build/        -- Bundle for browsers, made by npm run build
demo/         -- Demo application
dict/         -- Dictionary files of IPADIC (gzipped)
example/      -- Example for Node.js
scripts/      -- Dictionary builder
src/          -- Source code
  dict/       --   Dictionary of IPADIC, and its builder
  loader/     --   Loading files in Node.js and browsers
  sudachi/    --   All that is specific to SudachiDict
  viterbi/    --   Finding the best path
  util/       --   UTF-8 conversion and so on
test/         -- Unit tests, and comparison with the original and SudachiPy
```

Changes of each version are in [CHANGELOG.md](CHANGELOG.md).

## Original project

This is a fork of [kuromoji.js](https://github.com/takuyaa/kuromoji.js) by Takuya Asano,
which is a pure JavaScript porting of [Kuromoji](https://www.atilika.com/ja/kuromoji/) by Atilika.

## License

Apache License 2.0. See [LICENSE-2.0.txt](LICENSE-2.0.txt), and [NOTICE.md](NOTICE.md) for the dictionary and the parts ported from Sudachi.
