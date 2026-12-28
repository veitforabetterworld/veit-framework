import { CommonActions, createNavigationContainerRef, getStateFromPath, StackActions, useNavigation, useRoute, type LinkingOptions, type NavigationState } from '@react-navigation/native';
import { veitBackSettled } from '@veit/ui';
import { useMemo } from 'react';
import { Linking } from 'react-native';
import { mergedParams, parentPath, samePage, type PageParams, type VeitPages } from './pages.js';

type Stack = Record<string, PageParams | undefined>;
type Route = NavigationState<Stack>['routes'][number];

export const container = createNavigationContainerRef<Stack>();
export const NOT_FOUND = 'not-found';

let pages: VeitPages = {};
let config: LinkingOptions<Stack>['config'];
let markReady: () => void = () => undefined;
const ready = new Promise<void>((resolve) => (markReady = resolve));
export const navigationReady = () => markReady();

export function linkingFor(all: VeitPages, prefixes: string[]): LinkingOptions<Stack> {
  pages = all;
  config = { screens: { ...Object.fromEntries(Object.keys(all).map((path) => [path, path.slice(1)])), [NOT_FOUND]: '*' } };
  // Die Rückkehr vom Konto gehört der Anmeldung (`@veit/react-auth`).
  return { prefixes, config, filter: (url) => !/:\/(oauth2redirect|signed-out)/.test(url) };
}

export type VeitNavigateOptions = {
  /** Ersetzt die offene Seite: Zurück führt nicht mehr zu ihr. */
  replace?: boolean;
};

/**
 * Öffnet eine Seite der App (`/maps/3?element=5`), von überall. Liegt sie schon darunter, geht es zu ihr zurück, statt
 * sie ein zweites Mal zu öffnen. Volle Adressen (`https:`, `mailto:`) öffnen außerhalb.
 */
export async function veitNavigate(path: string, { replace = false }: VeitNavigateOptions = {}): Promise<void> {
  if (/^[a-z][a-z+.-]*:/i.test(path)) {
    await Linking.openURL(path);
    return;
  }
  await ready;
  await veitBackSettled();
  const found = getStateFromPath(path, config)?.routes[0];
  const target = { name: found?.name ?? NOT_FOUND, params: found?.params as PageParams | undefined };
  const { routes } = container.getRootState()!;
  const at = routes.findIndex((route) => samePage(route as Route & { params?: PageParams }, target));
  if (at === -1) {
    container.dispatch(replace ? StackActions.replace(target.name, target.params) : StackActions.push(target.name, target.params));
    return;
  }
  const open = routes[at]!;
  if (at < routes.length - 1) container.dispatch(StackActions.pop(routes.length - 1 - at));
  if (open.params || target.params) container.dispatch({ ...CommonActions.setParams(mergedParams(open.params as PageParams | undefined, target.params)), source: open.key });
}

/** Die Seite, in der die Komponente steht. */
export function useVeitPage<Key extends string = string>() {
  const navigation = useNavigation();
  const route = useRoute();
  const params = route.params as PageParams | undefined;
  return useMemo(
    () => ({
      /** Teile der Adresse: `:id` und alles hinter `?`, als Text. */
      params: (params ?? {}) as Partial<Record<Key, string>>,
      /** Ändert Teile der Adresse, ohne die Seite zu wechseln; `undefined` entfernt. */
      setParams: (next: Partial<Record<Key, string | undefined>>) => navigation.setParams(next as never),
      /** Eine Seite zurück; nach einem Link von außen zur Seite darüber (`/maps/3` → `/maps`). */
      back: async () => {
        await veitBackSettled();
        if (navigation.canGoBack()) navigation.goBack();
        else await veitNavigate(parentPath(pages, fillPath(route.name, params)), { replace: true });
      },
      isHome: route.name === '/',
    }),
    [navigation, route.name, params],
  );
}

const fillPath = (pattern: string, params: PageParams | undefined) => pattern.replace(/:(\w+)/g, (_, key: string) => encodeURIComponent(params?.[key] ?? ''));
