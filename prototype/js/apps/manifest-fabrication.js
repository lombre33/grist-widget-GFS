// La validation de `actions.fabriquer` et `actions.fabrique` (contrats 2.7, point 9) : demander un fichier à une autre app sans l'ouvrir, et en fabriquer un
// pour elle (5.4, point 20). Un fichier à part pour que `manifest.js` reste sous les seuils de l'audit.
//
//   "fabriquer": [ { "app": "publipostage", "formats": ["png", "pdf"] } ]     l'app qui demande : une ligne par app interrogée
//   "fabrique": { "formats": ["png", "pdf"] }                                  l'app qui fabrique : ce qu'elle sait rendre
//
//   "exporter": { "document": "docx", "grille": "xlsx", "presentation": "pptx", "email": "eml", "tableau": ["json", "pdf"] }
//       l'app qui sait rendre UN de ses fichiers, sans ligne ni table : une ligne par type de fichier qu'elle déclare dans `fichiers`, avec son format
//       naturel ; une LISTE de formats (23/12, Board+ : « les deux », le `.json` que l'app rouvre et un PDF) donne un fichier par format, côte à côte dans le
//       ZIP ;
//       l'explorateur de GFS le demande pour son « Télécharger en ZIP » (contrats 5.4, point 29)
//
//   "demander": [ { "app": "calendrier", "actions": ["evenement.creer"] } ] l'app qui demande à une autre d'écrire chez elle (5.4, point 30) : une ligne par
//   app
//   "accepte": [ { "action": "evenement.creer" } ]                             l'app qui reçoit : les actions qu'elle sait faire
//
// `formats` est une liste fermée : un format de plus s'ajoute par un avenant au contrat, avec les premiers octets que GFS vérifiera. Les `actions` de
// `demander` et `accepte` sont une liste fermée de même (`DEMAND_ACTIONS`).

export const FABRICATION_FORMATS = Object.freeze(['png', 'pdf']);
export const EXPORT_FORMAT_LIST = Object.freeze(['docx', 'xlsx', 'pptx', 'eml', 'json', 'pdf']);
export const EXPORT_FORMATS_MAX = 3; // des formats d'un même type : le ZIP d'un fichier reste lisible
export const DEMAND_ACTIONS = Object.freeze(['evenement.creer']); // les actions qu'une app demande à une autre (contrats 5.4, point 30)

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

// Les formats qu'une valeur de `actions.exporter` dit : un format (texte) ou une liste de formats, ou null quand elle n'est ni l'un ni l'autre.
const listOf = value => (typeof value === 'string' ? [value] : (Array.isArray(value) ? value : null));

// `actions.exporter` : un type de fichier que l'app déclare, un format de la liste fermée ou une liste de formats (sans doublon, trois au plus).
function checkExport(exporter, m, errors) {
  if (!isObject(exporter)) { errors.push('actions.exporter : objet { type: format ou [formats] } attendu'); return; }
  const types = fileTypesOf(m);
  for (const [type, value] of Object.entries(exporter)) {
    const name = type.slice(0, 40);
    const formats = listOf(value);
    if (!types.includes(type)) errors.push(`actions.exporter ${name} : type absent de fichiers[].types`);
    if (!formats || formats.length === 0) { errors.push(`actions.exporter ${name} : un format, ou une liste de formats, attendu`); continue; }
    if (formats.length > EXPORT_FORMATS_MAX) errors.push(`actions.exporter ${name} : ${EXPORT_FORMATS_MAX} formats au plus`);
    formats.forEach((format, at) => {
      if (!EXPORT_FORMAT_LIST.includes(format)) errors.push(
        `actions.exporter ${name} : format « ${String(format).slice(0, 20)} » inconnu (${EXPORT_FORMAT_LIST.join(', ')})`);
      else if (formats.indexOf(format) !== at) errors.push(`actions.exporter ${name} : format ${format} déjà déclaré`);
    });
  }
}

// Une liste d'actions de la liste fermée : non vide, sans doublon. Rend les raisons d'un refus.
function actionProblems(list, what) {
  if (!Array.isArray(list) || list.length === 0) return [`${what} : liste non vide attendue`];
  const problems = [];
  list.forEach((action, at) => {
    if (!DEMAND_ACTIONS.includes(action)) problems.push(`${what} : action « ${String(action).slice(0, 40)} » inconnue (${DEMAND_ACTIONS.join(', ')})`);
    else if (list.indexOf(action) !== at) problems.push(`${what} : action ${action} déjà déclarée`);
  });
  return problems;
}

