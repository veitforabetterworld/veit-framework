/** Minimum pointer movement (px) before a mouse/stylus drag starts (avoids accidental drags). */
export const VEIT_DND_POINTER_DISTANCE = 8;

/** Touch: short hold (ms) before drag; distinguishes drag from scroll (slightly above „tap“ reaction). */
export const VEIT_DND_TOUCH_DELAY_MS = 280;

/** Touch: allowed finger movement (px) during the hold phase. */
export const VEIT_DND_TOUCH_TOLERANCE_PX = 8;

/**
 * Auf Drag-Flächen mit dnd-kit-`listeners` (via {@link veitSortableSurfaceClassName}).
 * `touch-manipulation` lässt vertikales/horizontales Pan für verschachtelte Scroll-Areas zu
 * (`touch-none` blockiert natives Scrollen unter dem Finger, z. B. Kanban-Spalten).
 * Touch-Drag bleiben über {@link useVeitDndSensors} TouchSensor (`delay` / `tolerance`) gekoppelt.
 */
export const VEIT_DRAG_SURFACE_TOUCH_CLASS = 'touch-manipulation';

/*
 * Gesten auf Flächen und Wischen (Grundregel 6: fest im Framework, nicht per Prop änderbar).
 * Halten und Toleranz auf Touch sind dieselben Werte wie bei Sortierlisten.
 */

/** Maus/Stift: Bewegung (px), ab der auf einer Fläche gezogen statt geklickt wird. */
export const VEIT_GESTURE_POINTER_DRAG_PX = 4;

/** Rand-Schwenk: Breite des Randes (px), in dem die Ansicht beim Ziehen mitschwenkt. */
export const VEIT_GESTURE_EDGE_PX = 32;

/** Rand-Schwenk: höchstes Tempo (px je Bild) ganz am Rand. */
export const VEIT_GESTURE_EDGE_SPEED_PX = 14;

/** Mausrad: Zoom je Pixel `deltaY` (exponentiell, 100 px ≈ Faktor 1,16). */
export const VEIT_GESTURE_WHEEL_ZOOM_PER_PX = 0.0015;

/** Grenzen des Zooms, wenn der Host keine angibt. */
export const VEIT_GESTURE_MIN_ZOOM = 0.2;
export const VEIT_GESTURE_MAX_ZOOM = 4;

/** Wischen: Bewegung (px), nach der die Richtung entschieden wird. */
export const VEIT_SWIPE_SLOP_PX = 10;

/** Wischen: waagrecht nur, wenn |dx| mehr als dieses Vielfache von |dy| ist (sonst gewinnt das Scrollen). */
export const VEIT_SWIPE_AXIS_RATIO = 1.2;

/** Wischen: Strecke (px) zum Weiterschalten, höchstens dieser Anteil der Breite. */
export const VEIT_SWIPE_COMMIT_PX = 80;
export const VEIT_SWIPE_COMMIT_RATIO = 0.35;

/** Wischen: schneller Wisch (px/ms) schaltet schon ab `VEIT_SWIPE_FLING_MIN_PX`. */
export const VEIT_SWIPE_FLING_PX_PER_MS = 0.4;
export const VEIT_SWIPE_FLING_MIN_PX = 24;

/** Wischen ohne Nachbarn: der Inhalt folgt nur zu diesem Anteil (Gummiband). */
export const VEIT_SWIPE_RESISTANCE = 0.25;

/** Wischen: Dauer der Rückfederung (ms); bei `prefers-reduced-motion` ohne Animation. */
export const VEIT_SWIPE_SPRING_MS = 200;

/** Langes Drücken (Touch/Stift): Haltezeit (ms), nach der z. B. die Auswahl in einer Liste beginnt. */
export const VEIT_LONG_PRESS_MS = 500;
