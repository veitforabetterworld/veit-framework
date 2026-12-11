import assert from 'node:assert/strict';
import { test } from 'node:test';

// Node lädt die Quelle direkt (Type Stripping), daher mit Endung .ts.
import {
  resolveVeitContainerStage,
  VEIT_CONTAINER_STAGE_HYSTERESIS_PX,
  VEIT_CONTAINER_STAGE_MEDIUM_PX,
  VEIT_CONTAINER_STAGE_WIDE_PX,
  veitStageAtLeast,
  veitWidthAtLeast,
} from './veitContainerStage.ts';

test('Grenzen: kompakt < 700 ≤ mittel < 1100 ≤ breit, 8 px Hysterese', () => {
  assert.equal(VEIT_CONTAINER_STAGE_MEDIUM_PX, 700);
  assert.equal(VEIT_CONTAINER_STAGE_WIDE_PX, 1100);
  assert.equal(VEIT_CONTAINER_STAGE_HYSTERESIS_PX, 8);
});

test('ohne Vorgänger: Stufe allein aus der Breite', () => {
  assert.equal(resolveVeitContainerStage(0), 'compact');
  assert.equal(resolveVeitContainerStage(375), 'compact');
  assert.equal(resolveVeitContainerStage(699.5), 'compact');
  assert.equal(resolveVeitContainerStage(700), 'medium');
  assert.equal(resolveVeitContainerStage(1099), 'medium');
  assert.equal(resolveVeitContainerStage(1100), 'wide');
  assert.equal(resolveVeitContainerStage(1920), 'wide');
});

test('aufwärts genau an der Grenze, auch über zwei Stufen', () => {
  assert.equal(resolveVeitContainerStage(699, 'compact'), 'compact');
  assert.equal(resolveVeitContainerStage(700, 'compact'), 'medium');
  assert.equal(resolveVeitContainerStage(1100, 'medium'), 'wide');
  assert.equal(resolveVeitContainerStage(1200, 'compact'), 'wide');
});

test('abwärts erst mehr als 8 px unter der Grenze (kein Flackern durch Scrollbalken)', () => {
  assert.equal(resolveVeitContainerStage(695, 'medium'), 'medium');
  assert.equal(resolveVeitContainerStage(692, 'medium'), 'medium');
  assert.equal(resolveVeitContainerStage(691.9, 'medium'), 'compact');
  assert.equal(resolveVeitContainerStage(1093, 'wide'), 'wide');
  assert.equal(resolveVeitContainerStage(1091, 'wide'), 'medium');
});

test('großer Sprung abwärts landet in der richtigen Stufe', () => {
  assert.equal(resolveVeitContainerStage(400, 'wide'), 'compact');
  // knapp unter 700 aus „breit“: mittel wird gehalten (Hysterese an der unteren Grenze)
  assert.equal(resolveVeitContainerStage(695, 'wide'), 'medium');
});

test('Vergleich „mindestens“', () => {
  assert.equal(veitStageAtLeast('wide', 'medium'), true);
  assert.equal(veitStageAtLeast('medium', 'medium'), true);
  assert.equal(veitStageAtLeast('compact', 'medium'), false);
});

test('veitWidthAtLeast: Einzelgrenze mit derselben Hysterese wie die Stufen', () => {
  assert.equal(veitWidthAtLeast(419, 420), false);
  assert.equal(veitWidthAtLeast(420, 420), true);
  assert.equal(veitWidthAtLeast(419, 420, false), false);
  assert.equal(veitWidthAtLeast(413, 420, true), true);
  assert.equal(veitWidthAtLeast(412, 420, true), true);
  assert.equal(veitWidthAtLeast(411.9, 420, true), false);
  assert.equal(veitWidthAtLeast(900, 900, null), true);
});

test('@veit/react-dialog: Popover wird unter derselben Grenze zum Sheet (eigene Konstante, kein Paket-Kreis)', async () => {
  const dialog = await import('../../react-dialog/src/anchoredPosition.ts');
  assert.equal(dialog.VEIT_ANCHORED_SHEET_BELOW_PX, VEIT_CONTAINER_STAGE_MEDIUM_PX);
  assert.equal(dialog.VEIT_ANCHORED_SHEET_HYSTERESIS_PX, VEIT_CONTAINER_STAGE_HYSTERESIS_PX);
});

test('@veit/react-dialog: VeitDialog variant="responsive" ist unter derselben Grenze ein Sheet (kein Paket-Kreis)', async () => {
  const dialog = await import('../../react-dialog/src/anchoredPosition.ts');
  assert.equal(dialog.VEIT_DIALOG_SHEET_BELOW_PX, VEIT_CONTAINER_STAGE_MEDIUM_PX);
  assert.equal(dialog.veitAnchoredAsSheet(VEIT_CONTAINER_STAGE_MEDIUM_PX - 1), true);
  assert.equal(dialog.veitAnchoredAsSheet(VEIT_CONTAINER_STAGE_MEDIUM_PX), false);
});
