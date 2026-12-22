// Ce que la fenêtre « Nouveau groupe depuis un poste » montre (module Annuaire ; 22/12, « Groupe par poste ») : la liste des postes avec leurs titulaires, le
// nom proposé, combien de personnes entrent dans le groupe, quels postes sont vacants, et ce que le nom empêche. Du code pur : il lit les lignes de la table
// des postes et celles de la table des personnes que le contrôle a lues, et ne parle pas à Grist ; la fenêtre est à
// js/annuaire/annuaire-groups-poste-window.js, l'écriture à js/annuaire/annuaire-groups-control.js, le plan à js/annuaire/annuaire-group-poste-plan.js. Un
// poste se reconnaît à sa ligne (son numéro), jamais à son nom : renommer un poste ne casse rien.

import { groupName } from '../sharing/sharing-model.js';
import { matchesWords, normalize, words } from '../ui/search.js';

const JOIN = ' + ';
const NAME_MAX = 60;

// Le texte d'une cellule : un libellé simple, ou le premier maillon d'une liste ; vide quand la cellule n'a rien d'affichable.
function textOf(value) {
  if (Array.isArray(value)) return value.length > 1 && value[0] === 'L' ? textOf(value[1]) : '';
  return value === null || value === undefined || typeof value === 'object' ? '' : String(value).trim();
}

// Les postes à proposer : [{ id (la ligne), label, holders (combien de fiches portent ce poste) }], triés par libellé (les nombres comme des nombres).
// `postRows` : les lignes de la table des postes ; `people` : celles de la table des personnes ; `column` : la colonne du poste dans les personnes ; `label` :
// la colonne qui nomme un poste (ou '' : le numéro de la ligne). Un poste sans libellé s'appelle « #n » : jamais une ligne sans nom, jamais une ligne retirée.
export function posteChoices({ postRows, people, column, label }) {
  const held = new Map();
  for (const person of people || []) {
    const id = Number(person[column]);
    if (Number.isInteger(id) && id > 0) held.set(id, (held.get(id) || 0) + 1);
  }
  return (postRows || []).map(row => ({ id: row.id, label: (label && textOf(row[label])) || `#${row.id}`, holders: held.get(row.id) || 0 }))
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' }) || a.id - b.id);
}

// Les postes que la recherche garde (mots dans n'importe quel ordre, accents et casse ignorés) ; sans recherche, tous.
export function filterPostes(postes, query) {
  const needles = words(query);
  return needles.length ? postes.filter(poste => matchesWords(needles, normalize(poste.label))) : postes;
}

// Le nom que le groupe propose : le libellé du poste, ou les libellés des postes choisis réunis par « + » ; au-delà des 60 signes qu'un nom de groupe permet,
// le premier poste et le nombre des autres (« Directeur des soins +2 »), jamais un nom que la personne n'a pas tapé et que GFS refuserait.
export function defaultName(chosen) {
  const full = chosen.map(poste => poste.label).join(JOIN);
  if (full.length <= NAME_MAX || chosen.length < 2) return full;
  const more = ` +${chosen.length - 1}`;
  return `${chosen[0].label.slice(0, NAME_MAX - more.length).trim()}${more}`;
}

// Le brouillon d'un groupe : { chosen (les postes cochés, dans l'ordre de la liste), people (combien de fiches y entrent), vacant (les libellés des postes
// vacants), name (le nom écrit), clean (le nom que le groupe portera, ou null), problem ('' | 'poste' | 'empty' | 'invalid' | 'taken') }. `ids` : les lignes
// cochées ; `edited` : la personne a tapé son nom, il ne suit plus les postes ; `taken` : les noms de groupes déjà pris, en minuscules.
export function posteDraft({ postes, ids, name = '', edited = false, taken = new Set() }) {
  const picked = new Set(ids);
  const chosen = postes.filter(poste => picked.has(poste.id));
  const written = edited ? name : defaultName(chosen);
  const clean = groupName(written);
  let problem = '';
  if (!chosen.length) problem = 'poste';
  else if (!String(written).trim()) problem = 'empty';
  else if (!clean) problem = 'invalid';
  else if (taken.has(clean.toLowerCase())) problem = 'taken';
  return { chosen, people: chosen.reduce((sum, poste) => sum + poste.holders, 0), vacant: chosen.filter(poste => !poste.holders).map(poste => poste.label),
    name: written, clean, problem };
}
