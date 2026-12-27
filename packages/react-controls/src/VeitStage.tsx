import { Ellipsis, Maximize2, Minimize2 } from 'lucide-react';
import {
  createContext,
  forwardRef,
  isValidElement,
  useContext,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import { useVeitPopupHistory } from '@veit/react-dialog';

import { useVeitFit } from './useVeitFit.js';
import { useVeitDockInset } from './VeitDockInset.js';
import { VeitMeasureHost } from './VeitMeasureHost.js';
import { useVeitSurfaceContext } from './VeitSurfaceContext.js';
import {
  resolveVeitStageCollapsed,
  VEIT_STAGE_BOTTOM_ROW,
  VEIT_STAGE_SLOTS,
  VEIT_STAGE_TOP_ROW,
  veitStageTextsFor,
  type VeitStageSlot,
  type VeitStageTexts,
} from './veitStageLogic.js';

/**
 * Inhalt eines Overlay-Platzes. Mit `label` darf der Platz zu einem Knopf zuklappen, wenn die Zeile nicht passt
 * (Tippen zeigt den Inhalt als Glas-Feld); ohne `label` bleibt er immer offen.
 */
export type VeitStageSlotContent = ReactNode | { content: ReactNode; label: string; icon?: ReactNode };

export type VeitStageProps = {
  topStart?: VeitStageSlotContent;
  topCenter?: VeitStageSlotContent;
  topEnd?: VeitStageSlotContent;
  bottomStart?: VeitStageSlotContent;
  bottomCenter?: VeitStageSlotContent;
  bottomEnd?: VeitStageSlotContent;
  /** Werkzeuge (z. B. `VeitToolbar` senkrecht oder Kartenknöpfe), mittig am Endrand. */
  tools?: ReactNode;
  /**
   * `stage`: Bühnenfläche (`--stage`) für 3D und Vorschauen; `map`: die Karte zeichnet selbst; `none`: reiner
   * Overlay-Rahmen ohne eigene Fläche (durchsichtig, Schrift wie die Umgebung), z. B. über einem Bauplan, der selbst
   * zeichnet.
   */
  surface?: 'stage' | 'map' | 'none';
  /** Abgerundet mit Linie (Bühne in einer Seite); ohne: randlos (füllt die Fläche). */
  rounded?: boolean;
  /** Die Fläche selbst (Canvas, Karte); füllt den Baustein. */
  children?: ReactNode;
  locale?: string;
  texts?: Partial<VeitStageTexts>;
  className?: string;
};

type SlotConfig = { content: ReactNode; label: string | null; icon: ReactNode };

function slotConfig(value: VeitStageSlotContent): SlotConfig | null {
  if (value == null || value === false || value === true || value === '') return null;
  if (typeof value === 'object' && !isValidElement(value) && !Array.isArray(value) && 'content' in value && 'label' in value) {
    const v = value as { content: ReactNode; label: string; icon?: ReactNode };
    return { content: v.content, label: v.label, icon: v.icon ?? null };
  }
  return { content: value as ReactNode, label: null, icon: null };
}

/** Mit Mitte teilen sich die Ecken den Rest gleich (Mitte bleibt mittig); ohne Mitte nehmen sie ihre Breite. */
function sideClass(center: SlotConfig | null): string {
  return center != null ? 'flex-1 basis-0' : 'flex-auto';
}

const BUTTON_PART = 'button';
type Part = VeitStageSlot | typeof BUTTON_PART;
const PARTS: readonly Part[] = [...VEIT_STAGE_SLOTS, BUTTON_PART];

export type VeitStageButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'title'> & {
  /** Zugänglicher Name und Tooltip. */
  label: string;
  icon: ReactNode;
  /** Umschalter: `aria-pressed` und gedrückt-Optik. */
  pressed?: boolean;
};

const GLASS = 'border border-glass-border bg-glass text-glass-foreground shadow-glass backdrop-blur-glass';

/** In einer `VeitStageGroup` trägt die Gruppe das Glas; die Knöpfe sind flach. */
const VeitStageGroupContext = createContext(false);

/** Runder Knopf im Glas-Stil für Overlays auf Bühnen und Karten (36 px, Touch 44 px). */
export const VeitStageButton = forwardRef<HTMLButtonElement, VeitStageButtonProps>(function VeitStageButton(
  { label, icon, pressed, className = '', type = 'button', ...rest },
  ref,
) {
  const grouped = useContext(VeitStageGroupContext);
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={`${grouped ? 'text-glass-foreground' : `${GLASS} rounded-xl`} inline-flex size-overlay-target shrink-0 touch-manipulation items-center justify-center transition-colors hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 aria-pressed:border-primary/50 aria-pressed:text-primary pointer-coarse:size-overlay-target-coarse ${className}`.trim()}
      {...rest}
    >
      {icon}
    </button>
  );
});

