import { mapOutput } from './output';

/** Druckt eine fertige HTML-Seite im Maß `page`. Browser: Druckdialog, der auch als PDF speichert. App: PDF zum Teilen. */
export const printVeitHtml = mapOutput.print;
