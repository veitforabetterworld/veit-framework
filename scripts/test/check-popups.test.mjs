import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../check-popups.mjs', import.meta.url));

/** Prüft einen Ordner mit genau dieser Datei und gibt die Meldungen zurück ('' = in Ordnung). */
function check(source, ...args) {
  const dir = mkdtempSync(join(tmpdir(), 'check-popups-'));
  try {
    writeFileSync(join(dir, 'View.tsx'), source);
    return spawnSync(process.execPath, [script, '--src', dir, ...args], { encoding: 'utf8' }).stderr;
  } finally {
    rmSync(dir, { recursive: true });
  }
}

describe('check-popups', () => {
  it('meldet Überlagerungen, die Zurück nicht schließt', () => {
    assert.match(check('<div className="fixed inset-0 bg-black" />'), /ohne Browser-Zurück/);
    assert.match(check('<div role="dialog" aria-modal="true" />'), /ohne Browser-Zurück/);
    assert.equal(check('useVeitPopupHistory(open, onClose); <div className="fixed inset-0" />'), '');
  });

  it('meldet Rückfragen des Browsers und Radix-Dialoge', () => {
    assert.match(check("if (confirm(t('delete'))) remove();"), /nimm VeitConfirm/);
    assert.match(check("import * as D from '@radix-ui/react-dialog';"), /nimm VeitPopup/);
    assert.equal(check('toast.alert("x"); props.confirm("y");'), '');
  });

  it('lässt Selektoren und erlaubte Dateien zu', () => {
    assert.equal(check(`document.querySelector('[role="dialog"]'); document.querySelector('[aria-modal="true"]');`), '');
    assert.equal(check('<div className="fixed inset-0" />', '--allow', 'View.tsx'), '');
  });
});
