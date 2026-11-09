"""MeCab as an oracle for utils/parse/lattice.ts (docs/breakdown.md 6.3).

Usage (from the repo root):
  .etl-cache/parser/venv/Scripts/python -I scripts/parser/oracle.py <conllu> <out.json>

Reads the sentences of a GSD file (the gold tokens joined are the text), tokenizes each with fugashi + unidic-lite
(compiled UniDic 2.1.2) and writes [[surface, ...], ...]. The Jest check compares our lattice with it token for token.
unidic-lite differs from the 2.1.2 source we load in a few documented edits (Reiwa entries added, single-character
numbers and letters removed, unk.def changed), so a handful of differences is expected.
"""
import json
import sys

import fugashi


def sentences(path):
    tokens = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.rstrip("\n")
            if not line:
                if tokens:
                    yield "".join(tokens)
                tokens = []
            elif not line.startswith("#"):
                cols = line.split("\t")
                if cols[0].isdigit():
                    tokens.append(cols[1])
    if tokens:
        yield "".join(tokens)


def main():
    tagger = fugashi.Tagger()
    out = [[w.surface for w in tagger(text)] for text in sentences(sys.argv[1])]
    with open(sys.argv[2], "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False)
    print(f"{len(out)} sentences")


main()
