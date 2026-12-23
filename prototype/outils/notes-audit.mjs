// Réduit les rapports de GW Audit (gwaudit, `--json`) à ce que l'onglet « Audit » de la fenêtre « Sécurité » montre : bibliotheques/notes-audit.json. La note
// et le verdict de l'outil, la note de chaque partie, et ses constats qui demandent quelque chose (pas les « info »), réunis par règle. L'avis de GFS sur un
// constat (« voulu », « faux positif ») vient de bibliotheques/avis-audit.json, écrit à la main. Rien n'est appelé : les rapports sont des fichiers.
//
//   node outils/notes-audit.mjs --outil <commit de gwaudit> gfs=<rapport.json>@<commit> publipostage=<rapport.json>@<commit> …
//
// Une app absente de la commande garde la mesure que le fichier porte déjà.

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const NOTES_PATH = `${ROOT}bibliotheques/notes-audit.json`;
export const AVIS_PATH = `${ROOT}bibliotheques/avis-audit.json`;
const PARTS = ['A', 'B', 'C', 'D', 'E', 'F'];
const VERDICTS = Object.freeze({ CONFORME: 'conforme', 'CONFORME SOUS RÉSERVE': 'reserve', 'NON CONFORME': 'non' });
const RANK = Object.freeze({ critique: 0, bloquant: 0, majeur: 1, mineur: 2 });

// Les constats d'une partie, un par règle : la plus grave d'abord ; `n` : combien de fois la règle s'est relevée.
function findingsOf(part, axis, opinions) {
  const byRule = new Map();
  for (const each of axis.constats) {
    if (!(each.severite in RANK) && !each.bloquant) continue;
    const kept = byRule.get(each.regle);
    if (kept) { kept.n += 1; continue; }
    byRule.set(each.regle, { partie: part, regle: each.regle, severite: each.bloquant ? 'bloquant' : each.severite, n: 1, titre: each.titre });
  }
  return [...byRule.values()].sort((a, b) => RANK[a.severite] - RANK[b.severite])
    .map(found => (opinions[found.regle] ? { ...found, avis: opinions[found.regle].avis, motif: opinions[found.regle].motif } : found));
}

// Ce qu'un rapport devient pour une app. `opinions` : { <règle>: { avis, motif } }.
export function noteOf(report, ref, opinions = {}) {
  const verdict = VERDICTS[report.verdict];
  if (!Number.isFinite(report.scoreGlobal) || !verdict) throw new Error(`rapport sans note ou verdict inconnu : ${report.verdict}`);
  const axes = PARTS.filter(part => report.axes[part] && Number.isFinite(report.axes[part].score));
  return { mesure: String(report.genereLe).slice(0, 10), ref, note: report.scoreGlobal, verdict,
    parties: Object.fromEntries(axes.map(part => [part, report.axes[part].score])),
    constats: axes.flatMap(part => findingsOf(part, report.axes[part], opinions)) };
}

async function readJson(path, otherwise) {
  try { return JSON.parse(await readFile(path, 'utf8')); } catch (error) { if (error.code === 'ENOENT' && otherwise !== undefined) return otherwise; throw error; }
}

async function main(argv) {
  const at = argv.indexOf('--outil');
  const tool = at < 0 ? null : argv[at + 1];
  const wanted = argv.filter((arg, index) => index !== at && index !== at + 1 && arg.includes('='));
  if (!tool || !wanted.length) throw new Error('usage : node outils/notes-audit.mjs --outil <commit> <id>=<rapport.json>@<commit> …');
  const opinions = await readJson(AVIS_PATH, {});
  const notes = await readJson(NOTES_PATH, { contrat: 0, apps: {} });
  for (const arg of wanted) {
    const [id, rest] = arg.split('=');
    const [path, ref] = rest.split('@');
    notes.apps[id] = noteOf(await readJson(resolve(path)), ref, opinions[id] || {});
  }
  await writeFile(NOTES_PATH, `${JSON.stringify({ contrat: 0, outil: `gwaudit ${tool}`, apps: notes.apps }, null, 1)}\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
