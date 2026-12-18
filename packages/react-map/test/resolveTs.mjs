/**
 * Nur für `pnpm test`: Node lädt TypeScript selbst (Typen entfernen), findet aber `./x.js` nicht, wenn die Quelle
 * `./x.ts` heißt (so importiert `@veit/map` seine Quellen). Dieser Hook versucht dann `./x.ts`.
 */
import { register } from 'node:module';

const hook = `
export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (error) {
    if (error?.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && specifier.endsWith('.js')) {
      return next(specifier.slice(0, -3) + '.ts', context);
    }
    throw error;
  }
}
`;

register(`data:text/javascript,${encodeURIComponent(hook)}`);
