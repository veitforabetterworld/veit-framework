import assert from 'node:assert/strict';
import { it } from 'node:test';
import { addTag, editTag, placeTag, removeTag, sameTags, tagBranch } from './draft.ts';

const tag = (id: number, parent_id: number | null, sort_order: number) => ({ id, field_id: 1, parent_id, name: `t${id}`, sort_order, hex_color: '#112233' });
const rows = [tag(1, null, 0), tag(2, 1, 0), tag(3, 2, 0), tag(4, null, 5)];

it('legt an, hängt um und löscht samt Unterpunkten', () => {
  const added = addTag(addTag(rows, 1, { name: ' neu ', hex_color: '#000000', parent_id: null }), 1, { name: 'x', hex_color: '#000000', parent_id: 1 });
  assert.deepEqual(added.slice(4).map(({ id, name, parent_id, sort_order }) => [id, name, parent_id, sort_order]), [[-1, 'neu', null, 6], [-2, 'x', 1, 1]]);
  assert.equal(editTag(rows, 4, { name: 'y', hex_color: '#000000', parent_id: 1 })[3]!.sort_order, 1);
  assert.deepEqual([...tagBranch(rows, 1)], [1, 2, 3]);
  assert.deepEqual(removeTag(rows, 2).map(({ id }) => id), [1, 4]);
});

it('übernimmt die Reihenfolge nach dem Verschieben', () => {
  const next = placeTag(rows, 4, 1, [4, 2]);
  assert.deepEqual(next.map(({ id, parent_id, sort_order }) => [id, parent_id, sort_order]), [[1, null, 0], [2, 1, 1], [3, 2, 0], [4, 1, 0]]);
  assert.equal(sameTags(rows, next), false);
  assert.equal(sameTags(rows, [...rows].reverse()), true);
});
