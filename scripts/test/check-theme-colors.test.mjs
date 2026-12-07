import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { checkBrandTokens, contrast, findColorLiterals, parseColor } from '../check-theme-colors.mjs';

const script = path.join(import.meta.dirname, '..', 'no-custom-css.mjs');

describe('parseColor/contrast', () => {
  it('liest hex, rgb und hsl', () => {
    assert.deepEqual(parseColor('#fff'), [255, 255, 255, 1]);
    assert.deepEqual(parseColor('#00000080').slice(0, 3), [0, 0, 0]);
    assert.deepEqual(parseColor('rgba(255, 0, 0, 0.5)'), [255, 0, 0, 0.5]);
    assert.deepEqual(parseColor('rgb(0 0 255 / 50%)'), [0, 0, 255, 0.5]);
    assert.deepEqual(parseColor('hsl(0, 0%, 100%)').map(Math.round), [255, 255, 255, 1]);
    assert.equal(parseColor('color-mix(in srgb, red, blue)'), null);
    assert.equal(Math.round(contrast([0, 0, 0], [255, 255, 255])), 21);
  });
});

describe('checkBrandTokens', () => {
  it('meldet eine Fläche, die im hellen Modus dunkel bleibt', () => {
    const css = [
      ':root {',
      '  --background: #121110;',
      '  --stage: #0c0b0a;',
      '}',
      '[data-theme="light"] {',
      '  --background: #f5f1ea;',
      '  --stage: #171513;',
      '}',
    ].join('\n');
    const findings = checkBrandTokens(css, 'brand.css');
    assert.equal(findings.length, 1);
    assert.match(findings[0], /^brand\.css:7: Fläche --stage ist im hellen Modus dunkel/);
  });

  it('meldet eine Fläche, die der helle Block gar nicht überschreibt', () => {
    const css = ':root { --map-surface: #111; }\n[data-theme="light"] { --background: #fff; }\n';
    assert.deepEqual(checkBrandTokens(css).map((f) => f.split(': ')[0]), ['brand.css:1']);
  });

  it('lässt helle Flächen und Markenfarben ohne Flächennamen durch', () => {
    const css = [
      ':root { --stage: #0c0b0a; --stage-text: #f6efe4; --shop-edeka: #0051a2; --shop-edeka-foreground: #ffffff; }',
      '[data-theme="light"] { --stage: #e9e3d8; --stage-text: #25211c; --shop-edeka: #0051a2; --shop-edeka-foreground: #ffffff; }',
    ].join('\n');
    assert.deepEqual(checkBrandTokens(css), []);
  });

  it('meldet Paare unter 4,5:1 je Modus, auch -text auf Flächen', () => {
    const css = [
      ':root {',
      '  --shop-lidl: #ffd500;',
      '  --shop-lidl-foreground: #ffffff;',
      '  --stage: #111111;',
      '  --stage-text: #f6efe4;',
      '}',
      '[data-theme="light"] {',
      '  --shop-lidl: #ffd500;',
      '  --shop-lidl-foreground: #004f9e;',
      '  --stage: #eeeeee;',
      '  --stage-text: rgba(0, 0, 0, 0.3);',
      '}',
    ].join('\n');
    const findings = checkBrandTokens(css);
    assert.equal(findings.length, 2);
    assert.match(findings[0], /^brand\.css:3: --shop-lidl-foreground auf --shop-lidl hat im dunklen Modus nur/);
    assert.match(findings[1], /^brand\.css:11: --stage-text auf --stage hat im hellen Modus nur/);
  });

  it('löst var() auf und misst --warning als Tönung über --background', () => {
    const css = [
      ':root { --background: #121110; --card: var(--background); --card-foreground: var(--fg); --fg: #222; --warning: #e0a43a; --warning-foreground: #f6d28f; }',
      '[data-theme="light"] { --background: #fff; --fg: #111; --warning: #b7791f; --warning-foreground: #7a4d0c; }',
    ].join('\n');
    const findings = checkBrandTokens(css);
    // --card folgt im hellen Modus --background (#fff) und ist dort hell; --warning-foreground passt als Tönung.
    assert.deepEqual(findings.map((f) => f.replace(/ nur .*/, '')), ['brand.css:1: --card-foreground auf --card hat im dunklen Modus']);
  });

  it('übergeht Tokens mit theme-color-ignore in derselben Zeile oder davor', () => {
    const css = [
      ':root { --stage: #0c0b0a; }',
      '[data-theme="light"] {',
      '  --stage: #171513; /* theme-color-ignore: Fotobühne bleibt dunkel */',
      '  /* theme-color-ignore: Logo-Farben vorgegeben */',
      '  --logo-foreground: #ffffff;',
      '  --logo: #ffd500;',
      '}',
    ].join('\n');
    assert.deepEqual(checkBrandTokens(css), []);
  });
});

