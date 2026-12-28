package de.veit.brouter.web;

import org.teavm.jso.JSFunctor;
import org.teavm.jso.JSObject;

/** Liefert eine Datei zu `profiles/x.brf` oder `segments/E5_N45.rd5`, sonst `null`. */
@JSFunctor
public interface HostFileOpener extends JSObject {
  HostFile open(String path);
}
