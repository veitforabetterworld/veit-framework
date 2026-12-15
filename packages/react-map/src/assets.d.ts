/** Vite: Import mit `?url` liefert die URL der gebündelten Datei. */
declare module '*?url' {
  const url: string;
  export default url;
}
