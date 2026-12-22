/* Squilla: Copyright (c) 2026 Paolo Benanti. Licenza PolyForm Noncommercial 1.0.0. Vedi LICENSE.md. */
/* Prepara lo script del campanaro: il codice del servizio, la configurazione e le stesse regole usate dall'app. */
const spoglia = (s) => s.replace(/^import .*;$/gm, '').replace(/^export (?=(?:const|function|async|class|let))/gm, '');
export function montaCampanaro(fonti, config, versione) {
  const c = {
    versione, progetto: config.firebase.projectId, nomi: { titolare: config.titolare.nome, assistente: config.assistente.nome },
    email: { titolare: config.titolare.email, assistente: config.assistente.email },
  };
  return fonti.campanaro.replace('{/*CONFIG*/}', () => JSON.stringify(c, null, 2)).replace('/*LIBRERIE*/', () => [fonti.dominio, fonti.posta, fonti.viaggi, fonti.briefing, fonti.verbali, fonti.gemini].map(spoglia).join('\n'));
}
export async function preparaCampanaro(config, versione) {
  const f = async (u) => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u); return r.text(); };
  const [campanaro, dominio, posta, viaggi, briefing, verbali, gemini] = await Promise.all(['servizio/campanaro.js', 'js/dominio.js', 'js/posta.js', 'js/viaggi.js', 'js/briefing.js', 'js/verbali.js', 'js/gemini.js'].map(f));
  return montaCampanaro({ campanaro, dominio, posta, viaggi, briefing, verbali, gemini }, config, versione);
}
export const manifesto = async () => (await fetch('servizio/appsscript.json', { cache: 'no-cache' })).text();
/* L'indirizzo dello script copiato dal browser, in una delle forme che Google usa. */
export function indirizzoScript(t) {
  try {
    const u = new URL(String(t).trim()), m = u.pathname.match(/\/(?:projects|d)\/([\w-]{20,})(?:\/|$)/);
    return u.protocol === 'https:' && u.hostname === 'script.google.com' && m ? `https://script.google.com/home/projects/${m[1]}/edit` : '';
  } catch { return ''; }
}
/* Versione dello script: cambia solo quando cambia lo script, così un aggiornamento dell'app non chiede di reinstallarlo. */
export const SCRIPT = '0.5.0';
export const VIVO = 25 * 60e3;
