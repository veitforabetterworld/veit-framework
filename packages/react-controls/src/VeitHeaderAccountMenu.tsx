import { Bell, Check, ChevronDown, LogOut, UserRound } from 'lucide-react';
import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react';

import { Slot } from '@radix-ui/react-slot';
import { VeitSheetDialog } from '@veit/react-dialog';

import { VeitCountBadge } from './VeitCountBadge.js';
import { VeitInlineActionLayoutProvider, useVeitInlineActionLayout } from './VeitInlineActionLayoutContext.js';
import { VeitInlineActionMenuProvider } from './VeitInlineActionMenuContext.js';
import { useVeitMenuDismiss, type VeitMenuItem, type VeitMenuNavigate } from './VeitMenuBar.js';
import { veitPersonAvatarInitial } from './personDisplay.js';
import {
  veitHeaderAccountButtonLabel,
  veitHeaderAccountSections,
  veitHeaderNotificationsLabel,
  type VeitHeaderAccountEntry,
  type VeitHeaderAccountPresentation,
} from './veitHeaderAccount.js';
import type { VeitHeaderTexts } from './veitHeaderTexts.js';

/** Konto-Menü der Kopfzeile (`account` an `VeitHeaderBar`): angeheftet, auch als Wallet-Menü ohne Konto nutzbar. */
export type VeitHeaderBarAccount = {
  /** Name (Person, Wallet …): im Knopf, solange Platz ist, und als Kopf des Menüs. */
  label: string;
  /** Zweite Zeile im Kopf des Menüs, z. B. die E-Mail-Adresse. */
  description?: string;
  /**
   * Avatar oder Farbfeld, füllt einen runden Platz in Icon-Größe (z. B. `<img className="size-full object-cover" …/>`
   * oder ein Farbfeld mit `size-full`). Ohne: Anfangsbuchstabe von `label`.
   */
  leading?: ReactNode;
  /** Link zur Kontoseite: Eintrag „Konto“ oben im Menü (navigiert über `onNavigate` der Kopfzeile). */
  href?: string;
  /**
   * Weitere Einträge; aufeinanderfolgende Einträge bilden einen Abschnitt, Gruppen (`{ id, label?, items }`) einen
   * eigenen mit Überschrift. Setzt ein Eintrag `selected`, ist der Abschnitt eine Auswahl (Haken am gewählten).
   */
  items?: readonly VeitHeaderAccountEntry[];
  /**
   * Zeilen wie im Hamburger (`surface: 'menu'`), z. B. `VeitThemeSwitch` und `VeitLocaleSwitch` (Plenivo); stehen vor
   * „Abmelden“.
   */
  extras?: ReactNode;
  /** Eintrag „Abmelden“ ganz unten. */
  onLogout?: () => void;
  /** aria-label des Knopfs; Standard „Konto-Menü (label)“. */
  ariaLabel?: string;
};

/** Glocke der Kopfzeile (`notifications` an `VeitHeaderBar`): angeheftet, immer nur Icon, Zähler als Badge. */
export type VeitHeaderBarNotifications = {
  /** Ungelesene; `0` blendet das Badge aus. */
  count: number;
  /** Link statt Knopf: `<Link to="/benachrichtigungen" />` oder `<a href="…" />`. */
  link?: ReactElement;
  onClick?: () => void;
  /** Hervorgehoben (Seite der Benachrichtigungen ist offen). */
  active?: boolean;
};

const TRIGGER_TONE = 'text-muted-foreground hover:bg-muted hover:text-foreground';
const TRIGGER_OPEN = 'bg-muted text-foreground';
const ROW =
  'inline-flex w-full items-center justify-start gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium no-underline transition pointer-coarse:py-3';
const ROW_IDLE = 'text-muted-foreground hover:bg-muted hover:text-foreground';
const ROW_ACTIVE = 'bg-primary/10 text-primary';

