const veitPhotoTexts = {
  de: {
    photo: 'Foto',
    add: 'Foto hinzufügen',
    show: 'Foto ansehen',
    camera: 'Foto aufnehmen',
    library: 'Foto auswählen',
    replace: 'Ersetzen',
    removeTitle: 'Foto löschen?',
    denied: 'Die Kamera ist gesperrt. Erlaube sie in den Einstellungen des Telefons.',
  },
  en: {
    photo: 'Photo',
    add: 'Add photo',
    show: 'View photo',
    camera: 'Take photo',
    library: 'Choose photo',
    replace: 'Replace',
    removeTitle: 'Delete the photo?',
    denied: 'The camera is blocked. Allow it in the phone settings.',
  },
};

export const photoTexts = (locale: string) => veitPhotoTexts[locale.toLowerCase().startsWith('de') ? 'de' : 'en'];
