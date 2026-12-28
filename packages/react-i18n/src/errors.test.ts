import { VeitApiError } from '@veit/react-auth/core';
import { describe, expect, it } from 'vitest';

import { veitErrorDetail, veitErrorText } from './errors.js';

const app = {
  code: (code: string) => ({ 'lamp.not_found': 'Lampe fehlt.' })[code],
  field: (name: string) => ({ name: 'Name' })[name],
  locale: 'de',
};

describe('veitErrorText', () => {
  it('nimmt zuerst den Text der App', () => {
    expect(veitErrorText(new VeitApiError(404, 'lamp.not_found'), app)).toBe('Lampe fehlt.');
  });

  it('fällt auf die Texte des Auth-Servers zurück', () => {
    expect(veitErrorText(new VeitApiError(401, 'auth.invalid_credentials'), app)).toBe('E-Mail oder Passwort ist falsch.');
    expect(veitErrorText({ code: 'auth.invalid_credentials' }, { locale: 'en' })).toBe('E-mail or password is wrong.');
  });

  it('liest den Code eines oRPC-Fehlers aus data', () => {
    expect(veitErrorText({ code: 'BAD_REQUEST', status: 400, data: { code: 'lamp.gone' } }, { code: (code) => (code === 'lamp.gone' ? 'Weg.' : undefined) })).toBe('Weg.');
    expect(veitErrorText({ code: 'NOT_FOUND', status: 404, data: { code: 'not_found' } }, { locale: 'de' })).toBe(veitErrorText({ code: 'not_found' }, { locale: 'de' }));
  });

  it('nennt die Felder einer Validierung', () => {
    const error = new VeitApiError(400, 'validation', [], { fields: ['name', 'interval_s'] });
    expect(veitErrorText(error, app)).toBe('Bitte prüfe: Name, interval_s.');
  });

  it('allgemeine Fälle: offline, 5xx, unbekannt', () => {
    expect(veitErrorText(new TypeError('Failed to fetch'), app)).toBe('Keine Verbindung zum Server. Bist du online?');
    expect(veitErrorText(new VeitApiError(0, 'network'), app)).toBe('Keine Verbindung zum Server. Bist du online?');
    expect(veitErrorText(new VeitApiError(502, 'http_502'), app)).toBe(
      'Der Server antwortet gerade nicht. Bitte versuche es gleich noch einmal.',
    );
    expect(veitErrorText(new VeitApiError(500, 'gibt.es.nicht'), app)).toBe('Etwas ist schiefgegangen. Bitte versuche es noch einmal.');
    expect(veitErrorText('kaputt', { locale: 'en' })).toBe('Something went wrong. Please try again.');
    expect(veitErrorText({ code: 'not_found' }, { locale: 'en' })).toBe('Not found.');
  });

  it('die App kann allgemeine Texte überschreiben', () => {
    expect(veitErrorText(new TypeError('x'), { locale: 'de', code: (c) => (c === 'network' ? 'Funkloch.' : undefined) })).toBe('Funkloch.');
  });

  it('liefert das Detail', () => {
    expect(veitErrorDetail(new VeitApiError(502, 'settings.test_mail_failed', [], { detail: '550 nope' }))).toBe('550 nope');
    expect(veitErrorDetail(new Error('x'))).toBe('');
  });
});
