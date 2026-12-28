import type { VeitNativeSignIn } from '@veit/react-auth';

export type VeitEnv = {
  /** Adresse der App im Netz, z. B. `https://mapvesa.plenivo.de`: für die API und zum Teilen von Links. */
  origin: string;
  /** Nur in der App, für `createVeitAuth({ native })`. */
  signIn?: VeitNativeSignIn;
};
