// Jouer une requête de la console SQL (contrats 6.4 point 45) : la garde (js/console/console-guard.js), puis `GET /sql` par le cadre d'envoi
// (js/broker/transfer.js), avec le jeton que la page de GFS a déjà appris (js/broker/sql-gate.js). La console ne passe pas par `createSqlGate().read` :
// celui-ci ferme la lecture légère de toute la page au premier refus, et une requête qu'un pare-feu refuse (« case when », mesuré en novembre, faits vérifiés
// 136) n'a pas à priver l'explorateur de ses lectures légères. Elle lui emprunte seulement ce qu'il sait : `denied()` dit si Grist a déjà refusé le jeton en
// lecture seule, et la requête part alors d'emblée avec celui qui peut écrire (un document à règles d'accès ne rend `/sql` qu'à lui, à son propriétaire). Si
// Grist le refuse d'abord, elle repart une fois avec l'autre ; ce jeton ne porte que des lectures (la garde a refusé tout le reste) et ne sort jamais de la
// page : il va dans l'adresse du cadre d'envoi, comme celui du poids.

import { check } from './console-guard.js';
import { reasonOf } from '../broker/sql-gate.js';

// Les lignes gardées d'un résultat : Grist coupe une lecture à une seconde, un résultat plus long n'arrive pas ; au-delà, la fenêtre dit « tronqué ».
export const ROWS_MAX = 20000;

// Les colonnes d'un résultat, dans l'ordre où Grist les rend : l'union des clés, à leur première apparition ; une réponse sans ligne n'en a aucune.
export function shape(records, ms) {
  const columns = [];
  const known = new Set();
  for (const record of records) {
    for (const key of Object.keys(record)) {
      if (!known.has(key)) { known.add(key); columns.push(key); }
    }
  }
  const kept = records.slice(0, ROWS_MAX);
  return { ok: true, columns, rows: kept.map(record => columns.map(column => (column in record ? record[column] : null))), total: records.length,
    truncated: records.length > ROWS_MAX, ms };
}

// Pourquoi Grist ou le réseau a refusé, dans les mots de la fenêtre : `denied` (403 : la lecture SQL est réservée à qui peut tout copier), `network` (aucune
// réponse
// lisible : un pare-feu devant Grist ou un serveur éteint, la page ne peut pas les distinguer), `slow` (coupée à une seconde), `sql` (Grist dit son erreur :
//   une table ou une colonne qui n'existe pas, une faute de syntaxe ; `detail` porte son texte), `failed` (le reste : le jeton, le délai du cadre).
export function describe(error) {
  const reason = reasonOf(error);
  const detail = String((error && error.message) || '');
  if (reason === 'denied') return { problem: 'denied', detail };
  if (reason === 'network') return { problem: 'network', detail: '' };
  if (reason === 'slow') return { problem: /interrupt|slow statement/i.test(detail) ? 'slow' : 'sql', detail };
  return { problem: 'failed', detail };
}

// Les lignes que Grist rend pour une requête que la garde a laissée partir : avec le jeton de lecture, ou d'emblée avec celui qui peut écrire quand Grist l'a
// déjà refusé à la lecture seule ; une fois le jeton refusé, la requête repart avec l'autre. Lève l'erreur de Grist ou du réseau (`describe` la dit).
export async function readRecords(text, { sql, denied }) {
  const writable = Boolean(await denied());
  try {
    return await sql(text, writable);
  } catch (error) {
    if (writable || reasonOf(error) !== 'denied') throw error;
    return sql(text, true);
  }
}

// opts : { sql(statement, writable) -> les lignes (`Transfer.sql`), denied() -> vrai quand le jeton en lecture seule est déjà refusé (promesse), now()? }.
// Rend { ok: true, columns, rows, total, truncated, ms } ou { ok: false, problem, detail } : la garde dit `empty`, `long`, `unterminated`, `several`, `kind` ou
// `table` (`detail` : la table), le reste vient de `describe`. Une requête qui part ne lève jamais : tout est dans le rendu.
export async function runStatement(text, { sql, denied, now = () => Date.now() }) {
  const verdict = check(text);
  if (verdict.problem) return { ok: false, problem: verdict.problem, detail: verdict.table || '' };
  const started = now();
  try {
    return shape(await readRecords(text, { sql, denied }), now() - started);
  } catch (error) {
    return { ok: false, ...describe(error) };
  }
}