describe('findColorLiterals', () => {
  it('meldet Hex, rgb und hsl in Strings und 0x an Farbstellen', () => {
    const tsx = [
      'const ACCENT = "#3b82f6";',
      'export function Stage() {',
      '  return (',
      '    <Canvas>',
      '      <color attach="background" args={["#0b0a09"]} />',
      "      <mesh material-color={`rgba(0, 0, 0, ${a})`} />",
      "      <meshBasicMaterial color={'hsl(30 50% 50%)'} />",
      '      <meshBasicMaterial color={0xff8800} />',
      '    </Canvas>',
      '  );',
      '}',
      'const c = new Color(0x112233);',
    ].join('\n');
    assert.deepEqual(findColorLiterals(tsx, 'Stage.tsx').map((f) => f.split(' (')[0].replace(': Farbwert im Code', '')), [
      'Stage.tsx:1',
      'Stage.tsx:5',
      'Stage.tsx:6',
      'Stage.tsx:7',
      'Stage.tsx:8',
      'Stage.tsx:12',
    ]);
  });

  it('übergeht Marken, Kommentare, Anker und Nicht-Farben', () => {
    const tsx = [
      '// Farbe war früher #0b0a09',
      '/* rgb(1, 2, 3) */',
      'const wood = "#b98a5a"; // theme-color-ignore: Holzmaterial, unabhängig vom Theme',
      '{/* theme-color-ignore: Messing */}',
      '<meshStandardMaterial color="#c9a227" />',
      '<a href="#faced">x</a>',
      '<a href="/doc#abc">x</a>',
      'const id = "item-#123";',
      'const entity = "&#123;";',
      'const flags = 0xff00ff;',
      'const cls = "bg-stage text-stage-text";',
    ].join('\n');
    assert.deepEqual(findColorLiterals(tsx, 'X.tsx'), []);
  });
});

describe('no-custom-css.mjs', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'veit-theme-colors-'));
  after(() => rmSync(root, { recursive: true, force: true }));

  it('meldet dunkle Bühne im hellen Modus und Farbliterale im Code', () => {
    const write = (file, content) => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), content);
    };
    write(
      'tailwind.css',
      '@import "tailwindcss";\n@source "./**/*.{tsx,ts}";\n@import "@veit/react-controls/theme.css";\n@import "./brand.css";\n',
    );
    write('brand.css', ':root { --stage: #0c0b0a; }\n[data-theme="light"] { --stage: #171513; }\n');
    write('features/viewer/Viewer.tsx', 'export const V = () => <color attach="background" args={["#0b0a09"]} />;\n');
    write('features/viewer/Viewer.test.tsx', 'const c = "#000000";\n');
    const result = spawnSync(
      process.execPath,
      [script, root, '--allow-css', 'brand.css', '--allow-import', '@import "./brand.css";', '--source', './**/*.{tsx,ts}'],
      { encoding: 'utf8' },
    );
    assert.equal(result.status, 1);
    const lines = result.stderr.trim().split('\n');
    assert.equal(lines.length, 2, result.stderr);
    assert.match(result.stderr, /brand\.css:2: Fläche --stage ist im hellen Modus dunkel/);
    assert.match(result.stderr, /features\/viewer\/Viewer\.tsx:1: Farbwert im Code \(#0b0a09\)/);
  });
});
