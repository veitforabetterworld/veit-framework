/**
 * Texte des Pakets, für alle Sprachen aus `VEIT_LOCALES` im Paket: Sprachschalter, Ladeanzeige und die allgemeinen
 * Fehlertexte, die jede App braucht. Apps nehmen sie nicht in ihren Katalog auf; wer anders formulieren will, ordnet
 * den Code in `codes` von `veitErrorText` einem eigenen Text zu.
 */
export type VeitI18nTexts = {
  /** Beschriftung des Sprachschalters (Screenreader und Tooltip). */
  language: string;
  /** Ladeanzeige, solange die Texte einer nicht gebündelten Sprache vom Textdienst kommen. */
  loading: string;
  /** Fehler ohne eigenen Text. */
  internal: string;
  /** Keine Antwort vom Server (offline, DNS, CORS). */
  network: string;
  /** Der Server antwortet mit 5xx ohne Code. */
  server_unavailable: string;
  validation: string;
  /** `{fields}`: Namen der Felder, durch Komma getrennt. */
  validation_fields: string;
  not_found: string;
  rate_limited: string;
};

export const veitI18nTexts: Record<string, VeitI18nTexts> = {
  de: {
    language: 'Sprache',
    loading: 'Lädt…',
    internal: 'Etwas ist schiefgegangen. Bitte versuche es noch einmal.',
    network: 'Keine Verbindung zum Server. Bist du online?',
    server_unavailable: 'Der Server antwortet gerade nicht. Bitte versuche es gleich noch einmal.',
    validation: 'Bitte prüfe deine Eingaben.',
    validation_fields: 'Bitte prüfe: {fields}.',
    not_found: 'Nicht gefunden.',
    rate_limited: 'Zu viele Versuche. Bitte warte ein paar Minuten.',
  },
  en: {
    language: 'Language',
    loading: 'Loading…',
    internal: 'Something went wrong. Please try again.',
    network: 'No connection to the server. Are you online?',
    server_unavailable: 'The server is not answering right now. Please try again shortly.',
    validation: 'Please check your input.',
    validation_fields: 'Please check: {fields}.',
    not_found: 'Not found.',
    rate_limited: 'Too many attempts. Please wait a few minutes.',
  },
  fr: {
    language: 'Langue',
    loading: 'Chargement…',
    internal: 'Une erreur s’est produite. Veuillez réessayer.',
    network: 'Pas de connexion au serveur. Êtes-vous en ligne ?',
    server_unavailable: 'Le serveur ne répond pas pour le moment. Veuillez réessayer dans un instant.',
    validation: 'Veuillez vérifier votre saisie.',
    validation_fields: 'Veuillez vérifier : {fields}.',
    not_found: 'Introuvable.',
    rate_limited: 'Trop de tentatives. Veuillez patienter quelques minutes.',
  },
  es: {
    language: 'Idioma',
    loading: 'Cargando…',
    internal: 'Algo salió mal. Inténtalo de nuevo.',
    network: 'No hay conexión con el servidor. ¿Estás conectado?',
    server_unavailable: 'El servidor no responde en este momento. Inténtalo de nuevo en breve.',
    validation: 'Revisa los datos introducidos.',
    validation_fields: 'Revisa: {fields}.',
    not_found: 'No encontrado.',
    rate_limited: 'Demasiados intentos. Espera unos minutos.',
  },
  it: {
    language: 'Lingua',
    loading: 'Caricamento…',
    internal: 'Qualcosa è andato storto. Riprova.',
    network: 'Nessuna connessione al server. Sei online?',
    server_unavailable: 'Il server non risponde al momento. Riprova tra poco.',
    validation: 'Controlla i dati inseriti.',
    validation_fields: 'Controlla: {fields}.',
    not_found: 'Non trovato.',
    rate_limited: 'Troppi tentativi. Attendi qualche minuto.',
  },
  pl: {
    language: 'Język',
    loading: 'Ładowanie…',
    internal: 'Coś poszło nie tak. Spróbuj ponownie.',
    network: 'Brak połączenia z serwerem. Czy masz dostęp do internetu?',
    server_unavailable: 'Serwer w tej chwili nie odpowiada. Spróbuj ponownie za chwilę.',
    validation: 'Sprawdź wprowadzone dane.',
    validation_fields: 'Sprawdź: {fields}.',
    not_found: 'Nie znaleziono.',
    rate_limited: 'Zbyt wiele prób. Odczekaj kilka minut.',
  },
  nl: {
    language: 'Taal',
    loading: 'Laden…',
    internal: 'Er is iets misgegaan. Probeer het opnieuw.',
    network: 'Geen verbinding met de server. Ben je online?',
    server_unavailable: 'De server reageert op dit moment niet. Probeer het zo opnieuw.',
    validation: 'Controleer je invoer.',
    validation_fields: 'Controleer: {fields}.',
    not_found: 'Niet gevonden.',
    rate_limited: 'Te veel pogingen. Wacht een paar minuten.',
  },
  cs: {
    language: 'Jazyk',
    loading: 'Načítání…',
    internal: 'Něco se pokazilo. Zkuste to prosím znovu.',
    network: 'Žádné spojení se serverem. Jste online?',
    server_unavailable: 'Server momentálně neodpovídá. Zkuste to prosím za chvíli.',
    validation: 'Zkontrolujte prosím zadané údaje.',
    validation_fields: 'Zkontrolujte prosím: {fields}.',
    not_found: 'Nenalezeno.',
    rate_limited: 'Příliš mnoho pokusů. Počkejte prosím několik minut.',
  },
};

/** Texte für eine Sprache; Sprachen ohne eigene Texte bekommen Englisch. */
export function veitI18nTextsFor(locale: string): VeitI18nTexts {
  return veitI18nTexts[locale] ?? veitI18nTexts[locale.split('-')[0] ?? ''] ?? veitI18nTexts.en!;
}
