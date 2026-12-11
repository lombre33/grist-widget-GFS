// La remise en ordre d'un document déjà partagé, à l'ouverture (11/12, demande du porteur : « bien plus fluide » : un document d'avant ne devait pas demander à
// son propriétaire de deviner deux boutons des Options). Du code sans effet de bord : ce que la lecture légère compte (les fichiers sans auteur) et le délai
// d'un « Plus tard ». Les écritures sont dans js/sharing/upkeep-control.js.

import { helperSetOf, inSet } from './helper-names.js';
import { STAMP } from './sharing-model.js';
import { authorTargets } from './authorless.js';
import { isIdent } from './group-sources.js';

export const LATER_MS = 7 * 24 * 60 * 60 * 1000; // un « Plus tard » vaut une semaine, pour ce document, sur ce navigateur

const quote = value => `'${String(value).replace(/'/g, "''")}'`;

// Les lectures légères qui comptent les fichiers sans auteur, une par table : [{ table, statement }]. Ni l'annuaire, ni une table qui n'a pas (encore) sa
// colonne d'auteur, ni les lignes que l'app déclare n'être pas des fichiers (`exclude`, ses réglages) : les mêmes que `authorlessRows`, sans lire le contenu de
// la table (un modèle de Publipostage+ porte son texte entier). Les noms viennent des tables internes, jamais d'un texte libre ; les valeurs d'exclusion sont
// celles du manifeste de l'app, entre apostrophes doublées.
export function authorlessStatements(existing, targets) {
  const out = [];
  for (const target of authorTargets(targets)) {
    const table = existing.tables.find(row => row.tableId === target.table);
    if (!table || !isIdent(target.table)) continue;
    const columns = new Set(existing.columns.filter(col => col.parentId === table.id).map(col => col.colId));
    const stamp = inSet(STAMP, helperSetOf([...columns]));
    if (!columns.has(stamp) || !isIdent(stamp)) continue;
    const skipped = (target.exclude || []).filter(([column, values]) => columns.has(column) && isIdent(column) && values.length)
      .map(([column, values]) => ` AND CAST(COALESCE("${column}", '') AS TEXT) NOT IN (${values.map(quote).join(', ')})`).join('');
    out.push({ table: target.table, statement: `SELECT COUNT(*) AS n FROM "${target.table}" WHERE TRIM(COALESCE("${stamp}", '')) = ''${skipped}` });
  }
  return out;
}

// Le nombre de fichiers sans auteur du document (`sql(instruction)` : la lecture légère de GFS), ou null quand elle ne peut pas le dire (refusée, coupée) : GFS
// ne demande alors rien, le bouton des Options reste.
export async function countAuthorless(existing, targets, sql) {
  let total = 0;
  try {
    for (const { statement } of authorlessStatements(existing, targets)) {
      const rows = await sql(statement);
      const n = Number(rows && rows[0] && rows[0].n);
      if (!Number.isFinite(n)) return null;
      total += n;
    }
  } catch (error) { return null; }
  return total;
}

// « Plus tard » encore valable : le souvenir est l'heure où la personne l'a dit (`text`), au plus d'une semaine ; une valeur étrangère ou une horloge changée
// n'en est pas un.
export function postponed(text, now) {
  const at = Number(text);
  return typeof text === 'string' && /^\d{10,14}$/.test(text) && Number.isFinite(at) && at <= now && now - at < LATER_MS;
}
