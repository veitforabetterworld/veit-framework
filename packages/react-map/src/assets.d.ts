/** Vite: Import mit `?url` liefert die URL der gebündelten Datei. */
declare module '*?url' {
  const url: string;
  export default url;
}

/** Vite: Import mit `?worker&url` baut den Worker als eigenes Bundle (`.js`) und liefert dessen URL. */
declare module '*?worker&url' {
  const url: string;
  export default url;
}
