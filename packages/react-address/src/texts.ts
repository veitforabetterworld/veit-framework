const texts = {
  de: { street: 'Straße und Hausnummer', postalCode: 'PLZ', city: 'Ort', country: 'Land', extra: 'Adresszusatz' },
  en: { street: 'Street and number', postalCode: 'Postcode', city: 'City', country: 'Country', extra: 'Address line 2' },
};
export const addressTextsFor = (locale: string) => texts[locale.toLowerCase().startsWith('de') ? 'de' : 'en'];
