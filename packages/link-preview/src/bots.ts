/**
 * Programme, die für eine Linkvorschau (Messenger, soziale Netze) oder einen Suchindex eine Seite abrufen und dabei
 * kein JavaScript ausführen. Gleiche Liste wie die nginx-Map in `nginx/veit-link-preview.conf` (ein Test hält beide
 * gleich). Signal ruft Vorschauen als `WhatsApp/2` ab, iMessage als `facebookexternalhit` und `Twitterbot`.
 */
export const LINK_PREVIEW_BOTS = [
  "facebookexternalhit",
  "facebookcatalog",
  "facebot",
  "meta-externalagent",
  "whatsapp",
  "twitterbot",
  "telegrambot",
  "slackbot",
  "slack-imgproxy",
  "discordbot",
  "linkedinbot",
  "pinterestbot",
  "skypeuripreview",
  "microsoftpreview",
  "redditbot",
  "embedly",
  "iframely",
  "vkshare",
  "xing-contenttabreceiver",
  "mastodon",
  "pleroma",
  "misskey",
  "bluesky",
  "cardyb",
  "matrix-org",
  "viber",
  "snapchat",
  "applebot",
  "googlebot",
  "google-inspectiontool",
  "bingbot",
  "duckduckbot",
  "yandexbot",
] as const;

const BOT_RE = new RegExp(LINK_PREVIEW_BOTS.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "i");

/** Holt dieser User-Agent eine Linkvorschau (oder indexiert), ohne JavaScript auszuführen? */
export function isLinkPreviewBot(userAgent: string | null | undefined): boolean {
  return !!userAgent && BOT_RE.test(userAgent);
}
