/**
 * Typen der Gruppen-Schnittstelle zwischen Konto (account.plenivo.de) und Diensten (v1). Eine Gruppe ist im Konto eine
 * ZITADEL-Organisation; Dienste sehen nur diese Typen.
 */

/** Gruppe; `id` ist die ZITADEL-Org-ID, `rootId` die oberste Gruppe (Abo, Limits), bei obersten Gruppen `id`. */
export type VeitGroup = {
  id: string;
  name: string;
  parentId: string | null;
  rootId: string;
  /** ISO-Zeitpunkt. */
  createdAt: string;
};

/** Mitglied einer Gruppe (direkte Mitgliedschaft; `admin` ist die Rolle in genau dieser Gruppe). */
export type VeitGroupMember = {
  /** ZITADEL-User-ID (`sub`). */
  sub: string;
  name: string;
  email: string | null;
  admin: boolean;
};

export type VeitGroupRole = 'admin' | 'member';

/**
 * Gruppe aus Sicht einer Person. Zugriff entscheidet `isMember` (direkte Mitgliedschaft), Verwaltung `effectiveAdmin`
 * (gilt auch, wenn die Person Admin einer Elterngruppe ist: Admin wird nach unten vererbt, Mitgliedschaft nicht).
 * `role` ist die direkte Rolle; Gruppen, die die Person nur über eine Elterngruppe verwaltet, kommen mit
 * `role: 'admin'`, `isMember: false`, `effectiveAdmin: true`.
 */
export type VeitUserGroup = VeitGroup & {
  role: VeitGroupRole;
  effectiveAdmin: boolean;
  /** Direkt Mitglied; fehlt der Wert (ältere Konten), gilt `true`. Der Client setzt ihn immer. */
  isMember?: boolean;
};

/** `GET /service/groups/:id`. `effectiveAdmins`: `sub` aller direkten und vererbten Admins. */
export type VeitGroupDetail = {
  group: VeitGroup;
  members: VeitGroupMember[];
  children: VeitGroup[];
  effectiveAdmins: string[];
};

/** `GET /service/users/:sub` (für Anzeige). */
export type VeitGroupsUser = { sub: string; name: string; email: string | null };

/**
 * `POST /service/users/:sub/grant`: Standardrolle des aufrufenden Dienstes (`null` = der Dienst hat keine) und ob der
 * User-Grant dafür eben angelegt oder ergänzt wurde.
 */
export type VeitServiceGrant = { role: string | null; changed: boolean };

export const VEIT_GROUPS_WEBHOOK_EVENTS = [
  'group.created',
  'group.updated',
  'group.deleted',
  'member.added',
  'member.updated',
  'member.removed',
] as const;

export type VeitGroupsWebhookEventType = (typeof VEIT_GROUPS_WEBHOOK_EVENTS)[number];

/** Body eines Webhooks. Nur ein Anstoß: den Stand holt der Dienst über die Dienst-API. */
export type VeitGroupsWebhookEvent = {
  event: VeitGroupsWebhookEventType;
  groupId: string;
  /** Betroffene Person bei `member.*`. */
  sub?: string;
  /** ISO-Zeitpunkt. */
  at: string;
};

/** Art der Verbindung eines Inhalts zur Gruppe: `home` = Heimatgruppe (gehört ihr), `shared` = mit ihr geteilt. */
export type VeitGroupContentRelation = 'home' | 'shared';

/**
 * Ein Inhalt eines Dienstes, der für eine Gruppe freigegeben ist (`GET <dienst>/api/v1/veit/groups/:groupId/content`).
 * `kind` ist der lokalisierte Typname (z. B. „Kalender“), `url` absolut (öffnet den Dienst).
 */
export type VeitGroupContentItem = {
  id: string;
  title: string;
  kind: string;
  url: string;
  relation: VeitGroupContentRelation;
  /** ISO-Zeitpunkt der letzten Änderung, falls der Dienst ihn kennt. */
  updatedAt?: string;
};
