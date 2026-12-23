// « Accès d'une personne », lot 3 (22/12 ; contrats 11.7, point 13.s) : le retour en arrière d'une reprise. Avant d'écrire, GFS garde l'état d'avant de chaque
// ligne qu'il change, dans une ligne réservée du rangement (`GFS_Filing`, `User` = « @reprise » : les règles du rangement ne la laissent lire et écrire qu'aux
// propriétaires, mesuré, faits vérifiés 348). On garde les 10 dernières. Du code pur : js/sharing/transfer-control.js lit et écrit.
//   - un changement de valeurs revient seulement si la cellule vaut encore ce que la reprise y a écrit (sinon la personne l'a changée depuis : elle se liste,
//   et le
//     retour est partiel) ;
//   - une ligne retirée se remet avec ce qu'on en a gardé (l'auteur d'un partage compris).

import { Ops } from './transfer-ops.js';

export const REPRISE_USER = '@reprise';
export const REPRISE_APP = 'gfs';
export const KEEP = 10;
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// La ligne de `GFS_Filing` qui garde une reprise : { User, App, File (l'heure, qui la distingue), Value (le JSON) }.
export function repriseRecord({ at, by, from, to, mode, total, steps }) {
  return { User: REPRISE_USER, App: REPRISE_APP, File: at, Value: JSON.stringify({ v: 1, at, by, from, to, mode, n: total, steps }) };
}

// Les reprises gardées, de la plus récente à la plus ancienne : { id, at, by, from, to, mode, n, steps }. Une ligne illisible est ignorée.
export function readReprises(filingRows) {
  const out = [];
  for (const row of filingRows || []) {
    if (row.User !== REPRISE_USER || row.App !== REPRISE_APP) continue;
    try {
      const value = JSON.parse(row.Value);
      if (value && value.v === 1 && Array.isArray(value.steps)) out.push({ id: row.id, ...value });
    } catch (error) { /* une valeur illisible n'est pas une reprise */ }
  }
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

// Les lignes à retirer pour qu'il en reste `KEEP` une fois la nouvelle écrite : les plus anciennes.
export const reprisesToDrop = filingRows => readReprises(filingRows).slice(KEEP - 1).map(item => item.id);

// Le retour en arrière : `saved` (une reprise lue), `current` { table: lignes lues d'à présent }. Rend { actions, restored (les lignes revenues), skipped (les
// cellules ou lignes qui ont changé depuis : { table, id, column?, reason: 'changed' | 'gone' }) }.
export function planUndo(saved, current) {
  const ops = new Ops();
  const adds = [];
  const skipped = [];
  let restored = 0;
  const rowsOf = table => current[table] || [];
  for (const step of [...saved.steps].reverse()) {
    if (step.k === 'set') {
      const row = rowsOf(step.t).find(item => item.id === step.id);
      if (!row) { skipped.push({ table: step.t, id: step.id, reason: 'gone' }); continue; }
      const patch = {};
      for (const [column, [before, after]] of Object.entries(step.c)) {
        if (same(row[column], after)) patch[column] = before; else skipped.push({ table: step.t, id: step.id, column, reason: 'changed' });
      }
      if (Object.keys(patch).length) { ops.set(step.t, row, patch); restored += 1; }
    } else if (step.k === 'del') {
      const back = rowsOf(step.t).some(item => Object.entries(step.rec).every(([column, value]) => same(item[column], value)));
      if (back) continue;
      // Le même numéro de ligne quand il est libre : un partage de dossier par numéro (`//5`) retrouve son dossier.
      adds.push(['AddRecord', step.t, rowsOf(step.t).some(item => item.id === step.id) ? null : step.id, step.rec]);
      restored += 1;
    }
  }
  return { ok: true, actions: [...ops.actions(), ...adds], restored, skipped };
}
