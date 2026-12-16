import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { casingCollisions } from '../check-file-name-casing.mjs';

describe('check-file-name-casing', () => {
  it('meldet Komponente und Logik, die sich nur in der Schreibweise unterscheiden', () => {
    assert.deepEqual(casingCollisions(['src/VeitGrid.tsx', 'src/veitGrid.ts', 'src/veitGrid.test.ts']), [['src/VeitGrid.tsx', 'src/veitGrid.ts']]);
    assert.deepEqual(casingCollisions(['Readme.md', 'README.md']), [['README.md', 'Readme.md']]);
  });

  it('lässt gleiche Schreibweise mit anderer Endung und andere Ordner zu', () => {
    assert.deepEqual(casingCollisions(['src/VeitGrid.tsx', 'src/veitGridLogic.ts', 'src/VeitGrid.css', 'a/x.service', 'a/x.timer', 'b/X.ts', 'c/x.ts']), []);
  });
});
