/**
 * Klassen des Suchfelds. Zuhause ist jetzt `@veit/react-controls` (`veitSearchInputClass`, `VeitSearchInput`); diese
 * gleiche Kopie bleibt für `VeitSearchPickerPanel` und bestehende Importe, weil `@veit/react-dialog` nicht von
 * `@veit/react-controls` abhängt (umgekehrt schon). Ein Test dort prüft die Gleichheit.
 * @deprecated Hosts nehmen `VeitSearchInput` bzw. `veitSearchInputClass` aus `@veit/react-controls`.
 */
export function veitSearchInputClass(showIcon = true): string {
  return `input w-full text-sm${showIcon ? ' pl-8' : ''}`;
}
