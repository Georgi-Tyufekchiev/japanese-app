#!/usr/bin/env bash
# Every check a change must pass, in one command: KanjiApp tests, type-check and lint, then Onigi Reader's.
# Runs from a fresh clone on Ubuntu: it installs packages when they are missing and needs no services (the databases
# are files; assets/dict.db is committed). CI runs it on every PR, and the cloud Stop hook (.claude/hooks/on-stop.sh)
# runs it before a session may stop. The reader build is slower and runs only in CI (.github/workflows/checks.yml).
set -euo pipefail
cd "$(dirname "$0")/.."

step() { printf '\n== %s\n' "$*"; }

if [ ! -d node_modules ]; then step "Install (KanjiApp)"; npm ci --no-audit --no-fund; fi
if [ ! -d reader/node_modules ]; then step "Install (reader)"; npm --prefix reader ci --no-audit --no-fund; fi

step "Bundled dictionary is committed"
test -s assets/dict.db && test -s assets/dict-version.json

step "KanjiApp tests"
npx jest --ci

step "KanjiApp type-check"
npx tsc --noEmit

step "KanjiApp lint"
npx expo lint --max-warnings 0

# The reader's tests and type-check import generated theme CSS (gitignored); write it first.
step "Reader theme CSS"
npm --prefix reader run --silent theme

step "Reader tests"
npm --prefix reader run test

step "Reader type-check"
npm --prefix reader run typecheck

step "Reader lint"
npm --prefix reader run lint

printf '\nAll checks passed\n'
