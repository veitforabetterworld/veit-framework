import { createContext, useCallback, useContext, useId, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { useVeitWidthAtLeast } from './useVeitWidthAtLeast.js';
import { VEIT_DISCLOSURE_WIDE_FROM_PX } from './veitFormLogic.js';

type GroupContext = {
  isOpen: (id: string) => boolean;
  toggle: (id: string) => void;
  /** `expandWide` auf breitem Container: alle offen, Kopf ohne Aufklappen. */
  expanded: boolean;
};

const VeitDisclosureGroupContext = createContext<GroupContext | null>(null);

export type VeitDisclosureGroupProps = {
  /** Akkordeon: höchstens ein Abschnitt offen. */
  single?: boolean;
  /** Anfangs offene Abschnitte (`id` der `VeitDisclosure`). */
  defaultOpen?: string | readonly string[];
  /**
   * Auf breitem Container (ab 900 px, gemessen an der Gruppe) alle Abschnitte offen nebeneinander im Raster statt
   * Akkordeon. Darunter wieder aufklappbar mit dem zuletzt gewählten Zustand.
   */
  expandWide?: boolean;
  children: ReactNode;
  className?: string;
};

/**
 * Gruppe aufklappbarer Abschnitte. Ohne `single` dürfen mehrere offen sein (Lampdesigner Profi), mit `single` ist es
 * ein Akkordeon (Brass Teil-Editor). Mit `expandWide` auf breitem Container alle offen im Raster.
 */
export function VeitDisclosureGroup({
  single = false,
  defaultOpen,
  expandWide = false,
  children,
  className = '',
}: VeitDisclosureGroupProps) {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => {
    const initial = defaultOpen == null ? [] : typeof defaultOpen === 'string' ? [defaultOpen] : [...defaultOpen];
    return new Set(single ? initial.slice(0, 1) : initial);
  });
  const toggle = useCallback(
    (id: string) =>
      setOpen((current) => {
        if (current.has(id)) {
          const next = new Set(current);
          next.delete(id);
          return next;
        }
        return single ? new Set([id]) : new Set([...current, id]);
      }),
    [single],
  );
  const { ref, atLeast } = useVeitWidthAtLeast(VEIT_DISCLOSURE_WIDE_FROM_PX);
  const expanded = expandWide && atLeast;
  const value = useMemo<GroupContext>(
    () => ({ isOpen: (id) => expanded || open.has(id), toggle, expanded }),
    [open, toggle, expanded],
  );
  // Breit: Raster mit den Begleitkarten-Maßen (höchstens 2 Spalten, Mindestbreite 22rem), wie `VeitGrid item="companion"`.
  const layout = expanded ? 'grid grid-cols-veit-companion-wide items-start gap-grid-companion' : 'flex flex-col gap-2';
  return (
    <VeitDisclosureGroupContext.Provider value={value}>
      <div ref={ref} className={`${layout} ${className}`.trim()}>
        {children}
      </div>
    </VeitDisclosureGroupContext.Provider>
  );
}

export type VeitDisclosureProps = {
  /** Eindeutig in der Gruppe; Pflicht innerhalb von `VeitDisclosureGroup`. */
  id?: string;
  title: ReactNode;
  /** Kurzfassung der Werte unter dem Titel. */
  subtitle?: ReactNode;
  icon?: ReactNode;
  badge?: ReactNode;
  /** Schalter oder Aktionen rechts im Kopf; ein Klick darauf klappt nicht auf. */
  trailing?: ReactNode;
  /** Getönte Fläche für verschachtelte Abschnitte. */
  nested?: boolean;
  /** Nur ohne Gruppe; in einer Gruppe gilt `defaultOpen` der Gruppe. */
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
};

/**
 * Aufklappbarer Abschnitt im Panel-Stil. Der Kopf ist ein Knopf mit `aria-expanded`, der Inhalt eine Region. Lange
 * Titel (z. B. FAQ-Fragen auf dem Handy) brechen um statt gekürzt zu werden; die Kurzfassung bleibt einzeilig.
 */
export function VeitDisclosure({
  id,
  title,
  subtitle,
  icon,
  badge,
  trailing,
  nested = false,
  defaultOpen = false,
  children,
  className = '',
}: VeitDisclosureProps) {
  const group = useContext(VeitDisclosureGroupContext);
  const autoId = useId();
  const key = id ?? autoId;
  const [ownOpen, setOwnOpen] = useState(defaultOpen);
  const open = group ? group.isOpen(key) : ownOpen;
  const toggle = () => (group ? group.toggle(key) : setOwnOpen((v) => !v));
  const fixedOpen = group?.expanded === true;
  const buttonId = `${autoId}-button`;
  const panelId = `${autoId}-panel`;
  const headInner = (
    <>
      {fixedOpen ? null : (
        <ChevronDown
          className={`size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${open ? '' : '-rotate-90'}`}
          aria-hidden
        />
      )}
      {icon ? <span className="flex shrink-0 text-muted-foreground">{icon}</span> : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 text-sm font-semibold text-pretty break-words">{title}</span>
          {badge ? <span className="shrink-0">{badge}</span> : null}
        </span>
        {subtitle ? <span className="truncate text-xs text-muted-foreground">{subtitle}</span> : null}
      </span>
    </>
  );

  return (
    <section
      className={`rounded-xl border border-border text-foreground ${nested ? 'bg-muted/40' : 'bg-card'} ${className}`.trim()}
    >
      <div className="flex min-h-12 items-center gap-2 pr-2">
        {fixedOpen ? (
          <div id={buttonId} className="flex min-h-12 min-w-0 flex-1 items-center gap-2 py-2.5 pl-3.5">
            {headInner}
          </div>
        ) : (
          <button
            id={buttonId}
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={toggle}
            className="flex min-h-12 min-w-0 flex-1 touch-manipulation items-center gap-2 rounded-xl py-2.5 pl-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {headInner}
          </button>
        )}
        {trailing ? <div className="flex shrink-0 items-center gap-1">{trailing}</div> : null}
      </div>
      <div
        id={panelId}
        role="region"
        aria-labelledby={buttonId}
        hidden={!open}
        className="flex flex-col gap-4 px-3.5 pb-4 pt-1"
      >
        {/* Verschachtelte Abschnitte gehören nicht zur äußeren Gruppe (eigener Zustand, kein Akkordeon-Effekt). */}
        <VeitDisclosureGroupContext.Provider value={null}>{children}</VeitDisclosureGroupContext.Provider>
      </div>
    </section>
  );
}