// `actions.demander` : une ligne `{ app, actions }` par app interrogée, jamais l'app elle-même.
function checkDemand(demand, selfId, errors) {
  if (!Array.isArray(demand)) { errors.push('actions.demander : liste attendue'); return; }
  const seen = new Set();
  for (const item of demand) {
    if (!isObject(item) || typeof item.app !== 'string' || item.app === '') { errors.push('actions.demander[] : { app, actions } attendu'); continue; }
    if (item.app === selfId) errors.push('actions.demander : une app ne se demande pas une action à elle-même');
    else if (seen.has(item.app)) errors.push(`actions.demander ${item.app} : app déjà déclarée`);
    seen.add(item.app);
    errors.push(...actionProblems(item.actions, `actions.demander ${item.app}`));
  }
}

// `actions.accepte` : une ligne `{ action }` par action que l'app sait faire.
function checkAccepted(accepted, errors) {
  if (!Array.isArray(accepted)) { errors.push('actions.accepte : liste attendue'); return; }
  const seen = new Set();
  for (const item of accepted) {
    if (!isObject(item) || typeof item.action !== 'string') { errors.push('actions.accepte[] : { action } attendu'); continue; }
    if (!DEMAND_ACTIONS.includes(item.action)) errors.push(`actions.accepte : action « ${item.action.slice(0, 40)} » inconnue (${DEMAND_ACTIONS.join(', ')})`);
    else if (seen.has(item.action)) errors.push(`actions.accepte : action ${item.action} déjà déclarée`);
    seen.add(item.action);
  }
}

// Les déclarations, dans le manifeste `m` (l'id de l'app sert à refuser qu'elle se demande un fichier, ou une action, à elle-même).
export function checkFabrication(m, errors) {
  const actions = isObject(m.actions) ? m.actions : {};
  if (actions.demander !== undefined) checkDemand(actions.demander, m.id, errors);
  if (actions.accepte !== undefined) checkAccepted(actions.accepte, errors);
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

// Ce que l'app demande à l'app `appId` (contrats 5.4, point 30) : les actions déclarées, ou [] (manifeste lu sans validation : la forme est vérifiée ici
// encore).
export function demandAsked(manifest, appId) {
  const list = manifest && manifest.actions && Array.isArray(manifest.actions.demander) ? manifest.actions.demander : [];
  const entry = list.find(item => isObject(item) && item.app === appId);
  return entry && Array.isArray(entry.actions) ? entry.actions.filter(action => DEMAND_ACTIONS.includes(action)) : [];
}

// Les actions que l'app sait faire quand une autre les lui demande : celles de `actions.accepte`, ou [].
export function demandAccepted(manifest) {
  const list = manifest && manifest.actions && Array.isArray(manifest.actions.accepte) ? manifest.actions.accepte : [];
  return list.map(item => (isObject(item) ? item.action : null)).filter(action => DEMAND_ACTIONS.includes(action));
}

// Ce que l'app sait fabriquer : les formats déclarés, ou [].
export function fabricationMade(manifest) {
  const made = manifest && manifest.actions && manifest.actions.fabrique;
  return isObject(made) && Array.isArray(made.formats) ? made.formats.filter(format => FABRICATION_FORMATS.includes(format)) : [];
}

// Les formats dans lesquels l'app rend un fichier de ce type pour l'explorateur de GFS, dans l'ordre où elle les déclare : [] (type non déclaré), sans ceux
// hors liste ni les doublons.
export function exportFormats(manifest, type) {
  const exporter = manifest && manifest.actions && manifest.actions.exporter;
  const declared = isObject(exporter) && Object.hasOwn(exporter, type) ? listOf(exporter[type]) : null;
  return declared ? declared.filter((format, at) => EXPORT_FORMAT_LIST.includes(format) && declared.indexOf(format) === at).slice(0, EXPORT_FORMATS_MAX) : [];
}

// Le premier de ces formats (celui d'un « Télécharger » qui n'en demande pas un), ou null.
export function exportFormat(manifest, type) {
  return exportFormats(manifest, type)[0] ?? null;
}
