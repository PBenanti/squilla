import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/posta.js';
const leggi = (raw) => Buffer.from(raw, 'base64url').toString('utf8');
test('messaggio: accenti, risposta nel thread, a capo', () => {
  const m = leggi(M.grezzo(M.componi({ a: 'Marta Lodi <Marta@Example.org>; due@example.org', cc: '', oggetto: 'Re: Perché l’etica è più difficile di così, e perché ce ne occupiamo', testo: 'Sì.\nGrazie', msgId: '<c@x>', rif: '<a@x> <b@x>' })));
  const [t, corpo] = m.split('\r\n\r\n');
  assert.match(t, /^To: marta@example\.org, due@example\.org\r\n/); assert.match(t, /In-Reply-To: <c@x>\r\nReferences: <a@x>\r\n <b@x>\r\n <c@x>/); assert.ok(!/Cc:/.test(t));
  const og = t.match(/Subject: ([\s\S]*?)\r\nIn-/)[1];
  assert.equal([...og.matchAll(/=\?UTF-8\?B\?(.*?)\?=/g)].map((x) => Buffer.from(x[1], 'base64').toString()).join(''), 'Re: Perché l’etica è più difficile di così, e perché ce ne occupiamo');
  assert.ok(t.split('\r\n').every((r) => r.length <= 78 && /^[\x20-\x7e]*$/.test(r)));
  assert.equal(Buffer.from(corpo, 'base64').toString(), 'Sì.\r\nGrazie');
});
test('nessuna intestazione si può iniettare', () => {
  const m = M.componi({ a: 'a@b.it', oggetto: 'Ciao\r\nBcc: spia@x.it', testo: 'x', msgId: '<a@b>\r\nBcc: z@z.it' });
  assert.ok(!/^Bcc:/m.test(m)); assert.throws(() => M.componi({ a: 'a@b.it\r\nBcc: c@d.it', oggetto: 'x', testo: 'x' })); assert.throws(() => M.componi({ a: '', oggetto: 'x', testo: 'x' }));
});
test('destinatari', () => {
  assert.deepEqual(M.destinatari('"Lodi, Marta" <m@x.it>, n@y.it'), ['m@x.it', 'n@y.it']); assert.equal(M.destinatari('m@x.it, pippo'), null); assert.deepEqual(M.destinatari(''), []);
});
const msg = (from, id, o = {}) => ({ internalDate: '1700000000000', labelIds: o.l || [], payload: { headers: [['From', from], ['Subject', o.s || 'R: Re: Invito'], ['Message-Id', id], ['To', 'capo@x.it'], ...(o.r ? [['Reply-To', o.r]] : [])].map(([name, value]) => ({ name, value })) } });
test('dal thread alla pratica', () => {
  const nostri = ['capo@x.it', 'staff@x.it'];
  const r = M.riassumi({ historyId: '9', messages: [msg('Marta Lodi <m@y.it>', '<1>', { r: 'ufficio@y.it' }), msg('Capo <capo@x.it>', '<2>'), msg('Z <z@z.it>', '<3>', { l: ['DRAFT'] })] }, nostri);
  assert.equal(r.titolo, 'Invito'); assert.equal(r.rispondiA, 'ufficio@y.it'); assert.equal(r.contatto, 'Marta Lodi, m@y.it'); assert.equal(r.msgId, '<2>'); assert.equal(r.attendeNoi, false);
  assert.equal(M.riassumi({ messages: [msg('capo@x.it', '<1>')] }, nostri).rispondiA, 'capo@x.it'); assert.equal(M.riassumi({ messages: [] }, nostri), null);
});
test('modelli e collegamenti', () => {
  assert.equal(M.riempi('Gentile {nome}, per {titolo} a {luogo}', { contatto: 'Marta Lodi, m@y.it', titolo: 'Festival' }), 'Gentile Marta Lodi, per Festival a {luogo}');
  assert.deepEqual(M.segnapostoRimasti('Gentile {nome}, a {luogo} e {luogo}'), ['{nome}', '{luogo}']);
  const c = M.leggiCasella('https://mail.google.com/mail/u/0/d/AEoRXabc/#inbox'); assert.equal(c, 'https://mail.google.com/mail/u/0/d/AEoRXabc/'); assert.equal(M.leggiCasella('https://evil.org/mail/d/x'), '');
  assert.equal(M.linkGmail({ postaThread: 't', postaMsgId: '<a+b@c>' }, 'assistente', 'x', c), c + '#search/rfc822msgid%3Aa%2Bb%40c'); assert.equal(M.linkGmail({ postaThread: 't' }, 'assistente', 'x', ''), '');
});
