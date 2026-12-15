import type { BasemapDefinition } from '@veit/map';
import { VeitButton } from '@veit/react-controls';

export type BasemapSwitcherProps = {
  basemaps: readonly BasemapDefinition[];
  value: string;
  onChange: (id: string) => void;
  /** Accessible name of the list. */
  label?: string;
  /** Map center `[lng, lat]`: thumbnails that depend on the place (cadastral map of the state) follow it. */
  center?: [lng: number, lat: number];
  className?: string;
};

function Check() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="size-3" aria-hidden>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

/**
 * Liste zum Wählen des Kartenhintergrunds: Vorschaubild, Name und eine Zeile Beschreibung je Hintergrund, der gewählte
 * mit Rahmen und Häkchen. Der Host hält den Wert und speichert ihn, wo er will.
 */
export function BasemapSwitcher({ basemaps, value, onChange, label = 'Kartenhintergrund', center, className = '' }: BasemapSwitcherProps) {
  return (
    <div role="group" aria-label={label} className={`grid w-dock-medium max-w-full gap-1.5 ${className}`.trim()}>
      {basemaps.map((basemap) => {
        const selected = basemap.id === value;
        const preview = (center ? basemap.previewAt?.(center) : undefined) ?? basemap.preview;
        return (
          <VeitButton
            key={basemap.id}
            variant="ghost"
            aria-pressed={selected}
            className={`h-auto w-full justify-start gap-3 whitespace-normal rounded-lg border p-1.5 text-start ${
              selected ? 'border-primary bg-primary/10 ring-1 ring-primary' : 'border-transparent'
            }`}
            onClick={() => onChange(basemap.id)}
          >
            <span className="relative h-12 w-16 shrink-0 overflow-hidden rounded-md bg-muted">
              {preview ? <img src={preview} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" /> : null}
              {selected ? (
                <span className="absolute end-0.5 top-0.5 inline-flex rounded-full bg-primary p-0.5 text-primary-foreground">
                  <Check />
                </span>
              ) : null}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium leading-tight text-foreground">{basemap.label}</span>
              {basemap.description ? (
                <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{basemap.description}</span>
              ) : null}
            </span>
          </VeitButton>
        );
      })}
    </div>
  );
}
