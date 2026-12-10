// La validation de `actions.fabriquer` et `actions.fabrique` (contrats 2.7, point 9) : demander un fichier à une autre app sans l'ouvrir, et en fabriquer un
// pour elle (5.4, point 20). Un fichier à part pour que `manifest.js` reste sous les seuils de l'audit.
//
//   "fabriquer": [ { "app": "publipostage", "formats": ["png", "pdf"] } ]     l'app qui demande : une ligne par app interrogée
//   "fabrique": { "formats": ["png", "pdf"] }                                  l'app qui fabrique : ce qu'elle sait rendre
//
//   "exporter": { "document": "docx", "grille": "xlsx", "presentation": "pptx", "email": "eml" }
//       l'app qui sait rendre UN de ses fichiers, sans ligne ni table : une ligne par type de fichier qu'elle déclare dans `fichiers`, avec son format
//       naturel ;
//       l'explorateur de GFS le demande pour son « Télécharger en ZIP » (contrats 5.4, point 29)
//
// `formats` est une liste fermée : un format de plus s'ajoute par un avenant au contrat, avec les premiers octets que GFS vérifiera.

export const FABRICATION_FORMATS = Object.freeze(['png', 'pdf']);
export const EXPORT_FORMAT_LIST = Object.freeze(['docx', 'xlsx', 'pptx', 'eml']);

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// Une liste de formats : non vide, sans doublon, que des formats du contrat. Rend les raisons d'un refus.
function formatProblems(formats) {
  if (!Array.isArray(formats) || formats.length === 0) return ['formats : liste non vide attendue'];
  const problems = [];
  const seen = new Set();
  for (const format of formats) {
    if (!FABRICATION_FORMATS.includes(format)) problems.push(`format « ${String(format).slice(0, 20)} » inconnu (png ou pdf)`);
    else if (seen.has(format)) problems.push(`format ${format} déjà déclaré`);
    seen.add(format);
  }
  return problems;
}

function checkAsked(asked, selfId, errors) {
  if (!Array.isArray(asked)) { errors.push('actions.fabriquer : liste attendue'); return; }
  const seen = new Set();
  for (const item of asked) {
    if (!isObject(item) || typeof item.app !== 'string' || item.app === '') { errors.push('actions.fabriquer[] : { app, formats } attendu'); continue; }
    if (item.app === selfId) errors.push('actions.fabriquer : une app ne se demande pas un fichier à elle-même');
    else if (seen.has(item.app)) errors.push(`actions.fabriquer ${item.app} : app déjà déclarée`);
    seen.add(item.app);
    for (const problem of formatProblems(item.formats)) errors.push(`actions.fabriquer ${item.app} : ${problem}`);
  }
}

// Les types de fichier que l'app déclare dans `fichiers` (leur `valeur`).
const fileTypesOf = m => (Array.isArray(m.fichiers) ? m.fichiers : []).flatMap(spec => (isObject(spec) && Array.isArray(spec.types) ? spec.types : []))
  .map(type => (isObject(type) ? type.valeur : null)).filter(value => typeof value === 'string');

// `actions.exporter` : un type de fichier que l'app déclare, un format de la liste fermée.
function checkExport(exporter, m, errors) {
  if (!isObject(exporter)) { errors.push('actions.exporter : objet { type: format } attendu'); return; }
  const types = fileTypesOf(m);
  for (const [type, format] of Object.entries(exporter)) {
    if (!types.includes(type)) errors.push(`actions.exporter ${type.slice(0, 40)} : type absent de fichiers[].types`);
    if (!EXPORT_FORMAT_LIST.includes(format)) errors.push(
      `actions.exporter ${type.slice(0, 40)} : format « ${String(format).slice(0, 20)} » inconnu (${EXPORT_FORMAT_LIST.join(', ')})`);
  }
}

// Les déclarations, dans le manifeste `m` (l'id de l'app sert à refuser qu'elle se demande un fichier à elle-même).
export function checkFabrication(m, errors) {
  const actions = isObject(m.actions) ? m.actions : {};
  if (actions.fabriquer !== undefined) checkAsked(actions.fabriquer, m.id, errors);
  if (actions.exporter !== undefined) checkExport(actions.exporter, m, errors);
  if (actions.fabrique === undefined) return;
  if (!isObject(actions.fabrique)) { errors.push('actions.fabrique : objet { formats } attendu'); return; }
  for (const problem of formatProblems(actions.fabrique.formats)) errors.push(`actions.fabrique : ${problem}`);
}

// Ce que l'app demande à l'app `appId` : les formats déclarés, ou [] (manifeste lu sans validation : la forme est vérifiée ici encore).
export function fabricationAsked(manifest, appId) {
  const list = manifest && manifest.actions && Array.isArray(manifest.actions.fabriquer) ? manifest.actions.fabriquer : [];
  const entry = list.find(item => isObject(item) && item.app === appId);
  return entry && Array.isArray(entry.formats) ? entry.formats.filter(format => FABRICATION_FORMATS.includes(format)) : [];
}

// Ce que l'app sait fabriquer : les formats déclarés, ou [].
export function fabricationMade(manifest) {
  const made = manifest && manifest.actions && manifest.actions.fabrique;
  return isObject(made) && Array.isArray(made.formats) ? made.formats.filter(format => FABRICATION_FORMATS.includes(format)) : [];
}

// Le format dans lequel l'app rend un fichier de ce type pour l'explorateur de GFS, ou null (type non déclaré, format hors liste).
export function exportFormat(manifest, type) {
  const exporter = manifest && manifest.actions && manifest.actions.exporter;
  const format = isObject(exporter) && Object.hasOwn(exporter, type) ? exporter[type] : null;
  return EXPORT_FORMAT_LIST.includes(format) ? format : null;
}
