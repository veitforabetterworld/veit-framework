import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { VeitGroupsClient } from './client.js';
import { veitApplyGroupsWebhook, veitSyncGroup, veitSyncUserGroups, type VeitGroupsProjectionStore } from './projection.js';
import type { VeitGroup, VeitGroupDetail } from './types.js';

const g = (id: string, parentId: string | null = null): VeitGroup => ({ id, name: id, parentId, rootId: 'v', createdAt: 't' });

function memoryStore() {
  const log: string[] = [];
  const store: VeitGroupsProjectionStore = {
    async upsertGroups(groups) {
      log.push(`upsert ${groups.map((x) => x.id).join(',')}`);
    },
    async replaceGroupMembers(id, members, admins) {
      log.push(`members ${id} ${members.map((m) => m.sub).join(',')} admins ${admins.join(',')}`);
    },
    async replaceUserGroups(sub, groups) {
      log.push(`user ${sub} ${groups.map((x) => `${x.id}:${x.role}`).join(',')}`);
    },
    async deleteGroup(id) {
      log.push(`delete ${id}`);
    },
  };
  return { store, log };
}

const details: Record<string, VeitGroupDetail> = {
  v: { group: g('v'), members: [{ sub: 'a', name: 'A', email: null, admin: true }], children: [g('vs', 'v')], effectiveAdmins: ['a'] },
  vs: { group: g('vs', 'v'), members: [{ sub: 'b', name: 'B', email: null, admin: false }], children: [], effectiveAdmins: ['a'] },
};
const client: Pick<VeitGroupsClient, 'group' | 'userGroups'> = {
  async group(id) {
    return details[id] ?? null;
  },
  async userGroups() {
    return [{ ...g('v'), role: 'admin', effectiveAdmin: true }];
  },
};

describe('Projektion', () => {
  it('veitSyncUserGroups schreibt Gruppen (ohne Rolle) und Mitgliedschaften', async () => {
    const { store, log } = memoryStore();
    const groups = await veitSyncUserGroups(client, store, 'a');
    assert.equal(groups.length, 1);
    assert.deepEqual(log, ['upsert v', 'user a v:admin']);
  });
  it('veitSyncGroup: synced oder deleted', async () => {
    const { store, log } = memoryStore();
    assert.equal(await veitSyncGroup(client, store, 'vs'), 'synced');
    assert.equal(await veitSyncGroup(client, store, 'gone'), 'deleted');
    assert.deepEqual(log, ['upsert vs', 'members vs b admins a', 'delete gone']);
  });
  it('Webhook: Mitgliederänderung gleicht auch Untergruppen ab, group.deleted löscht nur', async () => {
    const { store, log } = memoryStore();
    await veitApplyGroupsWebhook(client, store, { event: 'member.updated', groupId: 'v', sub: 'a', at: 't' });
    assert.deepEqual(log, ['upsert v,vs', 'members v a admins a', 'upsert vs', 'members vs b admins a']);
    log.length = 0;
    await veitApplyGroupsWebhook(client, store, { event: 'group.created', groupId: 'v', at: 't' });
    assert.deepEqual(log, ['upsert v,vs', 'members v a admins a']);
    log.length = 0;
    await veitApplyGroupsWebhook(client, store, { event: 'group.deleted', groupId: 'v', at: 't' });
    assert.deepEqual(log, ['delete v']);
  });
});
