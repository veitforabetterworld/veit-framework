package de.veit.brouter.web;

import org.teavm.jso.JSMethod;
import org.teavm.jso.JSObject;
import org.teavm.jso.JSProperty;
import org.teavm.jso.typedarrays.Int8Array;

/** Datei des Aufrufers (OPFS im Browser, `fs` in Node); gelesen wird nur der gebrauchte Ausschnitt. */
public interface HostFile extends JSObject {
  @JSProperty
  int getSize();

  /** Liest ab `position` in `target` und liefert die Zahl gelesener Bytes. */
  @JSMethod
  int read(Int8Array target, int position);
}
