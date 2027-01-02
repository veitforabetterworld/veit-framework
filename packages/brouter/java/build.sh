#!/bin/bash
# Baut assets/ neu: router.wasm (Browser, Node), brouter-core.jar (Android), Laufzeit und Profile.
# Braucht JDK 17+ und Gradle 8. BRouter wird auf einen festen Stand geholt und mit patch/teavm.patch angepasst.
set -euo pipefail
cd "$(dirname "$0")"
REV=a53f122809b0db9ed0fae0487c1b4219b4f1886c
SRC=build/brouter
if [ "$(git -C "$SRC" rev-parse HEAD 2>/dev/null || true)" != "$REV" ]; then
  mkdir -p "$SRC"
  git -C "$SRC" init -q
  git -C "$SRC" fetch -q --depth 1 https://github.com/abrensch/brouter.git "$REV"
  git -C "$SRC" checkout -q --detach FETCH_HEAD
fi
git -C "$SRC" checkout -q -- .
git -C "$SRC" apply "$PWD/patch/teavm.patch"
gradle -q jar generateWasmGC
OUT=../assets
mkdir -p "$OUT/profiles"
cp build/generated/teavm/wasm-gc/router.wasm build/libs/brouter-core.jar "$OUT/"
JAR=$(find "${GRADLE_USER_HOME:-$HOME/.gradle}" -name 'teavm-core-0.14.1.jar' | head -1)
unzip -p "$JAR" org/teavm/backend/wasm/wasm-gc-module-runtime.js > build/runtime.js
cp "$SRC/LICENSE" "$OUT/LICENSE-brouter"
for f in lookups.dat car-vario.brf trekking.brf hiking-mountain.brf; do cp "$SRC/misc/profiles2/$f" "$OUT/profiles/"; done
# Zielgeschwindigkeit: mit den 90 km/h von BRouter dauern Autofahrten viel zu lange (README).
sed -i 's/^\(assign vmax  *= \)90 /\1120/' "$OUT/profiles/car-vario.brf"
# --liftoff-only: siehe src/node.ts
node --liftoff-only without-eval.mjs build/runtime.js "$OUT/router.wasm" ../test-data "$OUT/profiles" "$OUT/wasm-runtime.js"
ls -la "$OUT"
