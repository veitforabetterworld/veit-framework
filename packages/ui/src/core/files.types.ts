export type VeitPickedFile = Blob & { name: string };

export type VeitFiles = {
  /** Eine Datei wählen, direkt aus einem Tippen rufen; `null`: abgebrochen. `accept`: Endungen, das System der App zeigt alle Dateien. */
  pick: (accept: string) => Promise<VeitPickedFile | null>;
  /** Text oder fertige Datei (PDF, Tabelle). Browser: lädt herunter. App: zum Teilen oder Speichern. */
  save: (content: string | Blob, fileName: string, mime: string) => Promise<void>;
};
