export type VeitPhotoSource = 'camera' | 'library';

/** Ein gewähltes Foto, fertig zum Hochladen. */
export type VeitPickedPhoto = { blob: Blob; name: string };

/** `null`: abgebrochen. `denied`: Kamera bzw. Fotos sind in den Einstellungen des Telefons gesperrt. */
export type VeitPhotoPick = VeitPickedPhoto | 'denied' | null;

export type PhotoPicker = {
  /** Was dieses Gerät anbietet; auf dem Rechner nur Dateien. */
  sources: () => readonly VeitPhotoSource[];
  pick: (source: VeitPhotoSource) => Promise<VeitPhotoPick>;
};
