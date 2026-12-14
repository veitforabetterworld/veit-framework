import {
  cloneElement,
  useId,
  Fragment,
  isValidElement,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';

import { useVeitLongPress } from '@veit/react-dnd';

import { VeitCheckbox } from './VeitCheckbox.js';
import { useVeitFit } from './useVeitFit.js';
import { resolveVeitListItemTrailing, splitVeitCodeBreaks, type VeitListItemTrailingPlacement } from './veitListItemLayout.js';

/** Ein Teil der Meta-Zeile: Text/Knoten (bricht nicht in sich um) oder `{ code }` (darf hinter `/` umbrechen). */
export type VeitMetaPart = ReactNode | { code: string };

function isCodePart(part: VeitMetaPart): part is { code: string } {
  return (
    typeof part === 'object' &&
    part != null &&
    !isValidElement(part) &&
    !(Symbol.iterator in part) &&
    typeof (part as { code?: unknown }).code === 'string'
  );
}

function isPresent(part: VeitMetaPart): boolean {
  return part != null && part !== false && part !== true && part !== '';
}

/**
 * Meta-Teile mit „·“ dazwischen. Umbrochen wird nur zwischen Teilen (der Punkt bleibt am Zeilenende), ein Teil, der
 * allein zu breit ist, wird gekürzt; `{ code }`-Teile brechen hinter `/`.
 */
export function VeitMetaParts({ parts }: { parts: readonly VeitMetaPart[] }) {
  const present = parts.filter(isPresent);
  return (
    <>
      {present.map((part, i) => {
        const separator = i < present.length - 1 ? <span aria-hidden>{'\u00a0·'}</span> : null;
        if (isCodePart(part)) {
          const pieces = splitVeitCodeBreaks(part.code);
          return (
            <Fragment key={i}>
              <code className="break-words font-mono">
                {pieces.map((piece, j) => (
                  <Fragment key={j}>
                    {piece}
                    {j < pieces.length - 1 ? <wbr /> : null}
                  </Fragment>
                ))}
              </code>
              {separator}{' '}
            </Fragment>
          );
        }
        // Teil und Punkt bleiben zusammen; umbrochen wird nur am Leerzeichen danach.
        return (
          <Fragment key={i}>
            <span className="whitespace-nowrap">
              <span className="inline-block max-w-full truncate align-bottom">{part}</span>
              {separator}
            </span>{' '}
          </Fragment>
        );
      })}
    </>
  );
}

export type VeitListItemProps = {
  title: ReactNode;
  /** Zweite Zeile unter dem Titel (Beschreibung, Vorschau); einzeilig, wird gekürzt. */
  description?: ReactNode;
  /** Meta-Zeile; als Array Teile mit „·“ dazwischen (siehe `VeitMetaParts`). */
  meta?: ReactNode | readonly VeitMetaPart[];
  leading?: ReactNode;
  /** Wert oder Steuerelement rechts (z. B. Auswahl, Betrag). */
  trailing?: ReactNode;
  /**
   * `auto` (Standard): `trailing` steht rechts und rutscht unter den Titel, wenn daneben weniger als ≈ 140 px für
   * Titel und Meta blieben (gemessen). `side`/`below` legen den Platz fest.
   */
  trailingPlacement?: VeitListItemTrailingPlacement;
  actions?: ReactNode;
  badge?: ReactNode;
  footer?: ReactNode;
  /**
   * Ganze Zeile als Link: ein Link-Element ohne Kinder, z. B. `<Link to="/x" />` oder `<a href="/x" />`; die Zeile
   * wird sein Inhalt.
   */
  link?: ReactElement<{ className?: string; children?: ReactNode }>;
  className?: string;
  style?: CSSProperties;
  onClick?: () => void;
  disabled?: boolean;
  /**
   * Gewählter Eintrag (z. B. das offene Detail in `VeitSplitView`): hinterlegt in der Primärfarbe, `aria-current`
   * (`page` bei `link`, sonst `true`).
   */
  selected?: boolean;
  /**
   * Mehrfachauswahl: Kontrollkästchen vor der Zeile (Trefferfläche 44 px, außerhalb des Zeilenknopfs). Nur setzen,
   * solange eine Auswahl läuft; ein Klick auf die Zeile sollte dann ebenfalls umschalten (`onClick` im Host).
   */
  selection?: { checked: boolean; onChange: (checked: boolean) => void; label: string };
  /** Langes Drücken mit Finger oder Stift (`useVeitLongPress`), z. B. um die Auswahl zu beginnen. Nur mit `onClick`. */
  onLongPress?: () => void;
  /** BEM root prefix for host CSS (default `veit-list-item`). */
  bemPrefix?: string;
  /** `div` when the row sits inside another list item, for example a sortable handle. */
  as?: 'li' | 'div';
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'title' | 'children' | 'onClick' | 'disabled' | 'style'>;

const PARTS = ['leading', 'trailing', 'actions', 'badge'] as const;
type Part = (typeof PARTS)[number];
type Placement = { below: boolean; indent: number };
const SIDE: Placement = { below: false, indent: 0 };

/**
 * Listenzeile: `leading` (mittig zum Titelblock), Titel mit `badge`, einzeilige `description`, Meta-Teile, `trailing`,
 * `actions`, `footer`. Misst sich selbst (Passt-Messung): ist neben `trailing` kein Platz für Titel und Badge, rutscht
 * es darunter.
 * Personen-Zeilen: {@link VeitPersonListRow}.
 */
export function VeitListItem({
  title,
  description,
  meta,
  leading,
  trailing,
  trailingPlacement = 'auto',
  actions,
  badge,
  footer,
  link,
  className = '',
  style,
  onClick,
  disabled,
  selected = false,
  selection,
  onLongPress,
  type = 'button',
  bemPrefix = 'veit-list-item',
  as: Root = 'li',
  ...buttonProps
}: VeitListItemProps) {
  const { level: placement, rootRef, measure } = useVeitFit<Part, Placement>({
    parts: PARTS,
    initial: trailingPlacement === 'below' ? { below: true, indent: 0 } : SIDE,
    resolve: ({ available, gap, parts }) => {
      const indent = parts.leading > 0 ? parts.leading + gap : 0;
      if (trailingPlacement === 'side') return SIDE;
      if (trailingPlacement === 'below') return { below: true, indent };
      const below = resolveVeitListItemTrailing({ available, gap, ...parts }) === 'below';
      return below ? { below, indent } : SIDE;
    },
    deps: [trailingPlacement],
  });

  const longPress = useVeitLongPress(onClick ? onLongPress : undefined);

  const hasMeta = meta != null && meta !== false;
  const hasDescription = description != null && description !== false && description !== '';
  const body = (
    <>
      {leading ? (
        <div ref={measure('leading')} className={`${bemPrefix}__leading shrink-0`}>
          {leading}
        </div>
      ) : null}
      <div className={`${bemPrefix}__body min-w-0 flex-1`}>
        <div className={`${bemPrefix}__title flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-medium text-foreground`}>
          {title}
          {badge ? (
            <span ref={measure('badge')} className="inline-flex shrink-0">
              {badge}
            </span>
          ) : null}
        </div>
        {hasDescription ? (
          <div className={`${bemPrefix}__description truncate text-sm text-muted-foreground`}>{description}</div>
        ) : null}
        {hasMeta ? (
          <div className={`${bemPrefix}__meta text-xs text-muted-foreground`}>
            {Array.isArray(meta) ? <VeitMetaParts parts={meta as readonly VeitMetaPart[]} /> : (meta as ReactNode)}
          </div>
        ) : null}
      </div>
      {trailing ? (
        <div
          className={`${bemPrefix}__trailing ${placement.below ? `${bemPrefix}__trailing--below order-last basis-full` : 'shrink-0'}`}
          style={placement.below && placement.indent > 0 ? { paddingInlineStart: placement.indent } : undefined}
        >
          <div ref={measure('trailing')} className="w-max max-w-full">
            {trailing}
          </div>
        </div>
      ) : null}
      {actions ? (
        <div ref={measure('actions')} className={`${bemPrefix}__actions shrink-0`}>
          {actions}
        </div>
      ) : null}
    </>
  );

  const rowLayout = 'flex w-full flex-wrap items-center gap-x-2 gap-y-1';
  const interactive = `rounded-lg px-2 py-2 text-left ${selected ? `${bemPrefix}__row--selected bg-primary/10` : 'hover:bg-muted'}`;
  const ref = rootRef as RefObject<HTMLElement & HTMLButtonElement & HTMLDivElement>;
  let row: ReactNode;
  if (link) {
    row = cloneElement(link as ReactElement<{ className?: string; children?: ReactNode; ref?: unknown; 'aria-current'?: 'page' }>, {
      ref,
      'aria-current': selected ? 'page' : undefined,
      className: `${bemPrefix}__row ${bemPrefix}__row--link ${rowLayout} ${interactive} no-underline ${link.props.className ?? ''}`.trim(),
      children: body,
    });
  } else if (onClick) {
    row = (
      <button
        ref={ref}
        type={type}
        className={`${bemPrefix}__row ${bemPrefix}__row--button ${rowLayout} ${interactive} disabled:opacity-50`}
        disabled={disabled}
        onClick={onClick}
        aria-current={selected ? 'true' : undefined}
        {...buttonProps}
        {...(longPress ?? {})}
      >
        {body}
      </button>
    );
  } else {
    row = (
      <div ref={ref} className={`${bemPrefix}__row ${rowLayout}`}>
        {body}
      </div>
    );
  }

  return (
    <Root className={`${bemPrefix} ${className}`.trim()} style={style}>
      {selection ? (
        <div className={`${bemPrefix}__selectable flex items-center`}>
          <span className={`${bemPrefix}__select flex min-h-11 min-w-11 shrink-0 items-center justify-center`}>
            <VeitCheckbox checked={selection.checked} onCheckedChange={selection.onChange} ariaLabel={selection.label} />
          </span>
          <div className="min-w-0 flex-1">{row}</div>
        </div>
      ) : (
        row
      )}
      {footer}
    </Root>
  );
}

export function VeitList({
  children,
  label,
  className = '',
  bemPrefix = 'veit-list',
}: {
  children: ReactNode;
  /**
   * Überschrift einer Gruppe (z. B. „A – D“ in einer alphabetischen Liste, „Heute“): steht über der Liste, die Liste
   * ist mit ihr benannt. Mehrere `VeitList` mit `label` hintereinander ergeben eine gruppierte Liste.
   */
  label?: ReactNode;
  className?: string;
  bemPrefix?: string;
}) {
  const labelId = useId();
  const list = (
    <ul aria-labelledby={label != null ? labelId : undefined} className={`${bemPrefix} m-0 list-none p-0 ${className}`.trim()}>
      {children}
    </ul>
  );
  if (label == null) return list;
  return (
    <div className={`${bemPrefix}__group`}>
      <h3 id={labelId} className={`${bemPrefix}__label m-0 px-2 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground`}>
        {label}
      </h3>
      {list}
    </div>
  );
}

/**
 * Gruppe einer Liste mit Kopfzeile (z. B. Monat und Saldo, Buchstabe A–D): Titel links, `aside` rechts, darunter
 * die Zeilen als `VeitList`. Der Kopf ist eine Überschrift (`h3`), die Gruppe eine benannte `section`.
 */
export function VeitListGroup({
  title,
  aside,
  children,
  className = '',
}: {
  title: ReactNode;
  /** Wert rechts im Kopf, z. B. Summe der Gruppe. */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={`veit-list-group ${className}`.trim()}>
      <div className="flex items-baseline justify-between gap-3 px-1 pt-3 pb-1 text-xs font-semibold text-muted-foreground">
        <h3 id={headingId} className="m-0 min-w-0 truncate text-xs font-semibold uppercase tracking-wide">
          {title}
        </h3>
        {aside != null ? <span className="shrink-0 tabular-nums">{aside}</span> : null}
      </div>
      <VeitList>{children}</VeitList>
    </section>
  );
}
