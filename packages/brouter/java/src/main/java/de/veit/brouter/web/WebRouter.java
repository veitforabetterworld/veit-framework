package de.veit.brouter.web;

import java.io.File;

import org.teavm.jso.JSExport;
import org.teavm.jso.typedarrays.Float64Array;
import org.teavm.runtime.fs.VirtualFileSystemProvider;

import de.veit.brouter.RouterCore;

/** Einstieg für den Browser. */
public final class WebRouter {
  private WebRouter() {
  }

  public static void main(String[] args) {
  }

  @JSExport
  public static void init(HostFileOpener opener) {
    VirtualFileSystemProvider.setInstance(new HostFileSystem(opener));
  }

  @JSExport
  public static String route(String profile, Float64Array lngLats, int memoryMb) {
    double[] points = new double[lngLats.getLength()];
    for (int i = 0; i < points.length; i++) points[i] = lngLats.get(i);
    return RouterCore.route(new File("/profiles/" + profile + ".brf"), new File("/segments"), points, memoryMb);
  }
}
