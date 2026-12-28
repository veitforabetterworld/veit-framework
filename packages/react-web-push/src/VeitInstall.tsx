import { VeitAlert, VeitButton, VeitIconButton } from '@veit/react-controls';
import { VeitPopup } from '@veit/react-dialog';
import { CirclePlus, MonitorSmartphone, Share, SquarePlus, X, type LucideIcon } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { installStore, installVeitApp, type VeitInstallState } from './installState.js';

export type VeitInstallTexts = {
  /** Button and menu entry. */
  install: string;
  hintTitle: string;
  hint: string;
  dismiss: string;
  stepShare: string;
  stepAdd: string;
  stepConfirm: string;
};

export const veitInstallTexts: Record<'de' | 'en', VeitInstallTexts> = {
  de: {
    install: 'App installieren',
    hintTitle: 'Als App nutzen',
    hint: 'Mit eigenem Symbol, im Vollbild und auch ohne Internet.',
    dismiss: 'Nicht mehr zeigen',
    stepShare: 'Tippe im Browser auf Teilen. Je nach Version steckt es hinter „…“.',
    stepAdd: 'Wähle „Zum Home-Bildschirm“.',
    stepConfirm: 'Tippe oben rechts auf „Hinzufügen“ und öffne die App vom Home-Bildschirm.',
  },
  en: {
    install: 'Install app',
    hintTitle: 'Use it as an app',
    hint: 'With its own icon, full screen and also without internet.',
    dismiss: 'Do not show again',
    stepShare: 'Tap Share in the browser. In some versions it is behind “…”.',
    stepAdd: 'Choose “Add to Home Screen”.',
    stepConfirm: 'Tap “Add” at the top right and open the app from the Home Screen.',
  },
};

/** For a menu entry: whether there is something to install, and the action. `VeitInstallGuide` must be mounted. */
export function useVeitInstall(): { state: VeitInstallState; available: boolean; install: () => void } {
  const { state } = useSyncExternalStore(installStore.subscribe, installStore.get, installStore.get);
  return { state, available: state === 'prompt' || state === 'ios', install: () => void installVeitApp() };
}

const STEPS: { icon: LucideIcon; text: 'stepShare' | 'stepAdd' | 'stepConfirm' }[] = [
  { icon: Share, text: 'stepShare' },
  { icon: SquarePlus, text: 'stepAdd' },
  { icon: CirclePlus, text: 'stepConfirm' },
];

/** The guide for iPhone and iPad, where a page cannot offer the installation itself. Mount it once in the app. */
export function VeitInstallGuide({ texts }: { texts: VeitInstallTexts }) {
  const { guideOpen } = useSyncExternalStore(installStore.subscribe, installStore.get, installStore.get);
  return (
    <VeitPopup open={guideOpen} onClose={installStore.closeGuide} title={texts.install} size="sm">
      <ol className="m-0 flex list-none flex-col gap-4 p-0">
        {STEPS.map(({ icon: Icon, text }, index) => (
          <li key={text} className="flex items-center gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-info/10 text-info">
              <Icon className="size-6" aria-hidden />
            </span>
            <span>
              {index + 1}. {texts[text]}
            </span>
          </li>
        ))}
      </ol>
    </VeitPopup>
  );
}

const DISMISSED_KEY = 'veit.install.dismissed';

function wasDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) !== null;
  } catch {
    return false;
  }
}

/** Box that offers the installation until the person installs the app or closes the box. */
export function VeitInstallHint({ texts, className }: { texts: VeitInstallTexts; className?: string }) {
  const { available, install } = useVeitInstall();
  const [dismissed, setDismissed] = useState(wasDismissed);
  if (!available || dismissed) return null;
  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      /* shown again next time */
    }
  };
  return (
    <VeitAlert
      variant="info"
      className={className}
      icon={<MonitorSmartphone className="mt-0.5 size-4 shrink-0 text-info" aria-hidden />}
      title={texts.hintTitle}
      action={<VeitIconButton size="sm" variant="ghost" label={texts.dismiss} icon={<X className="size-4" aria-hidden />} onClick={dismiss} />}
    >
      <p className="m-0 mb-2">{texts.hint}</p>
      <VeitButton size="sm" onClick={install}>
        {texts.install}
      </VeitButton>
    </VeitAlert>
  );
}
