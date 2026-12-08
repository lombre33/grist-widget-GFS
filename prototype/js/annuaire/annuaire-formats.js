// Les formats sous lesquels l'annuaire donne les adresses d'une liste de personnes (module Annuaire, demande du porteur du 08/12 : « afficher rapidement
// l'e-mail de tout le monde en plusieurs formats : un par ligne, avec séparateur, export CSV »). Du code sans effet de bord, essayé sous Node
// (test/annuaire-formats.test.mjs) ; la fenêtre est à js/annuaire/annuaire-lists-window.js.
//
// Quatre formats : `lines` (une adresse par ligne), `sep` (sur une ligne, avec un séparateur : « ; » pour Outlook, « , » pour la plupart des autres,
// espace), `table` (un tableau à coller dans un tableur : tabulations) et `csv` (le fichier, avec les colonnes choisies). Avec « les noms », une adresse
// s'écrit « Nom <adresse> » comme une messagerie l'écrit : le nom est mis entre guillemets quand il contient une virgule, un point-virgule ou un autre signe
// qu'un destinataire ne laisserait pas passer.

import { csvOf, formulaSafe } from './annuaire-mail.js';

export const FORMATS = Object.freeze(['lines', 'sep', 'table', 'csv']);
export const SEPARATORS = Object.freeze([{ id: 'semi', text: '; ' }, { id: 'comma', text: ', ' }, { id: 'space', text: ' ' }, { id: 'custom', text: '' }]);
export const CUSTOM_MAX = 5;
// Les colonnes qu'un tableau ou un CSV garde au départ (celles que l'annuaire n'a pas sont ignorées).
export const DEFAULT_COLUMNS = Object.freeze(['name', 'email', 'title']);

// Les choix de la fenêtre, lus sans jamais échouer (ils viennent du navigateur de la personne ou d'une version plus ancienne).
export function readFormat(input) {
  const o = input && typeof input === 'object' ? input : {};
  const custom = typeof o.custom === 'string' ? o.custom.replace(/[\r\n]/g, '').slice(0, CUSTOM_MAX) : '';
  const columns = Array.isArray(o.columns) ? [...new Set(o.columns.filter(key => typeof key === 'string' && key.length <= 80))] : null;
  return { format: FORMATS.includes(o.format) ? o.format : 'lines', sep: SEPARATORS.some(s => s.id === o.sep) ? o.sep : 'semi', custom, names: o.names === true,
    columns: columns && columns.length ? columns : null };
}

// Le séparateur écrit : celui qu'on a choisi, ou « ; » quand « autre » est vide (un séparateur vide collerait les adresses les unes aux autres).
export function separatorText(prefs) {
  const found = SEPARATORS.find(each => each.id === prefs.sep);
  return found && found.id !== 'custom' ? found.text : (prefs.custom || '; ');
}

// Un nom tel qu'une adresse l'écrit : sans retour à la ligne ni signe de commande, entre guillemets (et « " » ou « \ » protégés) quand il en a besoin.
export function displayName(name) {
  const clean = String(name ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return /[",;:<>@()[\]\\]/.test(clean) ? `"${clean.replace(/(["\\])/g, '\\$1')}"` : clean;
}

// Une personne telle que son adresse s'écrit : « Nom <adresse> » (ou l'adresse seule quand elle n'a pas de nom, ou qu'on n'a pas demandé les noms).
export function nameAddress(person, names) {
  const address = String(person.email || '').trim();
  const name = names ? displayName(person.name) : '';
  return name && address ? `${name} <${address}>` : address;
}

// Les adresses d'une liste de personnes, une fois chacune (à la casse près), dans l'ordre ; les personnes sans adresse n'y sont pas.
export function addressEntries(people, names = false) {
  const seen = new Set();
  const out = [];
  for (const person of people) {
    const key = String(person.email || '').trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(nameAddress(person, names));
  }
  return out;
}

// Une cellule de tableau : une tabulation ou un retour à la ligne y deviennent des espaces (ils casseraient les colonnes), le reste est protégé d'une formule.
const cell = value => formulaSafe(String(value ?? '').replace(/\t/g, ' '));

// Le tableau à coller : une ligne d'en-têtes puis une ligne par personne, séparées par des tabulations.
export function tableText(people, columns) {
  const rows = [columns.map(column => column.label), ...people.map(person => columns.map(column => column.of(person)))];
  return rows.map(row => row.map(cell).join('\t')).join('\n');
}

// Les colonnes que ces choix gardent, dans l'ordre où l'annuaire les offre ; `offered` : ce que csvColumns rend.
export function pickColumns(offered, prefs) {
  const wanted = new Set(prefs.columns || DEFAULT_COLUMNS);
  const picked = offered.filter(column => wanted.has(column.key));
  return picked.length ? picked : offered.filter(column => DEFAULT_COLUMNS.includes(column.key)).slice(0, 2);
}

// Le texte d'un format : { text, count (les adresses ou les lignes), ext, type }. `offered` : les colonnes offertes (csvColumns).
export function formatText(people, prefs, offered) {
  const { format } = prefs;
  if (format === 'csv') return { text: csvOf(people, pickColumns(offered, prefs)), count: people.length, ext: 'csv', type: 'text/csv;charset=utf-8' };
  if (format === 'table') return { text: tableText(people, pickColumns(offered, prefs)), count: people.length, ext: 'tsv',
    type: 'text/tab-separated-values;charset=utf-8' };
  const entries = addressEntries(people, prefs.names);
  return { text: entries.join(format === 'sep' ? separatorText(prefs) : '\n'), count: entries.length, ext: 'txt', type: 'text/plain;charset=utf-8' };
}
