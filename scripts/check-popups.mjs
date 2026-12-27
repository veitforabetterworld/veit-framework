#!/usr/bin/env node
/**
 * Alles, was sich über die Seite legt, hängt am Browser-Verlauf: Zurück schließt es. `VeitPopup`, `VeitConfirm` und
 * `VeitPicker` bringen das mit; Eigenbau (Vollbild, Bildansicht) braucht `useVeitPopupHistory` in derselben Datei.
 *   --src <dir>     Wurzel, wiederholbar. Default: src (relativ zum Arbeitsverzeichnis)
 *   --allow <datei> Ende eines Pfads, der nichts zum Schließen zeigt (z. B. eine Ladeanzeige oder das Seitengerüst), wiederholbar.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const roots = [];
const allowed = [];
for (let i = 2; i < process.argv.length; i += 2) {
  const [flag, value] = process.argv.slice(i, i + 2);
  if (value === undefined || !["--src", "--allow"].includes(flag)) {
    console.error(`check-popups: unbekannte Option oder fehlender Wert: ${flag}`);
    process.exit(1);
  }
  if (flag === "--src") roots.push(resolve(value));
  else allowed.push(value);
}
if (roots.length === 0) roots.push(resolve("src"));

// Ein `[` davor ist ein CSS-Selektor, der ein Popup nur sucht.
const OVERLAY = /(?<!\[)role=["']dialog["']|(?<!\[)aria-modal|showModal\(|\bfixed inset-0\b/;
const NATIVE = /(?<![\w.])(?:window\.)?(confirm|alert|prompt)\(\s*(?:["'`]|t\()/g;
const errors = [];

function check(path, rel) {
  const text = readFileSync(path, "utf8");
  if (/from ["']@radix-ui\/react-(dialog|alert-dialog)["']/.test(text)) {
    errors.push(`${rel}: Radix-Dialog direkt, nimm VeitPopup aus @veit/react-dialog`);
  }
  for (const [, name] of text.matchAll(NATIVE)) errors.push(`${rel}: ${name}(), nimm VeitConfirm`);
  if (OVERLAY.test(text) && !text.includes("useVeitPopupHistory")) {
    errors.push(`${rel}: Überlagerung ohne Browser-Zurück, nimm VeitPopup oder useVeitPopupHistory`);
  }
}

function walk(root, dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== "node_modules" && !name.startsWith(".")) walk(root, path);
    } else if (name.endsWith(".tsx")) {
      const rel = relative(root, path).replaceAll("\\", "/");
      if (!allowed.some((end) => rel.endsWith(end))) check(path, rel);
    }
  }
}

for (const root of roots) walk(root, root);
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