function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/** Runder Platz für Avatar oder Farbfeld; ohne `leading` der Anfangsbuchstabe. */
function AccountLeading({ leading, label, large = false }: { leading?: ReactNode; label: string; large?: boolean }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/15 font-semibold text-primary ${large ? 'size-10 text-base' : 'size-7 text-xs'}`}
      aria-hidden
    >
      {leading ?? veitPersonAvatarInitial(label)}
    </span>
  );
}

function TriggerContent({ account, labels }: { account: VeitHeaderBarAccount; labels: boolean }) {
  return (
    <>
      <AccountLeading leading={account.leading} label={account.label} />
      {labels ? (
        <>
          <span className="max-w-40 truncate">{account.label}</span>
          <ChevronDown className="size-4 shrink-0" aria-hidden />
        </>
      ) : null}
    </>
  );
}

function triggerClass(labels: boolean, open: boolean): string {
  const shape = labels ? 'h-9 gap-2 rounded-lg pr-2 pl-1' : 'size-9 rounded-lg p-0';
  return `inline-flex shrink-0 items-center justify-center text-sm font-medium transition ${shape} ${open ? TRIGGER_OPEN : TRIGGER_TONE}`;
}

/** Messkopie des Konto-Knopfs (gleiche Maße, nicht bedienbar). */
export function VeitHeaderAccountMeasure({ account }: { account: VeitHeaderBarAccount }) {
  const { showInlineLabels } = useVeitInlineActionLayout();
  return (
    <span className={triggerClass(showInlineLabels, false)}>
      <TriggerContent account={account} labels={showInlineLabels} />
    </span>
  );
}

/**
 * Konto-Knopf mit Menü: Popover an der Kopfzeile, auf kompaktem Container (`presentation="sheet"`) als
 * `VeitSheetDialog`. Auswahl schließt das Menü; im Sheet läuft die Aktion erst, wenn das Sheet seinen Verlaufseintrag
 * abgebaut hat, damit Navigation und Zurück nicht kollidieren.
 */
export function VeitHeaderAccountMenu({
  account,
  presentation,
  onNavigate,
  texts,
}: {
  account: VeitHeaderBarAccount;
  presentation: VeitHeaderAccountPresentation;
  onNavigate?: VeitMenuNavigate;
  texts: VeitHeaderTexts;
}) {
  const { showInlineLabels } = useVeitInlineActionLayout();
  // Darstellung beim Öffnen festhalten: ändert sich die Containerbreite bei offenem Menü, bleibt es, wie es ist.
  const [openAs, setOpenAs] = useState<VeitHeaderAccountPresentation | null>(null);
  const open = openAs != null;
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const sheetDismiss = useRef<(() => void) | null>(null);
  const pending = useRef<(() => void) | null>(null);
  const focusFirst = useRef(false);
  const sheetOpen = openAs === 'sheet';
  const popoverOpen = openAs === 'popover';

  /** Menü schließen und danach `action` ausführen (im Sheet erst nach dem Zurück im Verlauf). */
  const requestClose = useCallback(
    (action?: () => void) => {
      if (sheetOpen && sheetDismiss.current != null) {
        pending.current = action ?? null;
        sheetDismiss.current();
        return;
      }
      setOpenAs(null);
      action?.();
    },
    [sheetOpen],
  );

  const onSheetClose = useCallback(() => {
    setOpenAs(null);
    const action = pending.current;
    pending.current = null;
    // Ohne Auswahl geschlossen (Escape, X, Zurück): Fokus zurück auf den Knopf.
    if (action == null) buttonRef.current?.focus();
    else action();
  }, []);

  useVeitMenuDismiss(popoverOpen, rootRef, buttonRef, () => setOpenAs(null));

  // Mit der Tastatur geöffnet: Fokus auf den ersten Eintrag (Popover und Sheet).
  useEffect(() => {
    if (!open || !focusFirst.current) return;
    focusFirst.current = false;
    const frame = requestAnimationFrame(() => {
      panelRef.current?.querySelector<HTMLElement>('a[href], button:not([disabled])')?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const toggle = (event: MouseEvent) => {
    if (open) {
      requestClose();
      return;
    }
    // detail 0: mit Enter/Leertaste ausgelöst, nicht mit der Maus.
    focusFirst.current = event.detail === 0;
    setOpenAs(presentation);
  };

  const content = (
    <AccountMenuContent
      account={account}
      texts={texts}
      onNavigate={onNavigate}
      requestClose={requestClose}
      showHeader={!sheetOpen}
    />
  );

  return (
    <div ref={rootRef} className="shrink-0">
      <button
        ref={buttonRef}
        type="button"
        className={triggerClass(showInlineLabels, open)}
        aria-label={account.ariaLabel ?? veitHeaderAccountButtonLabel(texts, account.label)}
        title={showInlineLabels ? undefined : account.label}
        aria-haspopup={presentation === 'sheet' ? 'dialog' : undefined}
        aria-expanded={open}
        aria-controls={popoverOpen ? panelId : undefined}
        onClick={toggle}
      >
        <TriggerContent account={account} labels={showInlineLabels} />
      </button>
      {popoverOpen ? (
        // Wie der Hamburger an der Leiste verankert (nächster positionierter Vorfahr), rechtsbündig.
        <div className="pointer-events-none absolute inset-x-2 top-full z-50 mt-1 flex justify-end">
          <div
            ref={panelRef}
            id={panelId}
            className="pointer-events-auto flex max-h-128 w-72 max-w-full flex-col gap-1 overflow-y-auto rounded-xl border border-border bg-card p-2 text-foreground shadow-lg"
          >
            {content}
          </div>
        </div>
      ) : null}
      {/* Bleibt eingehängt (Verlaufseintrag des Sheets wird beim Schließen sauber abgebaut). */}
      <VeitSheetDialog
        open={sheetOpen}
        onClose={onSheetClose}
        dismissRef={sheetDismiss}
        title={account.label}
        description={account.description}
        closeAriaLabel={texts.close}
        unsavedChangesConfirm={null}
      >
        <div ref={sheetOpen ? panelRef : undefined} className="flex flex-col gap-1">
          {content}
        </div>
      </VeitSheetDialog>
    </div>
  );
}

function AccountMenuContent({
  account,
  texts,
  onNavigate,
  requestClose,
  showHeader,
}: {
  account: VeitHeaderBarAccount;
  texts: VeitHeaderTexts;
  onNavigate?: VeitMenuNavigate;
  requestClose: (action?: () => void) => void;
  showHeader: boolean;
}) {
  const sections = veitHeaderAccountSections(
    account.href
      ? [{ id: 'veit-account', label: texts.account, href: account.href, icon: <UserRound className="size-4" /> }, ...(account.items ?? [])]
      : account.items,
  );
  const hasExtras = account.extras != null && account.extras !== false;
  const blocks: ReactNode[] = [];
  for (const section of sections) {
    blocks.push(
      <div key={section.id} role="group" aria-label={section.label} className="flex flex-col gap-1">
        {section.label ? <div className="px-3 pt-1 text-xs font-medium text-muted-foreground">{section.label}</div> : null}
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {section.items.map((item) => (
            <li key={item.id} className="flex">
              <AccountMenuRow item={item} choice={section.choice} onNavigate={onNavigate} requestClose={requestClose} />
            </li>
          ))}
        </ul>
      </div>,
    );
  }
  if (hasExtras) {
    blocks.push(
      <VeitInlineActionLayoutProvider key="extras" compact={false} showInlineLabels>
        <VeitInlineActionMenuProvider surface="menu" closeMenu={() => requestClose()}>
          <div className="flex flex-col gap-1">{account.extras}</div>
        </VeitInlineActionMenuProvider>
      </VeitInlineActionLayoutProvider>,
    );
  }
  if (account.onLogout) {
    const logout = account.onLogout;
    blocks.push(
      <button key="logout" type="button" className={`${ROW} ${ROW_IDLE}`} onClick={() => requestClose(logout)}>
        <LogOut className="size-4 shrink-0" aria-hidden />
        <span className="truncate">{texts.logout}</span>
      </button>,
    );
  }
  return (
    <>
      {showHeader ? (
        <div className="flex min-w-0 items-center gap-3 px-2 py-1">
          <AccountLeading leading={account.leading} label={account.label} large />
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-foreground">{account.label}</div>
            {account.description ? <div className="truncate text-xs text-muted-foreground">{account.description}</div> : null}
          </div>
        </div>
      ) : null}
      {blocks.map((block, index) => (
        <div key={index} className="contents">
          {index > 0 || showHeader ? <hr className="my-1 border-border" /> : null}
          {block}
        </div>
      ))}
    </>
  );
}

function AccountMenuRow({
  item,
  choice,
  onNavigate,
  requestClose,
}: {
  item: VeitMenuItem;
  choice: boolean;
  onNavigate?: VeitMenuNavigate;
  requestClose: (action?: () => void) => void;
}) {
  const current = choice ? item.selected === true : item.active === true;
  const className = `${ROW} ${current ? ROW_ACTIVE : ROW_IDLE}`;
  const content = (
    <>
      {item.icon != null ? (
        <span className="flex size-4 shrink-0 items-center justify-center" aria-hidden>
          {item.icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {item.badge != null && item.badge > 0 ? <VeitCountBadge count={item.badge} size="tab" /> : null}
      {choice ? <Check className={`size-4 shrink-0 ${item.selected ? '' : 'invisible'}`} aria-hidden /> : null}
    </>
  );
  const ariaCurrent = current ? (choice ? ('true' as const) : ('page' as const)) : undefined;
  const select = (event: MouseEvent) => {
    const href = item.href;
    // Mit Strg/Cmd/Umschalt öffnet der Browser einen neuen Tab; das Menü bleibt dann offen.
    if (href && !isPlainClick(event)) return;
    if (href) event.preventDefault();
    requestClose(() => {
      if (href) {
        if (onNavigate) onNavigate(href);
        else window.location.assign(href);
      }
      item.onSelect?.();
    });
  };
  if (item.href) {
    return (
      <a href={item.href} className={className} aria-current={ariaCurrent} onClick={select}>
        {content}
      </a>
    );
  }
  return (
    <button type="button" className={className} aria-current={ariaCurrent} onClick={select}>
      {content}
    </button>
  );
}

/** Glocke mit Zähler; immer nur Icon (Name und Zahl als aria-label/Tooltip). */
export function VeitHeaderNotificationsButton({
  notifications,
  texts,
  measure = false,
}: {
  notifications: VeitHeaderBarNotifications;
  texts: VeitHeaderTexts;
  /** Messkopie: nicht bedienbar. */
  measure?: boolean;
}) {
  const label = veitHeaderNotificationsLabel(texts, notifications.count);
  const className = `relative inline-flex size-9 shrink-0 items-center justify-center rounded-lg no-underline transition ${notifications.active ? 'bg-primary/10 text-primary' : TRIGGER_TONE}`;
  const content = (
    <>
      <Bell className="size-4" aria-hidden />
      <span className="pointer-events-none absolute -top-0.5 -right-0.5" aria-hidden>
        <VeitCountBadge count={notifications.count} size="nav" />
      </span>
    </>
  );
  if (measure) return <span className={className}>{content}</span>;
  const a11y = {
    'aria-label': label,
    title: label,
    'aria-current': notifications.active ? ('page' as const) : undefined,
  };
  const { link, onClick } = notifications;
  if (link != null && isValidElement(link)) {
    return (
      <Slot className={className} onClick={onClick} {...a11y}>
        {cloneElement(link as ReactElement<{ children?: ReactNode }>, undefined, content)}
      </Slot>
    );
  }
  return (
    <button type="button" className={className} onClick={onClick} {...a11y}>
      {content}
    </button>
  );
}
