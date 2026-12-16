import { homeDe } from './areas/home.de';

export const de = { ...homeDe, hello: 'Hallo {name}' } as const;
export type MessageKey = keyof typeof de;
