// La page d'essai des fenêtres de l'annuaire qui ne s'ouvrent que depuis un plan, un filtre ou un organigramme (audit du 15/12, défaut n° 1 ; test/saisie-echap-firefox.mjs) : les vraies fenêtres,
// « Nouveau groupe depuis l'organigramme », « Un créneau précis » et « Nouveau local », ouvertes seules sur la scène, avec les vraies feuilles de style de index.html. `?lang=fr|en`.
// `window.__group()`, `window.__slot()` et `window.__room()` les ouvrent ; `window.__answers` garde ce qu'elles ont rendu.
import { createI18n } from '/js/i18n/i18n.js';
import { installSprite } from '/js/ui/icons.js';
import { openGroupWindow } from '/js/annuaire/annuaire-groups-window.js';
import { askSlot } from '/js/annuaire/annuaire-slot-window.js';
import { askNewRoom } from '/js/annuaire/annuaire-trace-new.js';

const language = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'fr';
const i18n = createI18n(language);
const t = (key, vars) => i18n.t(key, vars);
const stage = document.getElementById('stage');
installSprite(document);
window.__answers = [];

// Une hiérarchie de deux pôles et leurs services : { id, name, count, own (les rangées de ce niveau), level, ch }.
const node = (id, name, level, own, ch = []) => ({ id, name, level, own, ch, count: own.length + ch.reduce((sum, child) => sum + child.count, 0) });
const tree = { id: '', name: '', level: -1, own: [], ch: [node('Pôle A', 'Pôle A', 0, [1, 2], [node('Pôle A\u001fFinances', 'Finances', 1, [3, 4])]), node('Pôle B', 'Pôle B', 0, [5])],
  count: 5 };
tree.count = 5;

const open = (promise) => promise.then(answer => { window.__answers.push(answer); return answer; });
window.__group = () => open(openGroupWindow({ container: stage, inertTargets: () => [], t, tree, levels: [{ label: 'Pôle' }, { label: 'Service' }], annuaire: 'Annuaire principal',
  node: 'Pôle A', taken: new Set() }));
window.__slot = () => open(askSlot({ container: stage, inertTargets: () => [], t, now: Math.floor(Date.now() / 1000) }));
window.__room = () => open(askNewRoom({ container: stage, inertTargets: () => [], t, taken: [] }));
window.__ready = Promise.resolve(true);
