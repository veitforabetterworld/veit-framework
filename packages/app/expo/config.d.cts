import type { ExpoConfig } from 'expo/config';

export type VeitExpoOptions = {
  /** Name unter dem Symbol. */
  name: string;
  /** Paketname und Adressschema, z. B. `de.plenivo.mapvesa`. Nach der ersten Veröffentlichung unveränderlich. */
  id: string;
  /** Standard: letzter Teil von `id`. */
  slug?: string;
  version?: string;
  /** Adresse der Webseite; `VEIT_APP_URL` geht vor. */
  url: string;
  /** Hintergrund beim Start und Farbe der Mitteilungen. */
  colors: { light: string; dark: string; primary: string };
  /** Bild von `veit-app-icons`. */
  icon: string;
  /** Einfarbiges Bild für die Statusleiste. */
  notificationIcon?: string;
  /** Anfänge von Adressen, die die App statt des Browsers öffnet, z. B. `/maps/` (braucht `assetlinks.json`). */
  links?: string[];
  permissions?: string[];
  plugins?: NonNullable<ExpoConfig['plugins']>;
};

/** Inhalt von `app.config.ts`: `export default veitExpoConfig({ … })`. */
export function veitExpoConfig(options: VeitExpoOptions): ExpoConfig;
