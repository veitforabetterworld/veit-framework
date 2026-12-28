package de.veit.brouter;

import java.io.File;
import java.util.ArrayList;
import java.util.List;

import btools.router.FormatJson;
import btools.router.OsmNodeNamed;
import btools.router.RoutingContext;
import btools.router.RoutingEngine;

/** Gemeinsamer Kern für Browser (WebAssembly), Android und Server: gleiche Eingabe, gleiche Route. */
public final class RouterCore {
  /** Abbiegehinweise als Zahlenliste im GeoJSON (`voicehints`). */
  private static final int TURN_INSTRUCTIONS_JSON = 9;

  private RouterCore() {
  }

  /**
   * Route über alle Punkte (`lngLats` = lng, lat, lng, lat …) als GeoJSON von BRouter.
   * Fehler als `ERR ` mit dem Text der Engine; die Codes vergibt `src/result.ts`.
   *
   * @param memoryMb Obergrenze für dekodierte Kacheln
   */
  public static String route(File profile, File segments, double[] lngLats, int memoryMb) {
    RoutingContext context = new RoutingContext();
    context.localFunction = profile.getPath();
    context.turnInstructionMode = TURN_INSTRUCTIONS_JSON;
    context.memoryclass = memoryMb;
    List<OsmNodeNamed> waypoints = new ArrayList<>();
    for (int i = 0; i + 1 < lngLats.length; i += 2) {
      OsmNodeNamed point = new OsmNodeNamed();
      point.name = i == 0 ? "from" : i + 2 >= lngLats.length ? "to" : "via" + i / 2;
      point.ilon = 180000000 + (int) (lngLats[i] * 1000000 + 0.5);
      point.ilat = 90000000 + (int) (lngLats[i + 1] * 1000000 + 0.5);
      waypoints.add(point);
    }
    RoutingEngine engine = new RoutingEngine(null, null, segments, waypoints, context);
    engine.quite = true;
    engine.doRun(0);
    if (engine.getErrorMessage() != null) return "ERR " + engine.getErrorMessage();
    if (engine.getFoundTrack() == null) return "ERR no track found";
    return new FormatJson(context).format(engine.getFoundTrack());
  }
}
