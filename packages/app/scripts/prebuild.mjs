#!/usr/bin/env node
// veit-android-prebuild [branding/app-icons.json]: erzeugt `android/` neu, mit den Symbolen aus dem Logo des Projekts.
import { generateAppIcons } from '@veit/app-icons';
import { spawnSync } from 'node:child_process';
import { globSync, rmSync } from 'node:fs';

const icons = process.argv[2] ?? '../../branding/app-icons.json';
rmSync('android', { recursive: true, force: true });
// Expo liest das große Symbol für den Startbildschirm ein und legt danach eigene Launcher-Symbole an: vorher und nachher.
generateAppIcons(icons, { only: 'android' });
const { status } = spawnSync('npx', ['expo', 'prebuild', '--platform', 'android', '--no-install'], { stdio: 'inherit', env: { ...process.env, CI: '1' } });
if (status !== 0) process.exit(status ?? 1);
generateAppIcons(icons, { only: 'android' });
for (const file of globSync('android/app/src/main/res/mipmap-*/ic_launcher*.webp')) rmSync(file);
