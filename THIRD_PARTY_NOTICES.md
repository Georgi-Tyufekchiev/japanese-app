# Third-party notices

KanjiApp's own code is licensed under the GNU General Public License v3.0 or later (see [LICENSE](LICENSE)).
The dictionary data, images and libraries it uses come from other projects and keep their own licences,
listed here.

## The bundled dictionary (`assets/dict.db`)

`assets/dict.db` is built by `npm run db:build` (`scripts/seed-kanji.js`) from the sources below. Because several
of them are share-alike, **the built database is distributed under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)**, not under the GPL. If you redistribute it or
a database derived from it, keep these attributions and the share-alike licence.

| Source | What it gives the app | Copyright / licence |
|---|---|---|
| [JMdict](https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project) | Words, readings, senses | © Electronic Dictionary Research and Development Group (EDRDG), [CC BY-SA 4.0](https://www.edrdg.org/edrdg/licence.html) |
| [KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project) | Kanji readings, meanings, stroke counts, grades | © EDRDG, [CC BY-SA 4.0](https://www.edrdg.org/edrdg/licence.html) |
| [Tatoeba](https://tatoeba.org) | Example sentences and their English, reviews and tags used to choose them | Sentences by Tatoeba contributors; each sentence's author is on its page, `https://tatoeba.org/sentences/show/<id>`; [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/) |
| [Tanaka Corpus](https://www.edrdg.org/wiki/index.php/Tanaka_Corpus) | Word usage counts, word pairs (the index; its sentences are stored from Tatoeba's current text) | Compiled by Yasuhito Tanaka, maintained by the [Tatoeba](https://tatoeba.org) project, distributed by EDRDG; CC BY 2.0 FR |
| [KanjiVG](https://kanjivg.tagaini.net) | Stroke paths, stroke order, components | © Ulrich Apel, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |
| [JmdictFurigana](https://github.com/Doublevil/JmdictFurigana) | Furigana segments for words | Doublevil, CC BY-SA 4.0 (derived from JMdict) |
| [kanji-data](https://github.com/davidluzgouveia/kanji-data) | JLPT levels of kanji | David Gouveia, MIT; JLPT levels from Jonathan Waller's [JLPT resources](http://www.tanos.co.uk/jlpt/), CC BY |
| [JLPT Resources](https://www.tanos.co.uk/jlpt/) (archived copy, 2021) | JLPT levels of words (unofficial estimates) | © Jonathan Waller, Creative Commons BY |
| [Japanese WordNet](https://bond-lab.github.io/wnja/) | Synonyms and antonyms | © NICT, [Japanese WordNet licence](https://bond-lab.github.io/wnja/eng/license.html) |
| [CILI](https://github.com/globalwordnet/cili) | Links WordNet meanings to English | Global WordNet Association, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| [Kanjium](https://github.com/mifunetoshiro/kanjium) | Pitch accent | mifunetoshiro, CC BY-SA 4.0 |
| [UnicodeData.txt](https://www.unicode.org/ucd/) | Kangxi radical names | © Unicode, Inc., [Unicode License v3](https://www.unicode.org/license.txt) |

## Onigi Reader's build data (not in this repository)

`npm run reader:build` bundles two more databases built on your own machine from the sources below (`npm run
parser:build`, `npm run names:build`; cached in `.etl-cache/`, never committed). A Reader build you share carries
them, so keep these attributions with it.

| Source | What it gives the Reader | Copyright / licence |
|---|---|---|
| [UniDic](https://clrd.ninjal.ac.jp/unidic/) | The morphological dictionary in `morph.db` | © National Institute for Japanese Language and Linguistics (NINJAL); BSD 3-clause (also offered under GPL v2.0 and LGPL v2.1) |
| [UD Japanese-GSD](https://github.com/UniversalDependencies/UD_Japanese-GSD) | Training data for the phrase-structure weights in `morph.db` | Universal Dependencies contributors, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| [JMnedict](https://www.edrdg.org/enamdict/enamdict_doc.html) | People's and place names in `names.db` | © EDRDG, [CC BY-SA 4.0](https://www.edrdg.org/edrdg/licence.html) |

## Reference material (not distributed)

These are used as references for the grammar notes. Nothing from them is included in the app or in this
repository: the notes are paraphrased in our own words, and no files of them are distributed.

- **Irodori: Japanese for Life in Japan** ([grammar notes](https://www.irodori.jpf.go.jp/en/)), a free course
  from The Japan Foundation. © The Japan Foundation. Used as a reference; paraphrased, never included; no files of it
  are distributed.
- **Minna no Nihongo** (© 3A Corporation). The learner's own course notes follow it; used as a reference;
  paraphrased, never included; no files of it are distributed. The course lists (`utils/coursePresets.ts`,
  `docs/vocabulary/`) name which dictionary words each lesson introduces; their readings and English come from JMdict.

## Images

- **Utagawa Hiroshige, _The Fifty-three Stations of the Tōkaidō_ (Hōeidō edition)**, `assets/prints/tokaido/`:
  public domain. Scans from the National Diet Library Digital Collections via Wikimedia Commons; each file's
  source page and credit are in [`assets/prints/tokaido/sources.json`](assets/prints/tokaido/sources.json).

## Libraries

The npm packages in `package.json` (Expo, React Native, react-native-svg, ts-fsrs, zustand, lucide and others) are
used under their own licences, mostly MIT; see each package in `node_modules/`. They are not copied into this
repository.

## Fonts

The app uses the system fonts of iOS (Hiragino Mincho ProN, Hiragino Sans, SF Pro). No font files are bundled.
