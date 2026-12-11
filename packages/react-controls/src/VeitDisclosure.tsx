import { createContext, useCallback, useContext, useId, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

type GroupContext = {
  isOpen: (id: string) => boolean;
  toggle: (id: string) => void;
};

const VeitDisclosureGroupContext = createContext<GroupContext | null>(null);

export type VeitDisclosureGroupProps = {
  /** Akkordeon: höchstens ein Abschnitt offen. */
  single?: boolean;
  /** Anfangs offene Abschnitte (`id` der `VeitDisclosure`). */
  defaultOpen?: string | readonly string[];
  children: ReactNode;
  className?: string;
};

/**
 * Gruppe aufklappbarer Abschnitte. Ohne `single` dürfen mehrere offen sein (Lampdesigner Profi), mit `single` ist es
 * ein Akkordeon (Brass Teil-Editor).
 */
export function VeitDisclosureGroup({ single = false, defaultOpen, children, className = '' }: VeitDisclosureGroupProps) {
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
  const value = useMemo<GroupContext>(() => ({ isOpen: (id) => open.has(id), toggle }), [open, toggle]);
  // TODO(Phase 0): `expandWide` – ab ≈ 900 px Container alle offen als VeitGrid (useVeitContainerStage).
  return (
    <VeitDisclosureGroupContext.Provider value={value}>
      <div className={`flex flex-col gap-2 ${className}`.trim()}>{children}</div>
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

/** Aufklappbarer Abschnitt im Panel-Stil. Der Kopf ist ein Knopf mit `aria-expanded`, der Inhalt eine Region. */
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
  const buttonId = `${autoId}-button`;
  const panelId = `${autoId}-panel`;

  return (
    <section
      className={`rounded-xl border border-border text-foreground ${nested ? 'bg-muted/40' : 'bg-card'} ${className}`.trim()}
    >
      <div className="flex min-h-12 items-center gap-2 pr-2">
        <button
          id={buttonId}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={toggle}
          className="flex min-h-12 min-w-0 flex-1 touch-manipulation items-center gap-2 rounded-xl py-2.5 pl-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronDown
            className={`size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${open ? '' : '-rotate-90'}`}
            aria-hidden
          />
          {icon ? <span className="flex shrink-0 text-muted-foreground">{icon}</span> : null}
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate text-sm font-semibold">{title}</span>
              {badge ? <span className="shrink-0">{badge}</span> : null}
            </span>
            {subtitle ? <span className="truncate text-xs text-muted-foreground">{subtitle}</span> : null}
          </span>
        </button>
        {trailing ? <div className="flex shrink-0 items-center gap-1">{trailing}</div> : null}
      </div>
      <div
        id={panelId}
        role="region"
        aria-labelledby={buttonId}
        hidden={!open}
        className="flex flex-col gap-4 px-3.5 pb-4 pt-1"
      >
        {children}
      </div>
    </section>
  );
}
