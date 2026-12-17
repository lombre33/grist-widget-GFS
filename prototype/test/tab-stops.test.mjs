// Une seule liste de ce qui prend Tab (audit du 15/12, défaut n° 2 : « Tab n'atteint pas les zones de texte » ; contrats 6.4 point 38). Cinq fenêtres en écrivaient chacune
// la leur (js/ui/modal.js en avait deux, menu.js, work-window.js, modules-window.js, templates-window.js) et aucune ne nommait `textarea` ni `select` : la correction d'une
// copie laissait les autres fausses. Cet essai tourne en Node seul, partout (les Essais GitHub comprise : l'essai au vrai clavier, test/modal-tab.test.mjs, y est sauté
// sans Chromium) : aucun module de js/ n'écrit sa liste, et la liste unique nomme ce que le clavier atteint.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ROOT } from './helpers.mjs';
import { TAB_STOP } from '../js/ui/tab-stops.js';

const LIST = join(ROOT, 'js', 'ui', 'tab-stops.js');

function sources(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sources(full));
    else if (entry.name.endsWith('.js')) out.push(full);
  }
  return out;
}

// Un sélecteur écrit dans une chaîne qui nomme à la fois un contrôle (bouton, champ, zone de texte, liste, lien) et `[tabindex` : c'est une liste d'arrêts de Tab.
const COPY = /(['"`])[^'"`\n]*(?:\b(?:button|input|textarea|select)\b|a\[href)[^'"`\n]*\[tabindex[^'"`\n]*\1|(['"`])[^'"`\n]*\[tabindex[^'"`\n]*(?:\b(?:button|input|textarea|select)\b|a\[href)[^'"`\n]*\2/;

test('aucun module de js/ n\'écrit sa propre liste d\'arrêts de Tab : tous passent par js/ui/tab-stops.js', () => {
  const copies = sources(join(ROOT, 'js')).filter(file => file !== LIST)
    .filter(file => { const text = readFileSync(file, 'utf8'); return COPY.test(text) || /\bFOCUSABLE(?:_IN_WINDOW)?\b/.test(text); })
    .map(file => relative(ROOT, file));
  assert.deepEqual(copies, [], 'une liste d\'arrêts de Tab écrite hors de js/ui/tab-stops.js : la reprendre (windowStops), sinon la prochaine correction en oubliera une');
});

test('les fenêtres et les menus qui tiennent Tab lisent la liste unique', () => {
  for (const file of ['ui/modal.js', 'ui/menu.js', 'apps/work-window.js', 'apps/modules-window.js', 'apps/templates-window.js']) {
    const text = readFileSync(join(ROOT, 'js', file), 'utf8');
    assert.match(text, /import \{[^}]*\bwindowStops\b[^}]*\} from '(?:\.\/|\.\.\/ui\/)(?:tab-stops|modal)\.js'/, `${file} reprend windowStops (de js/ui/tab-stops.js, que modal.js ré-exporte)`);
    assert.match(text, /\bwindowStops\(/, `${file} appelle windowStops`);
  }
});

test('la liste unique nomme les liens, les boutons, les champs, les zones de texte, les listes, les titres de détail et le tabindex 0 ; jamais le grisé ni le caché', () => {
  const parts = TAB_STOP.split(',').map(part => part.trim());
  for (const wanted of ['a[href]', 'button:not([disabled])', 'select:not([disabled])', 'textarea:not([disabled])', 'summary', '[tabindex="0"]']) {
    assert.ok(parts.includes(wanted), `la liste nomme ${wanted}`);
  }
  assert.ok(parts.includes('input:not([disabled]):not([type="hidden"])'), 'un champ, ni grisé ni caché');
  assert.equal(parts.length, new Set(parts).size, 'aucun doublon');
});
