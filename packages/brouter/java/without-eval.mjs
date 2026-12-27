/**
 * Die Laufzeit von TeaVM erzeugt Hilfsfunktionen mit `new Function`; das verbietet eine Content-Security-Policy ohne
 * `unsafe-eval`. Hier läuft sie einmal, jede Funktion wird aufgezeichnet und als normaler Code ausgegeben.
 *
 *   node without-eval.mjs <wasm-gc-module-runtime.js> <router.wasm> <Testdaten> <Profile> <Ausgabe>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [runtimePath, wasmPath, testData, profiles, outPath] = process.argv.slice(2);
const source = readFileSync(runtimePath, 'utf8').replaceAll('new Function(', 'compiled(');

const recorded = new Map();
globalThis.compiled = (...parts) => {
  const args = parts.map(String);
  const body = args.pop().replaceAll('new Function(', 'compiled(');
  recorded.set([...args, body].join('\u0000'), { args, body });
  return new Function(...args, body);
};
const runtime = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const { exports: engine } = await runtime.load(readFileSync(wasmPath));
const open = (path) => {
  try {
    const data = readFileSync(path.startsWith('profiles/') ? join(profiles, path.slice(9)) : join(testData, path));
    return {
      size: data.length,
      read(target, position) {
        target.set(new Int8Array(data.buffer, data.byteOffset + position, target.length));
        return target.length;
      },
    };
  } catch {
    return null;
  }
};
engine.init(open);
// Beide Wege durchlaufen: Treffer und Fehler, damit alle Hilfsfunktionen vorkommen.
for (const profile of ['car-vario', 'trekking', 'hiking-mountain']) {
  const route = engine.route(profile, Float64Array.of(8.697, 50.01, 8.72, 50.0), 64);
  if (route.startsWith('ERR')) throw new Error(route);
}
for (const points of [[8.697, 50.01, 30, 10], [8.697, 50.01, 8.72, 49.2]]) {
  if (!engine.route('car-vario', Float64Array.from(points), 64).startsWith('ERR')) throw new Error('Fehlerfall erwartet');
}

const entries = [...recorded].map(([key, { args, body }]) => `  [${JSON.stringify(key)}, function (${args.join(', ')}) {${body}\n}],`);
writeFileSync(
  outPath,
  `// Erzeugt von java/build.sh aus der Laufzeit von TeaVM (Apache-2.0), nicht von Hand ändern.
const functions = new Map([
${entries.join('\n')}
]);
function compiled(...parts) {
  const body = String(parts.pop()).replaceAll('new Function(', 'compiled(');
  const found = functions.get([...parts, body].join('\\u0000'));
  if (!found) throw new Error('brouter: Hilfsfunktion fehlt, assets mit java/build.sh neu bauen');
  return found;
}
${source}`,
);
console.log(`${recorded.size} Funktionen`);
