import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergedParams, pageEntry, parentPath, samePage } from './pages.js';

const Page = () => null;
const pages = { '/': Page, '/maps': Page, '/maps/:id': Page, '/admin/users': Page };

test('parentPath: nächste vorhandene Seite darüber', () => {
  assert.equal(parentPath(pages, '/maps/3?element=5'), '/maps');
  assert.equal(parentPath(pages, '/maps'), '/');
  assert.equal(parentPath(pages, '/admin/users'), '/');
  assert.equal(parentPath(pages, '/'), '/');
  assert.equal(parentPath({ '/a/:id': Page, '/a/:id/edit': Page }, '/a/3/edit'), '/a/3');
});

test('samePage: Adresse zählt, der Teil hinter ? nicht', () => {
  assert.equal(samePage({ name: '/maps/:id', params: { id: '3', element: '5' } }, { name: '/maps/:id', params: { id: '3' } }), true);
  assert.equal(samePage({ name: '/maps/:id', params: { id: '3' } }, { name: '/maps/:id', params: { id: '4' } }), false);
  assert.equal(samePage({ name: '/' }, { name: '/maps' }), false);
});

test('mergedParams entfernt, was nicht mehr in der Adresse steht', () => {
  assert.deepEqual(mergedParams({ id: '3', element: '5' }, { id: '3' }), { id: '3', element: undefined });
  assert.deepEqual(mergedParams(undefined, { id: '3' }), { id: '3' });
});

test('pageEntry nimmt Komponenten, auch lazy(), und Einträge', () => {
  assert.equal(pageEntry(Page).page, Page);
  const lazy = { $$typeof: Symbol('react.lazy') } as unknown as typeof Page;
  assert.equal(pageEntry(lazy).page, lazy);
  assert.equal(pageEntry({ page: Page, signedIn: true }).signedIn, true);
});
