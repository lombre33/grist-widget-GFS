// Les tables liées à un fichier (contrats 2.4 `fichiers[].partage.liees`, 11.19) : les événements d'un agenda, les versions et les commentaires d'un modèle. Ce
// sont des lignes d'une autre table de l'app qui renvoient à la ligne du fichier par une Référence ; elles doivent suivre le partage de leur fichier, sans
// table, droit ni fenêtre de plus. Du code pur (sans effet de bord) : `sharing-model.js` s'en sert pour poser les colonnes et les règles dans la même liasse
// que celles du fichier.
//
// Mesuré dans un vrai Grist 1.7.19 (faits vérifiés, 231, labo/run-agendas-liees.mjs) : une règle d'accès ne traverse PAS une Référence (`rec.Agenda.Nom` est
// faux, `rec.Agenda == 1` est vrai), ni un indice (`rec.liste[1]`), ni un appel (`len(...)`). Il faut donc recopier sur la table liée, par une formule, les
// listes que lisent les règles du fichier, **sous les mêmes noms** : les règles du fichier, adaptées à ce qui change, s'y posent alors telles quelles.

import { inSet } from './helper-names.js';

// Les listes d'adresses (et de catégories) que les règles d'un fichier lisent, recopiées sur sa table liée.
export const LINKED_LISTS = Object.freeze(['GFS_Readers', 'GFS_Writers', 'GFS_Admins', 'GFS_Denied', 'GFS_Cats', 'GFS_CatsWrite']);

// Les colonnes d'aide d'une table liée : une formule par liste, sous le jeu de noms de la table du fichier (`names` : `inSet` de js/sharing/helper-names.js,
// appliqué par l'appelant). Liée par une Référence (`link.colonne`), la formule la suit. Liée par une CLÉ de texte (`link.fichier` : la colonne de la table du
// fichier, `table`, qui porte la même clé, comme `poids.liees` : les versions de Publipostage+, rangées par leur jeton), elle cherche la ligne du fichier par
// cette clé ; une clé vide ne rattache rien (sans ce garde, `lookupOne` rendrait la première ligne sans clé).
export const linkedColumns = (link, names = text => text, table = '') => LINKED_LISTS.map(list => Object.freeze({
  id: names(list), type: 'Any', isFormula: true, formula: link.fichier ?
    `return tuple(($${link.colonne} and ${table}.lookupOne(${link.fichier}=$${link.colonne}).${names(list)}) or ())` :
    `return tuple($${link.colonne}.${names(list)} or ())` }));

// Une règle de fichier qui lisait la ligne avant (`rec.GFS_…`) lit la ligne telle qu'elle sera après (`newRec.GFS_…`).
const asNew = text => String(text).replace(/\brec\.(GFS_\w+)/g, 'newRec.$1');

// Les règles d'une table liée, d'après les parties des règles de son fichier (`fileRuleParts` de sharing-model.js, déjà au jeu de noms de la table). Les mêmes
// règles, deux changements : celui qui écrit ou administre ne SORT pas un événement de son agenda (la condition porte aussi sur `newRec`), et l'on n'AJOUTE un
// événement qu'à un agenda où l'on écrit ou administre (`newRec`) ; plus de ligne « à son nom ». Les lignes réservées (`open`) n'existent pas ici. `link.acces
// === 'ecriture'` (les versions d'un fichier : elles gardent ce qu'on y a retiré) : la règle de ceux qui ne font que lire disparaît, la table ne se lit ni ne
// s'écrit que de ceux qui écrivent ou administrent le fichier.
export function linkedRules(parts, rule, link = {}) {
  const both = part => `(${part.formula}) and (${asNew(part.formula)})`;
  return [
    parts.owner,
    parts.denied,
    rule(both(parts.admins), '+RUD', 'les administrateurs du fichier gèrent ses lignes liées, sans les sortir de leur fichier'),
    rule(both(parts.writers), '+RUD', 'ceux qui écrivent dans le fichier modifient ses lignes liées, sans les sortir de leur fichier'),
    ...(link.acces === 'ecriture' ? [] : [parts.readers]),
    rule(`(${asNew(parts.writers.formula)}) or (${asNew(parts.admins.formula)})`, '+C', 'on ajoute une ligne liée à un fichier où l’on écrit'),
    parts.rest,
  ];
}

// Les tables liées aux fichiers de ces cibles (`target.linked`, du manifeste) que le document porte : la table est là et sa colonne est une Référence vers la
// table du fichier (ou, avec `fichier`, une clé de texte que la table du fichier porte aussi) ; une table qui porte des règles d'un autre auteur est laissée
// (`skipped`), comme une table de fichiers. [{ target, link }]
const joined = (view, target, link) => (link.fichier ? view.columnsOf(link.table).has(link.colonne) && view.columnsOf(target.table).has(link.fichier) :
  view.refersTo(link.table, link.colonne, target.table));
export function linkedOf(view, targets, skipped) {
  const out = [];
  for (const target of targets) {
    for (const link of target.linked || []) {
      if (!view.hasTable(link.table) || !joined(view, target, link)) continue;
      if (view.foreign(link.table)) { skipped.push(link.table); continue; }
      out.push({ target, link });
    }
  }
  return out;
}

// Une table liée est à jour quand elle porte ses colonnes d'aide et la règle des refus, comme une table de fichiers.
export const linkedCovered = (view, { target, link }) => view.mine(link.table).some(item =>
  String(item.aclFormula || '').includes(inSet('GFS_Denied', target.set))) &&
  linkedColumns(link, text => inSet(text, target.set), target.table).every(column => view.columnsOf(link.table).has(column.id));

