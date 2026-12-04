# Eigene Farben als Theme-Tokens

Braucht ein Projekt Farben, die `theme.css` nicht kennt (Marke, Kategorien, Shops, Status), legt es sie als benannte Tokens in seiner Brand-Datei an und macht sie über `@theme inline` zu Tailwind-Klassen. Andere Wege (eigene CSS-Regeln, `style=`, Farbwerte im Code) gibt es dafür nicht.

## 1. Tokens in der Brand-Datei, hell und dunkel

Dunkel ist Standard (`:root`), hell gilt über `[data-theme="light"]`. Welcher Modus aktiv ist, steuert allein `@veit/react-theme` ([packages/react-theme/README.md](../packages/react-theme/README.md)). Jeder Token steht in beiden Blöcken, auch wenn der Wert gleich bleibt (z. B. Markenfarben eines Shops). Zu jeder Fläche gehört eine Schriftfarbe `-foreground`; das Paar erreicht mindestens WCAG AA, also 4,5:1 für normalen Text (3:1 nur für großen Text ab 24 px bzw. 18,7 px fett und für Rahmen oder Symbole).

```css
/* apps/web/src/brand.css – nur Custom Properties, @font-face und @theme inline */
:root {
  --shop-edeka: #0051a2;
  --shop-edeka-foreground: #ffffff;
  --shop-lidl: #ffd500;
  --shop-lidl-foreground: #004f9e;
}

[data-theme="light"] {
  --shop-edeka: #0051a2;
  --shop-edeka-foreground: #ffffff;
  --shop-lidl: #ffd500;
  --shop-lidl-foreground: #004f9e;
}
```

Namen nach dem Muster `--<gruppe>-<id>` und `--<gruppe>-<id>-foreground`, bei Bedarf weitere Endungen wie `-edge` für eine Kante. Am Kopf der Datei steht in einem Kommentar, welche eigenen Tokens es gibt und wofür.

## 2. Tokens zu Tailwind-Farben machen

```css
@theme inline {
  --color-shop-edeka: var(--shop-edeka);
  --color-shop-edeka-foreground: var(--shop-edeka-foreground);
  --color-shop-lidl: var(--shop-lidl);
  --color-shop-lidl-foreground: var(--shop-lidl-foreground);
}
```

`inline` sorgt dafür, dass die Klassen auf die Variable zeigen und nicht auf ihren Wert beim Bauen. Hell und dunkel wechseln damit allein über `data-theme`; die Klassen bleiben dieselben. Jetzt gibt es `bg-shop-edeka`, `text-shop-edeka-foreground`, `border-shop-lidl` usw., auch mit Deckkraft (`bg-shop-lidl/20`).

## 3. Klassen-Map in TypeScript

Tailwind findet nur Klassen, die ausgeschrieben im Quelltext stehen. Klassennamen nicht zusammensetzen (`` `bg-shop-${id}` `` erzeugt keine CSS-Regel), sondern eine feste Map pflegen:

```ts
// apps/web/src/ui/shopTone.ts
export const SHOP_TONE: Record<ShopId, { band: string; dot: string }> = {
  edeka: { band: 'bg-shop-edeka text-shop-edeka-foreground', dot: 'bg-shop-edeka' },
  lidl: { band: 'bg-shop-lidl text-shop-lidl-foreground', dot: 'bg-shop-lidl' },
};
```

```tsx
<span className={`rounded px-2 py-1 ${SHOP_TONE[shop].band}`}>{name}</span>
```

`Record<Id, …>` lässt den Typecheck melden, wenn eine neue Id noch keine Farbe hat. Kein `style={{ background: … }}`; `no-custom-css.mjs` lehnt `style=` ab.

## Einzelfälle: `bg-(--var)`

Für eine einzelne Fläche, die nur an einer Stelle vorkommt (z. B. die Bühne hinter einer 3D-Ansicht), reicht der Token in der Brand-Datei und die Klasse `bg-(--stage)` ohne `@theme`-Eintrag. Für Farbsätze, die nach einer Id ausgewählt werden, ist das nicht gedacht: Die Klassen sind schlecht lesbar, die Map bräuchte trotzdem jede Variante ausgeschrieben, und Deckkraft-Varianten werden umständlich. Dann gilt der Weg oben.

## Prüfen

- `no-custom-css.mjs --allow-css brand.css`: In der Brand-Datei stehen nur Variablen (auch im `@theme inline`-Block) und `@font-face`; im Code kein `style=`, keine Arbitrary Values wie `bg-[#0051a2]` und keine Tailwind-Palettenfarben wie `bg-red-600`.
- Kontrast jedes Paares in beiden Modi mit einem Kontrastrechner prüfen, bevor die Farbe eingetragen wird.
- Im Browser beide Modi ansehen (mit `VeitThemeSwitch` umschalten bzw. `data-theme` am `<html>` auf `light` oder `dark` setzen).
