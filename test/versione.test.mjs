import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync as f } from 'node:fs';
import { createHash } from 'node:crypto';
import { VERSIONE, piuNuova } from '../js/versione.js';
import { montaCampanaro, SCRIPT, indirizzoScript } from '../js/campanaro.js';
const leggi = (u) => f(new URL('../' + u, import.meta.url), 'utf8');
test('Il numero di versione è lo stesso ovunque', () => {
  assert.equal(JSON.parse(leggi('versione.json')).versione, VERSIONE); assert.equal(JSON.parse(leggi('package.json')).version, VERSIONE); assert.ok(leggi('README.md').includes(`Versione ${VERSIONE}.`));
});
test('Confronto fra versioni', () => {
  assert.ok(piuNuova('0.4.10', '0.4.9')); assert.ok(piuNuova('1.0.0', '0.9.9')); assert.ok(!piuNuova('0.4.3', '0.4.3')); assert.ok(!piuNuova('0.4.2', '0.4.3')); assert.ok(!piuNuova('boh', '0.4.3'));
});
/* Se fallisce, lo script del campanaro è cambiato: aggiornare SCRIPT in js/campanaro.js e l'impronta qui sotto. */
test('Lo script cambia solo insieme al suo numero', () => {
  const c = { firebase: { projectId: 'p' }, titolare: { nome: 'A', email: 'a@x.it' }, assistente: { nome: 'B', email: 'b@x.it' } };
  const s = montaCampanaro({ campanaro: leggi('servizio/campanaro.js'), dominio: leggi('js/dominio.js'), posta: leggi('js/posta.js'), viaggi: leggi('js/viaggi.js'), briefing: leggi('js/briefing.js'), verbali: leggi('js/verbali.js'), gemini: leggi('js/gemini.js') }, c, SCRIPT) + leggi('servizio/appsscript.json');
  assert.equal(`${SCRIPT} ${createHash('sha256').update(s).digest('hex').slice(0, 16)}`, '0.5.0 1eed3f33c3f3cf13');
});
test('Indirizzo dello script', () => {
  const id = 'A1b2C3d4E5f6G7h8I9j0K-_x', ok = `https://script.google.com/home/projects/${id}/edit`;
  for (const u of [ok, `https://script.google.com/u/0/home/projects/${id}/edit?pli=1`, `https://script.google.com/d/${id}/edit`, `https://script.google.com/home/projects/${id}`]) assert.equal(indirizzoScript(u), ok);
  for (const u of ['', undefined, 'https://script.google.com/home', `https://script.google.com.altro.it/d/${id}/edit`, `javascript:/d/${id}/`, `http://script.google.com/d/${id}/edit`]) assert.equal(indirizzoScript(u), '');
});
