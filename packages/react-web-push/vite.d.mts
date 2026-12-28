import type { Plugin } from 'vite';

export type VeitServiceWorkerOptions = {
  /** Base path of the API; never answered from the cache, except `keep`. */
  api: string;
  /** Icon of a notification without its own; default /icon-192.png. */
  icon?: string;
  badge?: string;
  /** Further path prefixes that always go to the network, e.g. pages the server renders. */
  network?: string[];
  /**
   * Files of the API whose address never gets another content (`path?query`): kept once they were loaded, the 600
   * latest and all vector graphics. The host removes them on sign-out with `clearVeitKeptFiles`.
   */
  keep?: RegExp[];
  /** Files of the build that are not needed without a connection. */
  skip?: RegExp[];
  file?: string;
};

export function veitServiceWorker(options: VeitServiceWorkerOptions): Plugin;