/**
 * Glas-Gruppe für zusammengehörige Overlay-Knöpfe (z. B. Zoom +/−): eine Fläche, Knöpfe ohne eigenen Rand.
 * `orientation="vertical"` stapelt sie.
 */
export function VeitStageGroup({
  children,
  orientation = 'vertical',
  ariaLabel,
  className = '',
}: {
  children: ReactNode;
  orientation?: 'vertical' | 'horizontal';
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`${GLASS} flex shrink-0 overflow-hidden rounded-xl ${orientation === 'vertical' ? 'flex-col divide-y' : 'flex-row divide-x'} divide-glass-border ${className}`.trim()}
    >
      <VeitStageGroupContext.Provider value>{children}</VeitStageGroupContext.Provider>
    </div>
  );
}

/** Glas-Feld für Text-Overlays (Name, Messwert, Hinweis). */
export function VeitStagePanel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`${GLASS} flex min-w-0 items-center gap-2 rounded-xl px-3 py-1.5 text-sm ${className}`.trim()}>{children}</div>;
}

function CollapsedSlot({ slot, config, texts }: { slot: VeitStageSlot; config: SlotConfig; texts: VeitStageTexts }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useVeitPopupHistory(open, () => setOpen(false));
  useEffect(() => {
    if (!open) return;
    const onDown = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  const bottom = slot.startsWith('bottom');
  const align = slot.endsWith('End') ? 'end-0' : slot.endsWith('Start') ? 'start-0' : 'start-1/2 -translate-x-1/2 rtl:translate-x-1/2';
  return (
    <div ref={ref} className="relative">
      <VeitStageButton
        label={config.label ?? texts.more}
        icon={config.icon ?? <Ellipsis className="size-4" aria-hidden />}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      />
      {open ? (
        <div className={`absolute z-10 w-max max-w-legend-overlay ${align} ${bottom ? 'bottom-full mb-2' : 'top-full mt-2'}`}>
          {config.content}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Fläche mit Overlay-Plätzen (Ecken, oben/unten Mitte, Werkzeuge) im Glas-Stil: 3D-Bühnen (Brass, Lampdesigner) und
 * Karten. Alle Overlays rücken um den von Panels verdeckten Rand (`useVeitDockInset()`) und um eine klebende
 * Aktionsleiste (`--veit-action-bar-h`) ein. Passt eine Zeile nicht, klappen Plätze mit `label` zu einem Knopf.
 */
export function VeitStage({
  topStart,
  topCenter,
  topEnd,
  bottomStart,
  bottomCenter,
  bottomEnd,
  tools,
  surface = 'stage',
  rounded = false,
  children,
  locale,
  texts: textsProp,
  className = '',
}: VeitStageProps) {
  const t = { ...veitStageTextsFor(locale), ...textsProp };
  const inset = useVeitDockInset();
  const expand = useVeitSurfaceContext()?.expand;
  // Klebende Bühne im Arbeitsbereich: „Vergrößern“ steht vorn in der unteren Startecke.
  const expandButton = expand ? (
    <VeitStageButton
      label={expand.label}
      pressed={expand.expanded}
      icon={expand.expanded ? <Minimize2 className="size-4" aria-hidden /> : <Maximize2 className="size-4" aria-hidden />}
      onClick={expand.toggle}
    />
  ) : null;
  const bottomStartConfig = slotConfig(bottomStart);
  const slots: Record<VeitStageSlot, SlotConfig | null> = {
    topStart: slotConfig(topStart),
    topCenter: slotConfig(topCenter),
    topEnd: slotConfig(topEnd),
    bottomStart:
      expandButton == null
        ? bottomStartConfig
        : {
            content: (
              <>
                {expandButton}
                {bottomStartConfig?.content}
              </>
            ),
            label: null,
            icon: null,
          },
    bottomCenter: slotConfig(bottomCenter),
    bottomEnd: slotConfig(bottomEnd),
  };
  const collapsible = VEIT_STAGE_SLOTS.filter((s) => slots[s]?.label != null);

  const { level, rootRef, measure } = useVeitFit<Part, string>({
    parts: PARTS,
    initial: '',
    resolve: ({ available, gap, parts }) => {
      const row = (names: readonly VeitStageSlot[]) =>
        resolveVeitStageCollapsed(
          names.map((slot) => ({
            slot,
            width: parts[slot],
            collapsedWidth: parts[BUTTON_PART],
            collapsible: slots[slot]?.label != null,
          })),
          available,
          gap,
        );
      return [...row(VEIT_STAGE_TOP_ROW), ...row(VEIT_STAGE_BOTTOM_ROW)].join(',');
    },
    deps: [collapsible.join(',')],
  });
  const collapsed = new Set(level.split(',').filter(Boolean) as VeitStageSlot[]);

  const layerStyle: CSSProperties = {
    paddingTop: `calc(var(--veit-overlay-inset) + ${inset.top}px)`,
    paddingRight: `calc(var(--veit-overlay-inset) + ${inset.right}px)`,
    paddingBottom: `calc(var(--veit-overlay-inset) + var(--veit-action-bar-h, 0px) + ${inset.bottom}px)`,
    paddingLeft: `calc(var(--veit-overlay-inset) + ${inset.left}px)`,
  };

  const renderSlot = (slot: VeitStageSlot, align: string) => {
    const config = slots[slot];
    // Nicht zuklappbare Plätze messen das echte Element; zuklappbare eine Messkopie (siehe unten).
    const inner =
      config == null ? null : collapsed.has(slot) ? (
        <CollapsedSlot slot={slot} config={config} texts={t} />
      ) : (
        config.content
      );
    return (
      <div className={`flex min-w-0 ${align}`} data-veit-stage-slot={slot}>
        {inner != null ? (
          <div ref={config?.label == null ? measure(slot) : undefined} className="pointer-events-auto flex w-max max-w-full min-w-0 items-start gap-2">
            {inner}
          </div>
        ) : null}
      </div>
    );
  };

  const hasTop = VEIT_STAGE_TOP_ROW.some((s) => slots[s] != null);
  const hasBottom = VEIT_STAGE_BOTTOM_ROW.some((s) => slots[s] != null);

  return (
    <div
      className={`relative isolate h-full min-h-0 w-full overflow-hidden ${surface === 'stage' ? 'bg-stage text-stage-foreground' : ''} ${rounded ? 'rounded-xl border border-stage-line' : ''} ${className}`.trim()}
    >
      <div className="absolute inset-0">{children}</div>
      <VeitMeasureHost>
        {collapsible.map((slot) => (
          <div key={slot} ref={measure(slot)} className="flex w-max items-start gap-2">
            {slots[slot]?.content}
          </div>
        ))}
        <div ref={measure(BUTTON_PART)} className="w-max">
          <VeitStageButton label="" icon={<Ellipsis className="size-4" aria-hidden />} tabIndex={-1} />
        </div>
      </VeitMeasureHost>
      <div
        ref={rootRef as RefObject<HTMLDivElement>}
        className="pointer-events-none absolute inset-0 z-10 flex flex-col gap-2"
        style={layerStyle}
      >
        <div className={`flex min-w-0 items-start gap-2 ${hasTop ? '' : 'hidden'}`}>
          {renderSlot('topStart', `${sideClass(slots.topCenter)} justify-start`)}
          {renderSlot('topCenter', 'shrink justify-center')}
          {renderSlot('topEnd', `${sideClass(slots.topCenter)} justify-end`)}
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-end">
          {tools ? <div className="pointer-events-auto flex max-h-full flex-col gap-2">{tools}</div> : null}
        </div>
        <div className={`flex min-w-0 items-end gap-2 ${hasBottom ? '' : 'hidden'}`}>
          {renderSlot('bottomStart', `${sideClass(slots.bottomCenter)} justify-start`)}
          {renderSlot('bottomCenter', 'shrink justify-center')}
          {renderSlot('bottomEnd', `${sideClass(slots.bottomCenter)} justify-end`)}
        </div>
      </div>
    </div>
  );
}
