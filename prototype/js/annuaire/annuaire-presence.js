// « Ma présence » (module Annuaire, demande du porteur du 25/11, scène 13 de la maquette) : une option que l'administrateur allume, avec une colonne oui/non de
// la table des personnes. Deux sens, au choix (retour du porteur, 14/12 : « une case qui active l'affichage de la carte » est plus naturelle) : `hide`, au
// départ, la case COCHÉE dit « fiche masquée » (mesuré dans un vrai Grist le 25/11 : une colonne oui/non y vaut « non » partout, sans état vide, même après un
// effacement : le sens « apparaît » masque donc tout le monde dès la colonne créée, jusqu'à ce qu'on la coche) ; `show`, la case cochée dit « apparaît ».
//   Allumée, chacun voit sur sa propre fiche un interrupteur « Apparaître dans l'annuaire » (allumé quand la case est décochée) ; une personne qui a choisi de
//   ne pas apparaître ne se voit plus dans l'annuaire des autres, et reste grisée, avec sa pastille « Fiche masquée », pour les administrateurs et pour
//   elle-même (sans cela, elle ne pourrait plus se retrouver pour revenir).
//
// Cela masque la fiche dans l'annuaire de GFS ; ce n'est pas un verrou : la table des personnes reste lisible par qui la lit dans Grist. Un verrou réel est une
// règle d'accès de Grist. Des fonctions sans effet de bord, essayées sous Node (test/annuaire-check.test.mjs).

import { buildTree, buildView } from './annuaire-model.js';

// La colonne de présence quand l'option est allumée, sinon ''.
export const presenceCol = config => (config.presence && config.presence.on ? config.presence.col : '');

// Le sens de la case : `hide` (au départ) ou `show`.
export const presenceMode = config => (config.presence && config.presence.mode === 'show' ? 'show' : 'hide');

// Ce qu'on écrit dans la case pour que la personne apparaisse (`on`) ou non : l'inverse en sens `hide`, tel quel en sens `show`.
export const presenceCell = (config, on) => (presenceMode(config) === 'show' ? Boolean(on) : !on);

// Ce que la case d'une fiche nouvelle doit valoir pour qu'elle apparaisse tout de suite : { colonne: true } en sens `show` (en sens `hide`, une case décochée
// suffit : rien à écrire), sinon rien.
export const appearsOnAdd = config => (presenceCol(config) && presenceMode(config) === 'show' ? { [presenceCol(config)]: true } : {});

// Les lignes de la table des personnes qui n'apparaissent pas : la case est cochée (sens `hide`) ou ne l'est pas (sens `show` : décochée, vide ou absente).
export function maskedRows(read) {
  const col = presenceCol(read.config);
  const table = col && read.data && read.annuaire ? read.data[read.annuaire.table] : null;
  const cells = table && Array.isArray(table[col]) && Array.isArray(table.id) ? table[col] : null;
  const hidden = presenceMode(read.config) === 'hide';
  return new Set(cells ? table.id.filter((row, i) => (cells[i] === true) === hidden) : []);
}

// La personne dont l'adresse est celle de la personne qui lit (GFS la connaît quand le document la lui dit : js/controller.js, `identity`), ou null.
export function mineOf(people, identity) {
  const address = String(identity || '').trim().toLowerCase();
  return address ? people.find(person => String(person.email || '').trim().toLowerCase() === address) || null : null;
}

// « Ma fiche » (retour du porteur, 14/12 : « comment on modifie sa propre carte ? ») : la fiche de la personne qui lit, reconnue à son adresse. { row } quand
// elle y est, sinon { why } : la clé de la phrase qui dit pourquoi le bouton est grisé (adresse inconnue, ou absente de cet annuaire).
export function mineState(data) {
  const identity = data && data.identity ? String(data.identity).trim() : '';
  if (!identity) return { why: 'an.mine.noIdentity' };
  const mine = mineOf((data && data.people) || [], identity);
  return mine ? { row: mine.row } : { why: 'an.mine.notIn', email: identity };
}

// Qui peut changer l'interrupteur d'une fiche : un administrateur (de toutes), chacun de la sienne. Grist garde le dernier mot (ses règles d'accès).
export const canSwitch = (person, { admin, identity, people }) => admin || (mineOf(people, identity) || {}).row === person.row;

// La ligne « Apparaître dans l'annuaire » d'une fiche : { on, can, blocked }, ou rien quand l'option « Ma présence » est éteinte. `blocked` : ce qui empêche
// d'écrire (le texte, ou rien).
export function presenceState(data, person, blocked) {
  if (!data || !presenceCol(data.config)) return null;
  return { on: !data.masked.has(person.row), can: canSwitch(person, { admin: data.admin, identity: data.identity, people: data.people }), blocked };
}

// Ce que la personne qui lit voit : sans les personnes masquées, sauf pour un administrateur et pour la personne elle-même. { ...read, people, tree, masked }
// où `masked` est l'ensemble des lignes masquées qui restent à l'écran (elles s'y voient grisées). Sans l'option, rien ne change.
export function presenceView(read, { admin = false, identity = '' } = {}) {
  const masked = maskedRows(read);
  if (!masked.size) return { ...read, masked };
  const mine = mineOf(read.people, identity);
  const people = read.people.filter(person => !masked.has(person.row) || admin || (mine && mine.row === person.row));
  const shown = new Set([...masked].filter(row => people.some(person => person.row === row)));
  const { levels } = read.config;
  return { ...read, people, tree: buildTree(people, levels, read.annuaire.name, read.empties),
    view: buildView(people, levels, read.annuaire.name, read.empties, read.regroup), masked: shown };
}
