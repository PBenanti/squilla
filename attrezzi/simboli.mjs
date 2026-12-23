// Raccoglie le icone di interfaccia (Lucide, licenza ISC) in js/simboli.js
import { readFileSync, writeFileSync } from 'node:fs';
const n = 'calendar-days circle-help folder-open list-checks book-open history settings plus check x message-circle mail external-link upload link copy lock search arrow-left bell sun repeat clock map-pin pencil archive trash-2 download menu log-out shield-check user hourglass plane banknote chart-column receipt-text train-front car bed printer languages paperclip send file-text panel-left-close panel-left-open chevron-down ellipsis command corner-down-left messages-square notebook-pen phone phone-missed video arrow-up'.split(' ');
const o = {};
for (const k of n) o[k] = readFileSync(`node_modules/lucide-static/icons/${k}.svg`, 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg[\s\S]*?>|<\/svg>\s*$/g, '').replace(/\s+/g, ' ').trim();
writeFileSync('js/simboli.js', `/* Icone Lucide, licenza ISC: vendor/LICENZA-lucide.txt */\nexport const SIMBOLI = ${JSON.stringify(o, null, 1)};\n`);
