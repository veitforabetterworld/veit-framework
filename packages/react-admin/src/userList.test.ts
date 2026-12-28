import assert from 'node:assert/strict';
import { it } from 'node:test';
import { findUsers, userName, type VeitAdminUser } from './userList.ts';

const user = (over: Partial<VeitAdminUser>): VeitAdminUser => ({ id: '1', email: 'a@example.org', first_name: '', last_name: '', picture_url: null, is_admin: false, roles: [], sso: true, created_at: '', last_login_at: null, ...over });

it('findet Konten nach Name, Adresse und Rolle, Admins zuerst', () => {
  const list = [user({ id: '1', first_name: 'Zoe' }), user({ id: '2', first_name: 'Bert', email: 'b@example.org' }), user({ id: '3', first_name: 'Max', is_admin: true, roles: ['admin'] })];
  const ids = (query: string) => findUsers(list, query).map(({ id }) => id);
  assert.deepEqual(ids(''), ['3', '2', '1']);
  assert.deepEqual(ids(' BERT '), ['2']);
  assert.deepEqual(ids('admin'), ['3']);
  assert.equal(userName(user({})), 'a@example.org');
});
