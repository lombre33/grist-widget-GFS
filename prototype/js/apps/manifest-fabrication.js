// La validation de `actions.fabriquer` et `actions.fabrique` (contrats 2.7, point 9) : demander un fichier à une autre app sans l'ouvrir, et en fabriquer un
// pour elle (5.4, point 20). Un fichier à part pour que `manifest.js` reste sous les seuils de l'audit.
//
//   "fabriquer": [ { "app": "publipostage", "formats": ["png", "pdf"] } ]     l'app qui demande : une ligne par app interrogée
//   "fabrique": { "formats": ["png", "pdf"] }                                  l'app qui fabrique : ce qu'elle sait rendre
//
// `formats` est une liste fermée : un format de plus s'ajoute par un avenant au contrat, avec les premiers octets que GFS vérifiera.

export const FABRICATION_FORMATS = Object.freeze(['png', 'pdf']);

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

// Les deux déclarations, dans le manifeste `m` (l'id de l'app sert à refuser qu'elle se demande un fichier à elle-même).
export function checkFabrication(m, errors) {
  const actions = isObject(m.actions) ? m.actions : {};
  if (actions.fabriquer !== undefined) checkAsked(actions.fabriquer, m.id, errors);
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
