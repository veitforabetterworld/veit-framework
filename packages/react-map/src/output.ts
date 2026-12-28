import { webMapImage } from '@veit/map/web';
import type { MapOutput } from './output.types.js';
import './webMapSetup.js';

export const mapOutput: MapOutput = {
  image: webMapImage,
  print: async (html) => {
    const frame = document.createElement('iframe');
    Object.assign(frame.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
    frame.srcdoc = html;
    const loaded = new Promise((resolve) => frame.addEventListener('load', resolve, { once: true }));
    document.body.append(frame);
    await loaded;
    const view = frame.contentWindow!;
    await Promise.allSettled([...view.document.images].map((image) => image.decode()));
    // Safari meldet das Ende nicht immer; spätestens der nächste Druck räumt den alten Rahmen weg.
    lastFrame?.remove();
    lastFrame = frame;
    view.addEventListener('afterprint', () => frame.remove());
    view.focus();
    view.print();
  },
  save: async (text, fileName, mime) => {
    const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  pick: (accept) =>
    new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.addEventListener('cancel', () => resolve(null));
      input.addEventListener('change', () => resolve(input.files?.[0] ?? null));
      input.click();
    }),
};

let lastFrame: HTMLIFrameElement | null = null;
