# @veit/brouter

Routing ohne Internet mit [BRouter](https://github.com/abrensch/brouter) (MIT). Eine Engine für alle:

- **Browser und Node:** `assets/router.wasm`, mit TeaVM aus dem Java-Quelltext übersetzt. Braucht WebAssembly GC
  (Chrome 119, Firefox 120, Safari 18.2) und in der Content-Security-Policy `'wasm-unsafe-eval'`, kein `'unsafe-eval'`.
- **Android:** `assets/brouter-core.jar` mit demselben Einstieg (`de.veit.brouter.RouterCore`), eingebunden als Expo-Modul
  (`android/`). Die App ruft `createNativeRouter()` aus `@veit/brouter/native` auf; Expo findet das Modul, sobald `@veit/brouter`
  in ihrer `package.json` steht.

Die Kacheln (`E5_N45.rd5`, 5° × 5°) liest der Router stückweise über `open`, sie müssen nicht in den Speicher passen.
Er rechnet synchron: im Browser und auf dem Server in einem Worker verwenden.

```ts
import { createNodeRouter } from '@veit/brouter/node';
const router = await createNodeRouter('/pfad/zu/segments');
router.route([[8.697, 50.01], [8.72, 50.0]], 'car'); // Strecke, Dauer, Höhe, Abbiegehinweise, Straßenmerkmale
```

Das Autoprofil `car-vario` rechnet mit 120 km/h Zielgeschwindigkeit statt der 90 von BRouter; damit liegen die Fahrzeiten
nahe an OSRM.

Straßennamen enthält das Kachelformat nicht; Tempolimit und Straßenart stehen in `ways`.

`assets/` ist eingecheckt. Neu bauen (JDK 17+, Gradle 8): `pnpm --filter @veit/brouter build:engine`. Der Stand von BRouter
steht in `java/build.sh`, die Anpassungen in `java/patch/teavm.patch`. `test-data/` stammt aus den Testdaten von BRouter
(© OpenStreetMap-Mitwirkende, ODbL).
