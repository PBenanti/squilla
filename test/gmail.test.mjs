import test from 'node:test';
import assert from 'node:assert/strict';
import { leggiMessaggio, riassuntoFilo, preparaRisposta } from '../js/gmail.js';
import { componi } from '../js/posta.js';
const b = (t, c = 'utf8') => Buffer.from(t, c).toString('base64url'), h = (o) => Object.entries(o).map(([name, value]) => ({ name, value }));
const mail = { id: 'm', threadId: 'f', internalDate: '1766480000000', labelIds: ['UNREAD'], snippet: 'a &amp; b', payload: { mimeType: 'multipart/mixed', headers: h({ From: '"Rossi, Ada" <ada@x.it>', 'Reply-To': 'segr@x.it', To: 'Io <io@x.it>, altro@x.it', Cc: '"Bianchi, U." <u@x.it>', Subject: 'Invito', 'Message-ID': '<1@x>' }),
  parts: [{ mimeType: 'text/html', headers: h({ 'Content-Type': 'text/html; charset=iso-8859-1' }), body: { data: b('<p>Perch\xe9 <img src=x onerror=alert(1)> no?</p><script>x()</script>', 'latin1') } }, { mimeType: 'application/pdf', filename: 'a.pdf', body: { attachmentId: 'A', size: 9 } }] } };
test('lettura: solo testo, insieme di caratteri, allegati', () => {
  const m = leggiMessaggio(mail); assert.equal(m.testo, 'Perché no?'); assert.deepEqual([m.da, m.daEmail, m.rispondiA, m.daLeggere, m.allegati[0].nome], ['Rossi, Ada', 'ada@x.it', 'segr@x.it', true, 'a.pdf']);
  const r = riassuntoFilo({ id: 'f', messages: [mail, { ...mail, labelIds: ['SENT'], payload: { headers: h({ From: 'io@x.it' }) } }] }, 'io@x.it'); assert.deepEqual([r.chi, r.quanti, r.daLeggere, r.sunto], ['Rossi, Ada, io', 2, true, 'a & b']);
});
test('risposta, a tutti, inoltro, a sé stessi', () => {
  const m = leggiMessaggio(mail), r = preparaRisposta(m, 'io@x.it', 'rispondi', 'ieri', 'Io'); assert.deepEqual([r.a, r.cc, r.oggetto, r.filo, r.testo], ['segr@x.it', '', 'Re: Invito', 'f', '\n\nIo']); assert.match(r.coda, /^ieri, Rossi, Ada ha scritto:\n> Perché no\?$/);
  assert.equal(preparaRisposta(m, 'io@x.it', 'tutti', '').cc, 'altro@x.it, u@x.it'); const i = preparaRisposta(m, 'io@x.it', 'inoltra', ''); assert.deepEqual([i.a, i.oggetto, i.inoltra.length, i.filo], ['', 'Fwd: Invito', 1, undefined]);
  assert.equal(preparaRisposta({ ...m, daEmail: 'io@x.it' }, 'io@x.it', 'rispondi', '').a, 'io@x.it, altro@x.it');
  assert.match(componi({ a: 'a@x.it', ccn: 'n@x.it', oggetto: 'x', testo: 'x' }), /\r\nBcc: n@x\.it\r\n/); assert.throws(() => componi({ a: 'a@x.it', ccn: 'no', oggetto: 'x', testo: 'x' }));
});
