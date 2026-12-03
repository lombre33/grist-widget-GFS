// La validation de `securite` (contrats 2.6, point 19) : les exceptions que le porteur a voulues à la règle S3 (appels sortants fermés) d'une app, une par
// adresse large que sa politique de contenu ouvre. GFS les écrit d'après une décision du porteur, jamais d'après l'app ; le contrôle de sécurité (`gradeS3`)
// les lit et ne change que le jugement de l'adresse nommée : « non tenue » devient « à noter », avec la date de la décision. Une exception qui ne désigne plus
// rien dans la politique ne change rien. Un fichier à part pour que `manifest.js` reste sous les seuils de l'audit.
//
//   "securite": { "exceptions": [ { "directive": "connect-src", "source": "https://*.icloud.com", "decision": "2026-12-03",
//     "pourquoi": { "fr": "…", "en": "…" } } ] }

import { CALL_DIRECTIVES } from './security-policy.js';

const FIELDS = ['directive', 'source', 'decision', 'pourquoi'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const WHY_MAX = 400;

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value, max) => typeof value === 'string' && value.trim() !== '' && value.length <= max;

function checkEntry(entry, where, seen, errors) {
  if (!isObject(entry)) { errors.push(`${where} : objet attendu`); return; }
  for (const key of Object.keys(entry)) if (!FIELDS.includes(key)) errors.push(`${where}.${key} : champ inconnu`);
  if (!CALL_DIRECTIVES.includes(entry.directive)) errors.push(`${where}.directive : une de ${CALL_DIRECTIVES.join(', ')}`);
  if (!isText(entry.source, 200) || !/^(https?:\/\/)?[a-z0-9*.-]+$/i.test(entry.source)) errors.push(
    `${where}.source : une adresse (ou « https: »), sans chemin`);
  if (typeof entry.decision !== 'string' || !DATE_RE.test(entry.decision)) errors.push(`${where}.decision : une date AAAA-MM-JJ`);
  const why = entry.pourquoi;
  if (!isObject(why) || !isText(why.fr, WHY_MAX) || !isText(why.en, WHY_MAX)) errors.push(
    `${where}.pourquoi : une phrase en français et en anglais (${WHY_MAX} signes au plus)`);
  const key = `${entry.directive} ${String(entry.source).toLowerCase()}`;
  if (seen.has(key)) errors.push(`${where} : ${key} déjà déclarée`);
  seen.add(key);
}

export function checkSecurity(m, errors) {
  if (m.securite === undefined) return;
  if (!isObject(m.securite)) { errors.push('securite : objet attendu'); return; }
  for (const key of Object.keys(m.securite)) if (key !== 'exceptions') errors.push(`securite.${key} : champ inconnu`);
  const list = m.securite.exceptions;
  if (list === undefined) return;
  if (!Array.isArray(list)) { errors.push('securite.exceptions : liste attendue'); return; }
  const seen = new Set();
  list.forEach((entry, index) => checkEntry(entry, `securite.exceptions[${index}]`, seen, errors));
}
