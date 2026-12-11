// Für `node --test`: relative Importe mit `.js` auf die `.ts`/`.tsx`-Quelle auflösen (wie TypeScript mit NodeNext).
// Node entfernt die Typen selbst (Type Stripping); so laden Tests auch Module, die andere Module importieren.
import { register } from 'node:module';

register(new URL('./resolve-ts-hooks.mjs', import.meta.url));
