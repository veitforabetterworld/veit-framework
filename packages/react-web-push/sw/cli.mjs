#!/usr/bin/env node
/**
 * Writes the service worker for Web Push into the host's public folder (generated, not versioned), like
 * `veit-app-icons` writes the icons:
 *   veit-web-push-sw --out public [--api /api/v1] [--icon /icon-192.png] [--badge /icon-192.png] [--file sw.js]
 *
 * The worker shows the payloads of '@veit/web-push' (title, body, url, tag, icon, badge, requireInteraction,
 * timestamp, data), opens or focuses the app on a click (an open window gets a message for routing inside the
 * single-page app, see useVeitWebPushOpen) and registers a renewed subscription under {api}/me/push/subscriptions.
 * It has no fetch handler: requests go to the network as without it (the app shell for starting without a connection
 * comes from the Vite plugin, ../vite.mjs, which replaces this file in the build). In an Android TWA, Chrome delegates the
 * notifications to the app (Bubblewrap's DelegationService).
 */
import fs from 'node:fs';
import path from 'node:path';
import { serviceWorkerSource } from './source.mjs';

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const out = arg('out');
if (!out) {
  console.error('veit-web-push-sw: --out <dir> fehlt');
  process.exit(1);
}
const config = {
  api: arg('api', '/v1').replace(/\/$/, ''),
  icon: arg('icon', '/icon-192.png'),
  badge: arg('badge', '/icon-192.png'),
};

const source = serviceWorkerSource(config);

const file = path.join(out, arg('file', 'sw.js'));
fs.mkdirSync(out, { recursive: true });
const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
if (before !== source) {
  fs.writeFileSync(file, source, 'utf8');
  console.log(`veit-web-push-sw: ${file}`);
}
