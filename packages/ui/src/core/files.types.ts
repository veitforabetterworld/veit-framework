export type VeitPickedFile = Blob & { name: string };

export type VeitFiles = {
  /** Eine Datei wählen, direkt aus einem Tippen rufen; `null`: abgebrochen. `accept`: Endungen, das System der App zeigt alle Dateien. */
  pick: (accept: string) => Promise<VeitPickedFile | null>;
  /** Text als Datei. Browser: lädt herunter. App: zum Teilen oder Speichern. */
  save: (text: string, fileName: string, mime: string) => Promise<void>;
};
