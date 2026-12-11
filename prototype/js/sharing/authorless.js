// Les fichiers sans auteur (11/12 ; choix du porteur : « Auteur dès l'import, anciens attribués » ; contrats 11.7, point 13.p). Un fichier ajouté avant que GFS
// connaisse l'adresse de la personne (une table neuve : l'import précède la première ligne de rangement) n'a pas d'auteur : sa colonne d'aide `GFS_Folder` est
// vide, il ne suit ni le partage ni le lien d'un dossier de « Moi », et il traîne à la racine de « Moi » de tout le monde. Depuis le 11/12 Grist écrit l'auteur
// dès la création de la table (js/files/gfs-files.js, `stampColumn`) ; ce module attribue les fichiers d'avant à un propriétaire, qui le demande
// (js/sharing/authorless-control.js). Du code sans effet de bord.

import { aliased, helperSetOf, inSet } from './helper-names.js';
import { ANNUAIRES_TARGET, STAMP } from './sharing-model.js';
import { FILES_APP, filesNamesOfColumns } from '../files/gfs-files.js';

const blank = value => String(value ?? '').trim() === '';

// Les tables où chercher : celles des fichiers de GFS et des apps, avec l'auteur que Grist écrit ; pas l'annuaire (un annuaire principal reste ouvert à tous).
export const authorTargets = targets => (targets || []).filter(target => target && target.stamped && target.prefix !== ANNUAIRES_TARGET.prefix);

// Les numéros de ligne de `data` (une table lue) sans auteur, hors les lignes que l'app déclare n'être pas des fichiers (`exclude`, ses réglages). `wanted` :
// un ensemble de numéros de ligne, pour ne retenir que ceux-là (les fichiers d'un dossier). Rien quand la table n'a pas la colonne : l'ajouter est l'affaire du
// partage.
export function authorlessRows(target, data, wanted = null) {
  const view = aliased(data);
  if (!view || !Array.isArray(view.id) || !Array.isArray(view[STAMP])) return [];
  const skipped = (target.exclude || []).filter(([column]) => Array.isArray(view[column]));
  return view.id.filter((rowId, i) => blank(view[STAMP][i]) && (!wanted || wanted.has(rowId)) &&
    !skipped.some(([column, values]) => values.includes(String(view[column][i]))));
}

// Le nom de la colonne d'auteur tel que la table le porte (`GFS_Auteur` dans un document d'avant l'anglais que Sync+ tient).
const stampOf = data => inSet(STAMP, helperSetOf(Object.keys(data)));

// L'attribution de ces fichiers à `address` : `tables` { table: lue }, `wanted` { table: ensemble de numéros } (null : toutes les lignes sans auteur). Une
// écriture par
// table : l'auteur écrit par Grist et, dans la table des PDF, l'auteur affiché (`Author`) quand il est vide. Rend { ok: true, actions, count, tables: [{ table,
//   count }] }, ou { ok: false, reason } : 'address' (aucune adresse), 'none' (aucun fichier sans auteur).
export function planAuthorless({ targets, tables, address, wanted = null }) {
  const who = String(address ?? '').trim();
  if (!who) return { ok: false, reason: 'address' };
  const actions = []; const done = [];
  for (const target of authorTargets(targets)) {
    const data = tables[target.table];
    const ids = data ? authorlessRows(target, data, wanted ? wanted[target.table] || new Set() : null) : [];
    if (!ids.length) continue;
    actions.push(['BulkUpdateRecord', target.table, ids, { [stampOf(data)]: ids.map(() => who) }]);
    // La colonne d'auteur que l'explorateur affiche (« par ») : celle des PDF de GFS ; les tables des apps tiennent la leur.
    const shown = filesNamesOfColumns(Object.keys(data)).author;
    if (target.prefix === `${FILES_APP}:` && Array.isArray(data[shown])) {
      const at = new Map(data.id.map((rowId, i) => [rowId, i]));
      const blanks = ids.filter(rowId => blank(data[shown][at.get(rowId)]));
      if (blanks.length) actions.push(['BulkUpdateRecord', target.table, blanks, { [shown]: blanks.map(() => who) }]);
    }
    done.push({ table: target.table, count: ids.length });
  }
  const count = done.reduce((sum, item) => sum + item.count, 0);
  return count ? { ok: true, actions, count, tables: done } : { ok: false, reason: 'none' };
}
