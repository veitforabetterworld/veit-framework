/**
 * deploy/ecosystem.config.cjs im Projekt. Namen, Ports, Pfade und Env kommen aus der Instanz-Datei
 * (/etc/veit/<instanz>/instance.env); hier stehen nur die Prozesse.
 *
 * Lokal ausprobieren: VEIT_INSTANCE_FILE=./instance.env VEIT_RELEASE_DIR=$PWD pm2 start deploy/ecosystem.config.cjs
 */
const { instanceEcosystem } = require('../veit-framework/scripts/deploy/ecosystem.cjs');

module.exports = instanceEcosystem({
  apps: [
    // <INSTANCE>-api auf PORT_API (als PORT), HOST=127.0.0.1
    { role: 'api', cwd: 'apps/api', script: 'dist/server.js', port: 'PORT_API' },
    // <INSTANCE>-worker; der Worker liest seinen Health-Port aus WORKER_PORT
    { role: 'worker', cwd: 'apps/api', script: 'dist/worker.js', port: 'PORT_WORKER', portEnv: 'WORKER_PORT' },
    // Nicht-Node-Prozesse gehen auch, z. B. der Rust-Sprachserver von sprachassistent:
    // { role: 'voice', cwd: 'apps/voice', script: 'target/release/voice', interpreter: 'none', port: 'PORT_VOICE' },
  ],
});
