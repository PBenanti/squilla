"""Rifà le schermate della guida con dati inventati.
Dalla cartella del repository: pip install playwright pillow && playwright install chromium && python3 attrezzi/schermate.py"""
import base64, io, json, pathlib, subprocess, sys, time
from PIL import Image
from playwright.sync_api import sync_playwright

QUI = pathlib.Path(__file__).resolve().parent.parent
PORTA = 8199
BASE = f'http://localhost:{PORTA}/'
CFG = {'firebase': {'apiKey': 'k', 'authDomain': 's.firebaseapp.com', 'projectId': 'esempio', 'appId': '1', 'messagingSenderId': '123456789012'},
       'titolare': {'email': 'professore@example.org', 'nome': 'Professore'}, 'assistente': {'email': 'assistente@example.org', 'nome': 'Assistente'}}
CODICE = base64.urlsafe_b64encode(json.dumps(CFG).encode()).decode().rstrip('=')
FINTO = (QUI / 'attrezzi/archivio-finto.js').read_text().replace('auth.cb=f;setTimeout(()=>f(null))', 'auth.cb=f;setTimeout(()=>f({email:self.__chi}))')
SEMINA = """async ([ruolo, pieno]) => {
  const { esempi } = await import('/js/esempi.js'), { MODELLI } = await import('/js/modelli.js'), { SCRIPT } = await import('/js/campanaro.js'), d = esempi(), ora = new Date();
  const alle = (h, m, g = 0) => { const x = new Date(); x.setDate(x.getDate() + g); x.setHours(h, m, 0, 0); return { dateTime: x.toISOString() }; };
  const ev = [['Consiglio di dipartimento', 10, 0, 11, 0, 'Aula 12', 0], ['Ricevimento studenti', 11, 20, 12, 30, 'Studio', 0], ['Registrazione radio', 17, 0, 17, 40, 'Via degli Esempi 4', 0], ['Riunione di redazione', 9, 30, 10, 30, '', 2]].map(([summary, a, b, c, e, location, g], i) => ({ id: 'e' + i, di: i === 2 ? 'assistente' : 'titolare', status: 'confirmed', summary, location, htmlLink: 'https://calendar.google.com/', start: alle(a, b, g), end: alle(c, e, g), squilla: '' }));
  d.briefing.agenda = { per: ruolo, tipo: 'agenda', eventi: JSON.stringify(ev), manca: !pieno };
  d.briefing.b1.sintesi = '3 impegni, il primo alle 10:00, 3 decisioni in attesa.'; d.briefing.b2.sintesi = '3 impegni, il primo alle 10:00.';
  d.servizio.stato = { battito: ora.toISOString(), versione: SCRIPT, errore: '', gemini: true, motore: 'Claude' };
  d.servizio.impostazioni = pieno ? { briefingOra: '07:00', allegatiId: 'esempio-cartella', scriptUrl: 'https://script.google.com/home/projects/esempio-esempio-esempio-1/edit', stanza: 'https://meet.google.com/abc-defg-hij' } : { briefingOra: '07:00' };
  d.servizio.copie = { voci: [0, 7, 14].map((n) => ({ id: 'copia0000' + n, nome: 'a.json', quando: new Date(ora - n * 864e5 - 36e5).toISOString(), voci: 212 - n * 3 })) };
  if (pieno) Object.entries(MODELLI).forEach(([k, v]) => { d.manuale[k] = { ...v, creatoIl: ora.toISOString(), aggiornatoIl: ora.toISOString() }; }); else delete d.manuale.m4;
  Object.values(d.messaggi).forEach((m, i) => { m.creatoIl = alle([9, 9, 10, 8, 9, 9][i], [12, 20, 5, 40, 5, 6][i], i < 3 ? -1 : 0).dateTime; });
  Object.keys(self.__D).forEach((k) => delete self.__D[k]); Object.assign(self.__D, d); self.__notif(); if (pieno) localStorage.setItem('squilla.primiPassi', '"chiusi"');
  setTimeout(() => { document.querySelector('#avvisi').innerHTML = ''; self.__notif(); }, 250);
}"""

