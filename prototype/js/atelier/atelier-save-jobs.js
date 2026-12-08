// Ce que l'enregistrement de l'atelier PDF écrit (demande du porteur du 08/12) : du code sans écran (essayé sous Node). Deux choix, ceux de la maquette :
// « Travail temporaire » (seule la version finale reste : un PDF) et « Tout conserver » (l'original, une version par geste qui a changé le document final, puis
// la version finale), avec le poids que chacun représente. Pendant le travail, GFS ne garde qu'un plan (js/atelier/atelier-plan.js) : rien ici ne fabrique un
// PDF, les poids sont des estimations, le vrai poids est dit une fois le PDF fait. Ce module dit quoi écrire et sous quel nom ; js/atelier/atelier-save.js
// l'écrit.

import { cleanName, sameName } from '../files/gfs-files.js';
import * as plan from './atelier-plan.js';
import { weightFactor } from './atelier-marks.js';

export const KEEP = Object.freeze({ temp: 'temp', all: 'all' });

// Le nom sans son « .pdf » (les noms des versions s'écrivent à partir de lui).
export const baseOf = name => String(name ?? '').replace(/\.pdf$/i, '').trim();

// Le PDF d'origine du document final : la source de sa ligne quand c'est un PDF (une ligne vierge, faite d'extraits, n'a pas d'original).
export function originalOf(work) {
  const line = plan.finalLine(work);
  return line && line.kind === 'file' ? work.sources[line.src] || null : null;
}

// Les écritures du choix `keep` pour le nom `name` :
//   { rename: { file, name } | null   le PDF d'origine du document, s'il porte le nom de la version finale : il prend « Nom (avant).pdf » pour libérer son nom,
//     original: { blob, name, bytes } | null   l'original pris sur l'ordinateur : il n'est nulle part dans le document, « Tout conserver » le garde (celui
//                                              d'une colonne
//       « Pièces jointes » reste dans sa cellule : jamais copié),
//     steps: [{ n, name, pages, decor, label, bytes }]   les versions, dans l'ordre (`decor` : les repères que la version porte),
//     final: { name, pages, decor, bytes } }
// Rien d'autre que « Tout conserver » n'écrit autre chose que la version finale.
export function jobsOf(work, { name, keep, t }) {
  const line = plan.finalLine(work);
  const base = baseOf(name);
  const final = { name: cleanName(name), pages: line.pages, decor: line.decor || null,
    bytes: Math.round(plan.estimateBytes(work, line.pages) * weightFactor(line.decor)) };
  const jobs = { rename: null, original: null, steps: [], final };
  if (keep !== KEEP.all) return jobs;
  const original = originalOf(work);
  const before = t('at.save.fileBefore', { base });
  if (original && original.origin.kind === 'kept' && sameName(original.origin.file.name, final.name)) jobs.rename = { file: original.origin.file,
    name: before };
  else if (original && original.origin.kind === 'computer' && original.origin.blob && !original.origin.generated) jobs.original = { blob: original.origin.blob,
    name: before,
    bytes: original.size };
  jobs.steps = plan.versionsOf(work).map((version, i) => ({ n: i + 1, name: t('at.save.fileStep', { base, n: i + 1 }), pages: version.pages,
    decor: version.decor, label: version.label,
    bytes: Math.round(plan.estimateBytes(work, version.pages) * weightFactor(version.decor)) }));
  return jobs;
}

// Ce que les écritures représentent : { count (les PDF que GFS ajoute), bytes (leur poids estimé), rows (le détail : [{ kind, label, bytes, here }]) }.
// `here` : le PDF est déjà dans le document (une ligne qui dit son poids sans le compter : l'original d'un PDF du document).
export function summaryOf(work, jobs, t) {
  const rows = [];
  const original = originalOf(work);
  if (jobs.original) rows.push({ kind: 'original', label: t('at.save.detailOriginal'), bytes: jobs.original.bytes, here: false });
  else if (original && ['kept', 'attachment'].includes(original.origin.kind)) rows.push(
    { kind: 'original', label: t('at.save.detailOriginal'), bytes: original.size, here: true });
  jobs.steps.forEach(step => rows.push({ kind: 'step', label: t('at.save.detailStep',
    { n: step.n, label: step.label && step.label.key ? t(step.label.key, step.label.vars) : '' }),
    bytes: step.bytes, here: false }));
  rows.push({ kind: 'final', label: t('at.save.detailFinal'), bytes: jobs.final.bytes, here: false });
  const added = rows.filter(row => !row.here);
  return { count: added.length, bytes: added.reduce((sum, row) => sum + row.bytes, 0), rows };
}
