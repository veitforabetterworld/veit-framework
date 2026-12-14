import type { VeitGroupsClient } from './client.js';
import type { VeitGroup, VeitGroupMember, VeitGroupsWebhookEvent, VeitUserGroup } from './types.js';

/**
 * Lokale Ablage eines Dienstes für die Gruppen-Projektion (Tabellen mit Cache). Das Framework bindet keine Datenbank;
 * der Dienst setzt die Methoden mit seiner DB um (idempotent, gern in einer Transaktion je Aufruf).
 */
export type VeitGroupsProjectionStore = {
  /** Gruppen anlegen oder aktualisieren (Name, Elterngruppe, oberste Gruppe). */
  upsertGroups(groups: readonly VeitGroup[]): Promise<void>;
  /** Alle direkten Mitglieder einer Gruppe ersetzen; `effectiveAdmins` enthält auch vererbte Admins. */
  replaceGroupMembers(groupId: string, members: readonly VeitGroupMember[], effectiveAdmins: readonly string[]): Promise<void>;
  /**
   * Die Gruppen einer Person ersetzen (beim Login): Mitgliedschaften in nicht mehr genannten Gruppen entfernen,
   * genannte mit Rolle eintragen. Gruppen in `groups` sind vorher per `upsertGroups` angelegt.
   */
  replaceUserGroups(sub: string, groups: readonly VeitUserGroup[]): Promise<void>;
  /** Gruppe gelöscht: Gruppe und Mitgliedschaften entfernen (was mit Inhalten passiert, entscheidet der Dienst). */
  deleteGroup(groupId: string): Promise<void>;
};

/**
 * Abgleich beim Login (oder nachts je Person): holt die Gruppen der Person und schreibt sie in die Ablage. Gibt die
 * Gruppen zurück, z. B. für die Startseite.
 */
export async function veitSyncUserGroups(
  client: Pick<VeitGroupsClient, 'userGroups'>,
  store: Pick<VeitGroupsProjectionStore, 'upsertGroups' | 'replaceUserGroups'>,
  sub: string,
): Promise<VeitUserGroup[]> {
  const groups = await client.userGroups(sub);
  await store.upsertGroups(groups.map(({ role: _role, effectiveAdmin: _admin, isMember: _member, ...group }) => group));
  await store.replaceUserGroups(sub, groups);
  return groups;
}

/**
 * Abgleich einer Gruppe (Webhook, nächtlicher Lauf): holt Gruppe, Mitglieder und Untergruppen und schreibt sie in die
 * Ablage; gibt es die Gruppe nicht mehr, wird sie gelöscht. Ergebnis: `'deleted'` oder `'synced'`.
 */
export async function veitSyncGroup(
  client: Pick<VeitGroupsClient, 'group'>,
  store: Pick<VeitGroupsProjectionStore, 'upsertGroups' | 'replaceGroupMembers' | 'deleteGroup'>,
  groupId: string,
): Promise<'synced' | 'deleted'> {
  return (await syncOne(client, store, groupId)) == null ? 'deleted' : 'synced';
}

async function syncOne(
  client: Pick<VeitGroupsClient, 'group'>,
  store: Pick<VeitGroupsProjectionStore, 'upsertGroups' | 'replaceGroupMembers' | 'deleteGroup'>,
  groupId: string,
): Promise<VeitGroup[] | null> {
  const detail = await client.group(groupId);
  if (detail == null) {
    await store.deleteGroup(groupId);
    return null;
  }
  await store.upsertGroups([detail.group, ...detail.children]);
  await store.replaceGroupMembers(detail.group.id, detail.members, detail.effectiveAdmins);
  return detail.children;
}

/**
 * Verarbeitet einen geprüften Webhook (`readVeitGroupsWebhook`): `group.deleted` löscht, alles andere gleicht die
 * Gruppe ab. Mitglieder- und Gruppenänderungen wirken über vererbte Admins auch auf Untergruppen; deren
 * `effectiveAdmins` werden deshalb rekursiv mit abgeglichen.
 */
export async function veitApplyGroupsWebhook(
  client: Pick<VeitGroupsClient, 'group'>,
  store: Pick<VeitGroupsProjectionStore, 'upsertGroups' | 'replaceGroupMembers' | 'deleteGroup'>,
  event: VeitGroupsWebhookEvent,
): Promise<void> {
  if (event.event === 'group.deleted') {
    await store.deleteGroup(event.groupId);
    return;
  }
  const cascade = event.event === 'member.added' || event.event === 'member.updated' || event.event === 'member.removed' || event.event === 'group.updated';
  const queue = [event.groupId];
  const seen = new Set<string>();
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    const children = await syncOne(client, store, id);
    if (cascade && children) queue.push(...children.map((child) => child.id));
  }
}
