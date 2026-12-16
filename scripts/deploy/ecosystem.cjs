/**
 * pm2-Ökosystem aus der Instanz-Datei. Das Projekt beschreibt nur seine Prozesse, Namen, Ports, Pfade und Env kommen
 * aus /etc/veit/<instanz>/instance.env:
 *
 *   // deploy/ecosystem.config.cjs im Projekt
 *   const { instanceEcosystem } = require('../veit-framework/scripts/deploy/ecosystem.cjs');
 *   module.exports = instanceEcosystem({
 *     apps: [
 *       { role: 'api', cwd: 'apps/api', script: 'dist/server.js', port: 'PORT_API' },
 *       { role: 'worker', cwd: 'apps/api', script: 'dist/worker.js', port: 'PORT_WORKER', portEnv: 'WORKER_PORT' },
 *     ],
 *   });
 *
 * Ergebnis je Prozess: name `<INSTANCE>-<role>`, cwd `<STATE_DIR>/current/<cwd>`, env mit NODE_ENV=production,
 * INSTANCE, APP, DOMAIN, STATE_DIR, HOST=127.0.0.1, PORT (bzw. portEnv) und DEPLOY_COMMIT. Geheimnisse landen nicht
 * in der pm2-Env (und damit nicht in `pm2 show` oder dump.pm2): Node liest `STATE_DIR/env` und die Instanz-Datei
 * selbst per `--env-file` (Node >= 20.6). Werte aus der pm2-Env haben Vorrang vor den Dateien, die Instanz-Datei
 * vor `STATE_DIR/env`.
 *
 * Welche Instanz: `VEIT_INSTANCE_FILE` oder `VEIT_INSTANCE` (dann /etc/veit/<name>/instance.env); release.sh setzt
 * beides. `VEIT_RELEASE_DIR` statt `<STATE_DIR>/current` für Tests oder einen Start aus dem Repo.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

/** Gleiche Regeln wie veit_parse_env_file in lib/instance.sh (KEY=WERT, Anführungszeichen, Kommentare, kein eval). */
function parseEnvFile(file) {
  const text = fs.readFileSync(file, 'utf8');
  const out = {};
  text.split(/\n/).forEach((raw, i) => {
    let line = raw.replace(/\r$/, '');
    if (/^\s*(#.*)?$/.test(line)) return;
    line = line.replace(/^\s+/, '').replace(/^export /, '');
    const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/.exec(line);
    if (!m) throw new Error(`${file}:${i + 1}: keine KEY=WERT-Zeile`);
    let value = m[2].replace(/^\s+/, '');
    const quoted = /^"([^"]*)"\s*(#.*)?$/.exec(value) || /^'([^']*)'\s*(#.*)?$/.exec(value);
    if (quoted) value = quoted[1];
    else if (/^["']/.test(value)) throw new Error(`${file}:${i + 1}: Anführungszeichen nicht geschlossen`);
    else value = value.replace(/\s#.*$/, '').replace(/\s+$/, '');
    out[m[1]] = value;
  });
  return out;
}

const DEFAULT_MEMORY_RESTART = '500M';

/**
 * Heap-Grenze für V8 aus max_memory_restart (drei Viertel davon, in MB). Ohne sie wächst der Heap bis weit über die
 * pm2-Grenze, bevor V8 gründlich aufräumt; mit ihr räumt V8 früher auf, statt dass pm2 den Prozess hart neu startet.
 * Eigenes --max-old-space-size in node_args hat Vorrang.
 */
function heapLimitMb(limit) {
  const m = /^(\d+(?:\.\d+)?)\s*([KMG])B?$/i.exec(String(limit).trim());
  if (!m) return null;
  const mb = Number(m[1]) * { K: 1 / 1024, M: 1, G: 1024 }[m[2].toUpperCase()];
  const heap = Math.floor(mb * 0.75);
  return heap >= 64 ? heap : null;
}

function instanceFile(env) {
  if (env.VEIT_INSTANCE_FILE) return env.VEIT_INSTANCE_FILE;
  if (env.VEIT_INSTANCE) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(env.VEIT_INSTANCE)) throw new Error(`ecosystem: ungültige Instanz ${env.VEIT_INSTANCE}`);
    return path.join(env.VEIT_ETC || '/etc/veit', env.VEIT_INSTANCE, 'instance.env');
  }
  throw new Error('ecosystem: VEIT_INSTANCE_FILE oder VEIT_INSTANCE setzen (release.sh macht das)');
}

/**
 * @param {{
 *   apps: Array<{
 *     role: string, cwd?: string, script: string, port?: string, portEnv?: string, args?: string | string[],
 *     interpreter?: string, env?: Record<string, string | number>, max_memory_restart?: string, [k: string]: unknown
 *   }>,
 *   env?: NodeJS.ProcessEnv,
 * }} options
 */
function instanceEcosystem(options) {
  const env = options.env || process.env;
  const file = instanceFile(env);
  const inst = parseEnvFile(file);
  for (const key of ['INSTANCE', 'APP', 'STATE_DIR']) {
    if (!inst[key]) throw new Error(`ecosystem: ${key} fehlt in ${file}`);
  }
  const releaseDir = env.VEIT_RELEASE_DIR || path.posix.join(inst.STATE_DIR, 'current');
  const envFiles = [path.posix.join(inst.STATE_DIR, 'env'), file].filter((f) => fs.existsSync(f));
  const roles = new Set();

  const apps = options.apps.map((app) => {
    const { role, cwd = '.', port, portEnv = 'PORT', env: extraEnv = {}, ...rest } = app;
    if (!/^[a-z0-9][a-z0-9-]*$/.test(role || '')) throw new Error(`ecosystem: ungültige role ${role}`);
    if (roles.has(role)) throw new Error(`ecosystem: role ${role} doppelt`);
    roles.add(role);
    const appEnv = {
      NODE_ENV: 'production',
      INSTANCE: inst.INSTANCE,
      APP: inst.APP,
      STATE_DIR: inst.STATE_DIR,
      HOST: '127.0.0.1',
      VEIT_INSTANCE_FILE: file,
      ...(inst.DOMAIN ? { DOMAIN: inst.DOMAIN } : {}),
      ...(env.DEPLOY_COMMIT ? { DEPLOY_COMMIT: env.DEPLOY_COMMIT } : {}),
    };
    if (port) {
      const value = inst[port];
      if (!/^[0-9]+$/.test(value || '')) throw new Error(`ecosystem: ${port} fehlt in ${file} (Prozess ${role})`);
      appEnv[portEnv] = value;
    }
    const nodeArgs = envFiles.map((f) => `--env-file=${f}`);
    const ownArgs = [].concat(rest.node_args || []);
    const heap = heapLimitMb(rest.max_memory_restart || DEFAULT_MEMORY_RESTART);
    if (heap && !ownArgs.some((a) => String(a).includes('--max-old-space-size'))) nodeArgs.push(`--max-old-space-size=${heap}`);
    const isNode = !rest.interpreter || /node$/.test(String(rest.interpreter));
    return {
      name: `${inst.INSTANCE}-${role}`,
      cwd: path.posix.join(releaseDir, cwd),
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: DEFAULT_MEMORY_RESTART,
      // Neustartschleifen bremsen; der Host-Check meldet sie.
      exp_backoff_restart_delay: 200,
      ...rest,
      ...(isNode ? { node_args: [...nodeArgs, ...ownArgs] } : {}),
      env: { ...appEnv, ...extraEnv },
    };
  });
  return { apps };
}

module.exports = { instanceEcosystem, parseEnvFile, heapLimitMb };
