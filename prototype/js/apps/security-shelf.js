// Ce que l'onglet « Bibliothèques » de la fenêtre « Sécurité » range (maquette validée par le porteur le 23/12) : les lignes que GFS sert (js/apps/
// dependencies-model.js) selon ce que les réglages en font (js/apps/security-points.js, `categoryOf`), puis ce que les apps chargent d'elles-mêmes
// (js/apps/dependencies-carried.js). Du code sans effet de bord : rien ne se lit ni ne s'écrit ici.

import { normalize, matchesWords } from '../ui/search.js';
import { carriedText } from './dependencies-carried.js';
import { gap } from './version-gap.js';
import { categoryOf } from './security-points.js';

// L'ordre où les groupes se montrent : le premier est toujours à l'écran, les autres sont des volets.
export const GROUPS = Object.freeze(['activated', 'onuse', 'own', 'off', 'none']);
const UPDATABLE = new Set(['correctif', 'mineure', 'majeure']);
const unique = list => [...new Set(list)];

// Les usages dont la ligne parle là où elle est rangée : les extensions ajoutées, les fonctions propres à l'usage, les extensions non ajoutées, ou tout.
const USES = {
  activated: use => use.unit && use.unit.kind === 'extension' && use.state === 'active' && use.unit.why !== 'app',
  onuse: use => use.unit && use.unit.kind === 'native' && use.state !== 'ready',
  off: use => use.unit && use.unit.kind === 'extension' && use.state === 'installed',
  none: () => true,
};
export const shelfUses = (row, group) => row.uses.filter(USES[group]);

// « En retard » : une faille, ou une version plus récente de ce qui se charge (ce qui ne charge rien n'a rien à prendre).
const isLate = state => state === 'flaw' || state === 'newer';

// Ce que la ligne dit de sa version : « flaw » (un avis de sécurité), « idle » (rien n'est chargé), « unknown » (le relevé ne dit rien), « newer » ou « ok ».
export function servedState(row, group, surveyed) {
  if (row.flagged) return 'flaw';
  if (group === 'off' || group === 'none') return 'idle';
  if (!surveyed || row.releveAncien || row.ecart === 'inconnu') return 'unknown';
  return row.updatable ? 'newer' : 'ok';
}

// Une déclaration d'app n'a que ce que le contrôle en a retrouvé : un avis, une version plus récente ; sans cela, on ne sait pas. `check` : ce que rend
// `carriedCheck` (js/apps/dependencies-security.js), ou null sans contrôle.
export function ownState(entry, check) {
  const library = check && check.library && !check.library.erreur ? check.library : null;
  if (!library) return 'unknown';
  if (library.avis.length) return 'flaw';
  return library.derniere && entry.version && UPDATABLE.has(gap(entry.version, library.derniere)) ? 'newer' : 'ok';
}

const searchText = row => normalize([row.paquet, row.version, row.licence, ...row.apps, ...row.functions,
  ...row.files.map(file => file.id)].filter(Boolean).join(' '));

// Une ligne que GFS sert : `title` la fonction (le paquet quand aucune app ne la demande), `detail` le paquet, la version et les apps.
function served(row, surveyed) {
  const group = categoryOf(row);
  const uses = shelfUses(row, group);
  const what = unique(uses.map(use => use.what)).join(', ');
  const apps = unique(uses.map(use => use.appName)).join(', ');
  return { id: row.key, kind: 'served', group, row, title: what || row.paquet,
    detail: [what ? `${row.paquet} ${row.version}` : row.version, apps].filter(Boolean).join(' · '),
    state: servedState(row, group, surveyed), latest: row.latest, late: isLate(servedState(row, group, surveyed)), text: searchText(row) };
}

// Une bibliothèque qu'une app déclare charger elle-même ; celle d'une app non installée se range avec ce qui ne sert à aucune des apps de la personne.
function own(entry, check, installed) {
  const state = ownState(entry, check);
  const library = check && check.library;
  return { id: entry.key, kind: 'own', group: installed ? 'own' : 'none', entry, title: entry.name, detail: [entry.version, entry.appName]
    .filter(Boolean).join(' · '), state, latest: (library && library.derniere) || null, late: isLate(state), text: carriedText(entry) };
}

// Ce qui demande un geste d'abord, puis par nom.
const byAttention = (a, b) => Number(b.state === 'flaw') - Number(a.state === 'flaw') || a.title.localeCompare(b.title) || a.id.localeCompare(b.id);

// Les groupes : { activated: [ligne], onuse, own, off, none }. `rows` : les lignes de GFS ; `carried` : ce que `carriedOf` rend ; `check(entrée)` : ce que le
// contrôle en a retrouvé ; `surveyed` : un relevé a été lu.
export function shelfOf({ rows, carried, surveyed, check = () => null }) {
  const items = [...rows.map(row => served(row, surveyed)),
    ...carried.flatMap(group => group.carried.map(entry => own(entry, check(entry), group.installed)))];
  return Object.fromEntries(GROUPS.map(group => [group, items.filter(item => item.group === group).sort(byAttention)]));
}

// La recherche (mots dans n'importe quel ordre, accents et casse ignorés) et « En retard » : une version plus récente ou une faille.
export const matchesShelf = (item, needles, late) => (!late || item.late) && matchesWords(needles, item.text);

// Les fonctions ajoutées par les réglages qui chargent la bibliothèque : une extension se retire (ou s'ajoute) d'ici ; une fonction propre à l'app se charge à
// l'usage, sans interrupteur. Rend [{ app, id, what, appName, on, mode (le choix de source à retrouver si on la remet) }].
export function switchesOf(row) {
  const uses = new Map(row.uses.filter(use => use.unit && use.unit.kind === 'extension').map(use => [use.unit.key, use]));
  return [...uses.values()].filter(use => (use.state === 'active' && use.unit.why !== 'app') || (use.state === 'installed' && use.unit.why === 'off'))
    .map(use => ({ app: use.unit.app, id: use.unit.target, what: use.what, appName: use.appName, on: use.state === 'active', mode: use.unit.mode }));
}

// Ce qu'un usage est devenu, pour le détail « Utilisée par » : « on », « onuse », « off » ou « ready » (l'app n'est pas installée).
export function useState(use) {
  if (USES.activated(use)) return 'on';
  if (USES.onuse(use)) return 'onuse';
  return USES.off(use) ? 'off' : 'ready';
}
