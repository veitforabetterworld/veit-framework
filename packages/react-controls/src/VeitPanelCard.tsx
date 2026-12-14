import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { Plus } from 'lucide-react';

import { useVeitGrid } from './VeitGrid.js';

/** Texte von `VeitPanelCard`. */
export type VeitPanelCardTexts = {
  /** Titel der „+ Neu“-Karte (`variant="add"`), wenn kein `title` gesetzt ist. */
  add: string;
};

export const veitPanelCardTexts: Record<'de' | 'en', VeitPanelCardTexts> = {
  de: { add: 'Neu' },
  en: { add: 'New' },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; unbekannt → Englisch. */
export function veitPanelCardTextsFor(locale: string | undefined): VeitPanelCardTexts {
  const short = (locale ?? 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitPanelCardTexts.de : veitPanelCardTexts.en;
}

export type VeitPanelCardMedia = {
  /** Bild-URL; ohne `src` steht `fallback` auf der Fläche. */
  src?: string;
  alt: string;
  aspect: '1/1' | '4/3' | '16/9';
  /** `stage` = Bühne hinter 3D-Vorschauen (`--stage`), `card` = gedämpfte Kartenfläche. */
  surface: 'card' | 'stage';
  fallback?: ReactNode;
};

/**
 * Farbband oben auf der Karte. Als Text eine Klasse aus den App-Tokens (z. B. `bg-shop-rewe`) für einen schmalen
 * Streifen; als Objekt ein Band mit Inhalt (z. B. Shop-Name und Abzeichen) – dann trägt das Band den Namen und der
 * Titel ist der Hauptwert der Karte (groß, z. B. das Guthaben).
 */
export type VeitPanelCardBand = string | { className: string; content: ReactNode };

export type VeitPanelCardProps = {
  /** Titel; bei `link`/`onClick` der Name des Links bzw. Knopfs. Ohne Titel ist die Karte eine schlichte Hülle (alt). */
  title?: ReactNode;
  description?: ReactNode;
  /** Fußzeile links (Autor, Datum, Bewertung); stapelt sich unter ≈ 13 rem Kartenbreite unter die Aktionen. */
  meta?: ReactNode;
  /** Abzeichen rechts neben dem Titel. */
  badges?: ReactNode;
  /** Knöpfe in der Fußzeile; Klicks darauf öffnen die Karte nicht. */
  actions?: ReactNode;
  media?: VeitPanelCardMedia;
  /** Über dem Bild oben links (z. B. „Privat“, „Ausgeblendet“). */
  mediaBadges?: ReactNode;
  band?: VeitPanelCardBand;
  /** Icon oder Logo vor dem Titel (statt Bild). */
  leading?: ReactNode;
  /** `stack` (Standard): Bild oben. `row`: Bild links (112 px). `auto`: Zeile in einspaltigem `VeitGrid`, sonst gestapelt. */
  layout?: 'stack' | 'row' | 'auto';
  /** `add` = gestrichelte „+ Neu“-Karte. */
  variant?: 'default' | 'add';
  /** Link statt Knopf: ein Element wie `<Link to="/lampe/1" />` oder `<a href="…" />`; bekommt Klassen und Titel. */
  link?: ReactElement;
  onClick?: () => void;
  /** Überschriftenebene des Titels (Standard 3). */
  headingLevel?: 2 | 3 | 4;
  /** Name des Links/Knopfs, wenn der Titel allein nicht reicht (z. B. Guthaben ohne Shop-Namen). */
  ariaLabel?: string;
  locale?: string;
  texts?: Partial<VeitPanelCardTexts>;
  /** Weiterer Inhalt unter der Beschreibung; ohne `title` der ganze Inhalt der alten Hülle. */
  children?: ReactNode;
  /** Nur für die Platzierung. */
  className?: string;
  /** @deprecated Alte Hülle mit Hover-Rahmen; klickbare Karten heben sich ohnehin hervor. */
  hover?: boolean;
};

const ASPECT = { '1/1': 'aspect-square', '4/3': 'aspect-4/3', '16/9': 'aspect-video' } as const;
const SURFACE = { card: 'bg-muted', stage: 'bg-stage text-stage-foreground' } as const;

const CARD = 'group relative flex min-w-0 flex-col overflow-hidden rounded-xl border text-card-foreground @container';
const CARD_INTERACTIVE =
  'transition hover:border-primary/40 hover:shadow-lg motion-safe:hover:-translate-y-0.5 has-focus-visible:border-primary/40';
/** Der Titel deckt per Pseudo-Element die ganze Karte ab (ein Link, ein Name); der Fokusring liegt auf der Karte. */
const STRETCH =
  'text-inherit no-underline outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset';
const BUTTON_RESET = 'm-0 cursor-pointer appearance-none border-0 bg-transparent p-0 text-left';

/**
 * Klickbare Karte für Raster (`VeitGrid`): Bild oder Icon, Titel, Beschreibung, Meta, Abzeichen und Aktionen,
 * Farbband, Zeilen- oder Stapel-Layout und die „+ Neu“-Karte. Ohne `title` bleibt sie die alte `.card`-Hülle.
 */
export function VeitPanelCard(props: VeitPanelCardProps) {
  const { title, variant = 'default', children, className = '', hover = false } = props;
  if (title == null && variant !== 'add') {
    return <div className={`${hover ? 'card-hover' : 'card'} ${className}`.trim()}>{children}</div>;
  }
  return variant === 'add' ? <AddCard {...props} /> : <Card {...props} />;
}

function useTitle({ title, link, onClick, ariaLabel, locale, texts, variant }: VeitPanelCardProps) {
  const t = { ...veitPanelCardTextsFor(locale), ...texts };
  const text = title ?? (variant === 'add' ? t.add : null);
  const interactive = link != null || onClick != null;
  let node: ReactNode = text;
  if (link != null && isValidElement(link)) {
    node = (
      <Slot className={STRETCH} aria-label={ariaLabel}>
        {cloneElement(link as ReactElement<{ children?: ReactNode }>, undefined, text)}
      </Slot>
    );
  } else if (onClick != null) {
    node = (
      <button type="button" className={`${BUTTON_RESET} ${STRETCH}`} onClick={onClick} aria-label={ariaLabel}>
        {text}
      </button>
    );
  }
  return { node, interactive };
}

function Heading({ level = 3, className, children }: { level?: 2 | 3 | 4; className: string; children: ReactNode }) {
  const Tag = `h${level}` as const;
  return <Tag className={className}>{children}</Tag>;
}

function Card(props: VeitPanelCardProps) {
  const { description, meta, badges, actions, media, mediaBadges, band, leading, layout = 'stack', headingLevel, children } = props;
  const grid = useVeitGrid();
  const { node: titleNode, interactive } = useTitle(props);
  const row = layout === 'row' || (layout === 'auto' && grid?.columns === 1);
  const bandHasContent = band != null && typeof band !== 'string';

  return (
    <article className={`${CARD} border-border bg-card ${interactive ? CARD_INTERACTIVE : ''} ${props.className ?? ''}`.trim()}>
      {band == null ? null : typeof band === 'string' ? (
        <div className={`h-1.5 shrink-0 ${band}`} aria-hidden />
      ) : (
        <div className={`flex min-h-10 shrink-0 items-center gap-2 px-3.5 py-2 text-base font-bold tracking-wide ${band.className}`}>
          {band.content}
        </div>
      )}
      <div className={`flex min-w-0 flex-1 ${row ? 'flex-row' : 'flex-col'}`}>
        {media ? (
          <div
            className={`relative shrink-0 overflow-hidden ${ASPECT[media.aspect]} ${SURFACE[media.surface]} ${row ? 'w-28' : 'w-full'}`}
          >
            {media.src ? (
              <img
                src={media.src}
                alt={media.alt}
                loading="lazy"
                decoding="async"
                className={`size-full object-cover ${interactive ? 'motion-safe:transition motion-safe:duration-500 motion-safe:group-hover:scale-105' : ''}`}
              />
            ) : (
              <div className="grid size-full place-items-center" role="img" aria-label={media.alt}>
                {media.fallback}
              </div>
            )}
            {mediaBadges ? <div className="absolute top-2 left-2 flex flex-wrap gap-1">{mediaBadges}</div> : null}
          </div>
        ) : null}
        <div className={`flex min-w-0 flex-1 flex-col gap-1 ${bandHasContent ? 'px-3.5 pt-3 pb-3.5' : 'p-3'}`}>
          <div className="flex min-w-0 items-start gap-3">
            {leading ? <span className="flex shrink-0 items-center">{leading}</span> : null}
            <div className="flex min-w-0 flex-1 items-start justify-between gap-2">
              <Heading
                level={headingLevel}
                className={`m-0 min-w-0 truncate ${bandHasContent ? 'text-xl font-bold tracking-tight tabular-nums' : 'text-sm font-semibold'}`}
              >
                {titleNode}
              </Heading>
              {badges ? <span className="flex shrink-0 flex-wrap items-center gap-1">{badges}</span> : null}
            </div>
          </div>
          {description ? <p className="m-0 line-clamp-2 text-sm text-muted-foreground">{description}</p> : null}
          {children}
          {meta || actions ? (
            <div className="mt-auto flex min-w-0 items-center justify-between gap-2 pt-1 text-xs text-muted-foreground @max-card-tight:flex-col @max-card-tight:items-start">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">{meta}</div>
              {actions ? <div className="relative z-10 flex shrink-0 items-center gap-1">{actions}</div> : null}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function AddCard(props: VeitPanelCardProps) {
  const { description, headingLevel } = props;
  const { node: titleNode, interactive } = useTitle(props);
  // Zurückhaltend: so niedrig wie eine Karte ohne Bild, gedämpft, Plus in der Zeile. Die Inhalte sollen auffallen,
  // nicht das Anlegen.
  return (
    <article
      className={`${CARD} justify-center gap-0.5 border border-dashed border-border bg-transparent px-3 py-2.5 text-muted-foreground ${
        interactive
          ? 'transition hover:border-primary/50 hover:text-primary has-focus-visible:border-primary/60 has-focus-visible:text-primary'
          : ''
      } ${props.className ?? ''}`.trim()}
    >
      <div className="flex min-w-0 items-center gap-2">
        <Plus className="size-4 shrink-0" aria-hidden />
        <Heading level={headingLevel} className="m-0 min-w-0 truncate text-sm font-medium">
          {titleNode}
        </Heading>
      </div>
      {description ? <p className="m-0 pl-6 text-xs text-muted-foreground">{description}</p> : null}
    </article>
  );
}
