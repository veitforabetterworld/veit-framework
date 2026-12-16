import { type MessageKey } from '../i18n/de';
import type { MessageKey as Key } from '../i18n/de';
import { useI18n } from '../i18n';

const keys: (MessageKey | Key)[] = ['hello'];
const labels = new Map<string, string>();

export function Home({ status }: { status: string }) {
  const { t, tf } = useI18n();
  const label = labels.get(status) ?? '';
  return (
    <main>
      <h1>{t('homeTitle')}</h1>
      <p>{tf(keys[0]!, { name: 'Ada' })}</p>
      <p>{label}</p>
    </main>
  );
}