def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORTA), '-d', str(QUI)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1); fuori = QUI / 'guida'; fuori.mkdir(exist_ok=True); errori = []
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch()

            def apri(ruolo, pieno=True, largo=1200, alto=860, tocco=False):
                c = b.new_context(viewport={'width': largo, 'height': alto}, device_scale_factor=1.5 if largo > 500 else 2, locale='it-IT', is_mobile=tocco, has_touch=tocco, service_workers='block', reduced_motion='reduce')
                g = c.new_page(); g.on('pageerror', lambda e: errori.append(str(e)))
                g.add_init_script(f"self.__chi='{ruolo}@example.org'; Object.defineProperty(navigator, 'platform', {{ get: () => 'Win32' }})")
                g.route('**/vendor/firebase.js', lambda r: r.fulfill(body=FINTO, content_type='text/javascript'))
                g.route('https://**', lambda r: r.abort())
                g.goto(BASE + '#collega=' + CODICE); g.wait_for_timeout(2200)
                g.evaluate(SEMINA, ['titolare' if ruolo == 'professore' else 'assistente', pieno]); g.wait_for_timeout(450)
                return g

            def vai(g, h): g.goto(BASE + '#/' + h); g.wait_for_timeout(350)

            def numeri(g, punti):
                g.evaluate("""(p) => { document.querySelectorAll('.num').forEach((x) => x.remove()); p.forEach(([sel, dx, dy], i) => { const e = [...document.querySelectorAll(sel)].find((x) => x.offsetParent !== null || x.getClientRects().length); if (!e) throw new Error('manca ' + sel); const r = e.getBoundingClientRect(), n = document.createElement('div'); n.className = 'num'; n.textContent = i + 1; n.style.cssText = `position:fixed;z-index:99;left:${r.left + (dx || 0) - 13}px;top:${r.top + (dy || 0) - 13}px;width:28px;height:28px;border-radius:50%;background:#A8322A;color:#fff;font:700 16px/28px 'Alegreya Sans',sans-serif;text-align:center;box-shadow:0 0 0 2px #fff`; document.body.append(n); }); }""", punti)

            def scatta(g, nome, sel=None):
                dati = (g.locator(sel).first if sel else g).screenshot()
                Image.open(io.BytesIO(dati)).convert('RGB').save(fuori / f'{nome}.webp', quality=82, method=6)
                g.evaluate("document.querySelectorAll('.num').forEach((x) => x.remove())")

            # chi decide
            g = apri('professore'); vai(g, 'oggi')
            numeri(g, [['.capo .nudo', 0, 0], ['.crea', 0, 6], ['.cercatutto', 0, 6], ['.lato>a[href="#/oggi"]', 0, 6], ['.gruppo', -1, 0], ['.veloce', 0, 0], ['.briefing', 0, 0], ['.oggi h2', -16, 12], ['.agenda h2', -16, 12]]); scatta(g, 'oggi')
            vai(g, 'decisioni'); scatta(g, 'decisioni')
            vai(g, 'pratica/p1'); numeri(g, [['#stato', 0, 0], ['.testa .tendina', 4, 0], ['.passo', 0, 0], ['.schede', -16, 22], ['.riservata h2', -16, 14]]); scatta(g, 'pratica')
            vai(g, 'pratica/p6/viaggio'); scatta(g, 'viaggio')
            vai(g, 'dossier/p6'); scatta(g, 'dossier')
            vai(g, 'bilancio'); scatta(g, 'bilancio')
            vai(g, 'filo'); g.evaluate("document.activeElement.blur()"); g.wait_for_timeout(200); g.hover('.fumetto >> nth=-1'); g.wait_for_timeout(100); numeri(g, [['[data-az=chiama]', 0, 0], ['[data-az=filo-finestra]', 2, 0], ['.fumetto .fatto', -26, 14], ['.filo-scrivi', 0, 12]]); scatta(g, 'filo')
            vai(g, 'oggi'); g.evaluate("__D.messaggi.k1 = { testo: '', tipo: 'chiamata', modo: 'voce', stato: 'squilla', letto: false, creatoDa: 'assistente', aggiornatoDa: 'assistente', creatoIl: new Date().toISOString() }; __notif()"); g.wait_for_timeout(300); scatta(g, 'chiamata'); g.click('#squillo [data-az=chiama-no]'); g.evaluate("delete __D.messaggi.k1; __notif(); document.querySelector('#avvisi').innerHTML = ''"); g.wait_for_timeout(100)
            vai(g, 'impostazioni/campanaro'); scatta(g, 'campanaro')
            vai(g, 'impostazioni/dati'); g.locator('summary', has_text='Ripristina').click(); g.wait_for_timeout(100); scatta(g, 'copie')
            vai(g, 'impostazioni/posta'); scatta(g, 'invio')
            vai(g, 'oggi'); g.keyboard.press('Control+k'); g.keyboard.type('festival'); g.wait_for_timeout(150); scatta(g, 'cerca')
            g.keyboard.press('Escape'); g.keyboard.press('Control+b'); g.wait_for_timeout(200); g.hover('.lato a[href="#/pratiche"]'); g.wait_for_timeout(100); scatta(g, 'menu-ridotto')
            g = apri('professore', pieno=False); vai(g, 'oggi'); g.evaluate("localStorage.setItem('squilla.briefingLetto', JSON.stringify(new Date().toLocaleDateString('sv')))"); g.reload(); g.wait_for_timeout(900)
            g.evaluate(SEMINA, ['titolare', False]); g.wait_for_timeout(500); scatta(g, 'primi-passi')
            g = apri('professore', largo=390, alto=800, tocco=True); vai(g, 'decisioni'); scatta(g, 'telefono'); vai(g, 'filo'); scatta(g, 'filo-telefono')

            g = apri('professore', largo=520, alto=640); g.goto(BASE + '?filo'); g.wait_for_timeout(1500); g.evaluate(SEMINA, ['titolare', True]); g.wait_for_timeout(500); scatta(g, 'filo-finestra')

            # chi assiste
            g = apri('assistente'); vai(g, 'oggi'); scatta(g, 'oggi-assistente')
            vai(g, 'pratiche'); scatta(g, 'pratiche')
            vai(g, 'pratica/p2'); g.locator('main [data-az=nuova-decisione]').last.click(); g.wait_for_timeout(150)
            g.fill('dialog textarea >> nth=0', 'Direi di sì: la mattina è libera e l’intervista dura mezz’ora.'); g.fill('dialog input >> nth=0', 'Accettiamo l’intervista per Il Quaderno?'); scatta(g, 'chiedi')
            g.keyboard.press('Escape'); vai(g, 'pratica/p2'); g.click('[data-az=nuova-risposta]'); g.select_option('dialog [name=modello]', label='Invio di biografia e foto'); g.click('dialog .allegati summary'); g.locator('dialog [name=allegato]').nth(0).check(); g.locator('dialog [name=allegato]').nth(2).check(); g.evaluate("document.querySelector('dialog').scrollTop = 330"); g.wait_for_timeout(150); scatta(g, 'rispondi')
            g.keyboard.press('Escape'); vai(g, 'viaggi'); scatta(g, 'rimborsi')
            vai(g, 'manuale'); scatta(g, 'manuale')

            # la pagina Posta, dalla modalità di prova
            c = b.new_context(viewport={'width': 1200, 'height': 700}, device_scale_factor=1.5, locale='it-IT', service_workers='block', reduced_motion='reduce'); g = c.new_page(); g.on('pageerror', lambda e: errori.append(str(e)))
            g.add_init_script("Object.defineProperty(navigator, 'platform', { get: () => 'Win32' })"); g.goto(BASE); g.wait_for_timeout(2200); g.click('[data-az=prova]'); g.add_style_tag(content='.prova{display:none!important}'); vai(g, 'posta'); scatta(g, 'posta')
            b.close()
    finally:
        srv.terminate()
    print('errori:', errori); [print(f.name, f.stat().st_size // 1024, 'kB') for f in sorted(fuori.glob('*.webp'))]
    sys.exit(bool(errori))

if __name__ == '__main__':
    main()
