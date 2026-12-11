import { DndContext, type DndContextProps } from '@dnd-kit/core';
import { useVeitDndSensors } from './useVeitDndSensors.js';

export type VeitDndContextProps = DndContextProps;

/**
 * Same as `DndContext` with default sensors (pointer + touch + keyboard for sortable).
 * Pass `sensors` to override.
 *
 * Die unsichtbaren Hilfen für Screenreader (Anleitung, Live-Region) hängt dnd-kit sonst an die Stelle des Kontexts.
 * Liegt der Kontext in einer Tabellenzeile oder Liste (Spalten sortieren im `VeitDataTable`-Kopf), wäre das ein
 * `<div>` in `<tr>`; deshalb gehen sie standardmäßig per Portal an `document.body` (`accessibility.container`).
 */
export function VeitDndContext({ sensors, accessibility, ...rest }: VeitDndContextProps) {
  const defaultSensors = useVeitDndSensors();
  const container = typeof document === 'undefined' ? undefined : document.body;
  return <DndContext sensors={sensors ?? defaultSensors} accessibility={{ container, ...accessibility }} {...rest} />;
}
