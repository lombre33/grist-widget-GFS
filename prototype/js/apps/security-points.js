// Ce que la fenêtre « Sécurité » (js/apps/dependencies-window.js, choix du porteur du 23/12) dit d'abord : les points à régler ou à surveiller et ce que les
// réglages de la personne font charger. Tiré des lignes des bibliothèques (js/apps/dependencies-model.js) et du contrôle de sécurité des apps
// (js/apps/dependencies-security.js), sans rien lire ni écrire. Une app qui n'est pas installée n'a aucun point : elle n'est pas dans les choix de la personne.

const LEVEL_RANK = { critical: 0, high: 1, moderate: 2, low: 3 };
// Les motifs de S2 et S3 qui veulent dire « la page de l'app peut appeler n'importe quelle adresse ».
const OPEN_CODES = ['directives-ouvertes', 'appels-ouverts'];

// Ce que les réglages font d'une bibliothèque : « activated » (une extension ajoutée à une app installée), « onuse » (une fonction propre à une app installée,
// qui la charge quand on s'en sert), « off » (une extension d'une app installée qui n'est pas ajoutée), « none » (aucune app installée ne la demande).
export function categoryOf(row) {
  const uses = row.uses.filter(use => use.unit);
  const extension = state => uses.some(use => use.unit.kind === 'extension' && use.state === state && use.unit.why !== 'app');
  if (extension('active')) return 'activated';
  if (uses.some(use => use.unit.kind === 'native' && use.state !== 'ready')) return 'onuse';
  return extension('installed') ? 'off' : 'none';
}

// Les fonctions ajoutées par les réglages, une par extension : { key, what, appName, app, rows, state }, les apps puis les noms. `state` : « flaw » (un avis de
// sécurité), « newer » (une version plus récente), « unknown » (le relevé ne dit rien), « ok ».
export function loadedFunctions(rows) {
  const found = new Map();
  for (const row of rows) {
    for (const use of row.uses) {
      if (!use.unit || use.unit.kind !== 'extension' || use.state !== 'active' || use.unit.why === 'app') continue;
      const entry = found.get(use.unit.key) || { key: use.unit.key, what: use.what, appName: use.appName, app: use.app, rows: [] };
      if (!entry.rows.includes(row)) entry.rows.push(row);
      found.set(use.unit.key, entry);
    }
  }
  return [...found.values()].map(entry => ({ ...entry, state: stateOfRows(entry.rows) }))
    .sort((a, b) => a.appName.localeCompare(b.appName) || a.what.localeCompare(b.what));
}

function stateOfRows(rows) {
  if (rows.some(row => row.flagged)) return 'flaw';
  if (rows.some(row => row.updatable)) return 'newer';
  return rows.some(row => row.releveAncien || row.ecart === 'inconnu') ? 'unknown' : 'ok';
}

// Combien de bibliothèques les apps installées chargent quand on se sert d'une de leurs fonctions.
export const onUseCount = rows => rows.filter(row => categoryOf(row) === 'onuse').length;

// Les failles : une par bibliothèque en cause dans les choix de la personne, la plus grave d'abord.
function flawPoints(rows) {
  return rows.filter(row => row.flagged && ['activated', 'onuse'].includes(categoryOf(row)))
    .sort((a, b) => (LEVEL_RANK[a.worst.niveau] ?? 9) - (LEVEL_RANK[b.worst.niveau] ?? 9) || a.paquet.localeCompare(b.paquet))
    .map(row => ({ key: `flaw:${row.key}`, kind: 'flaw', row }));
}

// Les règles non tenues d'une app : celles qui laissent sa page appeler n'importe quoi (un point à part, le plus parlant), puis les autres ensemble.
function appPoints(app) {
  const bad = app.rules.filter(rule => rule.etat === 'non-tenue');
  const open = bad.filter(rule => rule.motifs.some(motif => OPEN_CODES.includes(motif.code)));
  const rest = bad.filter(rule => !open.includes(rule));
  return [...(open.length ? [{ key: `net:${app.id}`, kind: 'network', app, rules: open }] : []),
    ...(rest.length ? [{ key: `rules:${app.id}`, kind: 'rules', app, rules: rest }] : [])];
}

// Les appels signalés depuis l'ouverture, un point par app ; `n` compte chaque fois.
function alertPoints(alerts) {
  const byApp = new Map();
  for (const alert of alerts) byApp.set(alert.app, [...(byApp.get(alert.app) || []), alert]);
  return [...byApp].map(([app, list]) => ({ key: `alert:${app}`, kind: 'alert', app: { id: app, name: list[0].name }, alerts: list,
    n: list.reduce((total, alert) => total + (alert.times || 1), 0) }));
}

// Les points à régler, dans l'ordre où ils se montrent : les failles, les écarts de ce que GFS sert, les règles des apps installées, les appels signalés.
// `security` : ce que rend `securityOf`, ou null sans contrôle ni appel.
export function securityPoints({ rows, security }) {
  const points = flawPoints(rows);
  if (!security) return points;
  if (security.catalogue && security.catalogue.problems) points.push({ key: 'catalogue', kind: 'catalogue', n: security.catalogue.problems,
    catalogue: security.catalogue });
  for (const app of security.apps.filter(each => each.installed && each.checked)) points.push(...appPoints(app));
  return points.concat(alertPoints(security.alerts));
}

// Un point se règle ici (une faille : couper la fonction qui charge la bibliothèque ; un écart de ce que GFS sert : la copie figée), ou se surveille : seule
// l'équipe de l'app peut corriger sa page (planche SE-1, acceptée par le porteur le 23/12). Le rouge et le nombre de « Réglages » ne comptent que les premiers.
export const isYours = point => point.kind === 'flaw' || point.kind === 'catalogue';

// Peut-on dire « rien à régler » ? Il faut le contrôle daté et le relevé ; `unchecked` : les apps installées que le contrôle n'a pas lues.
export function certainty({ security, surveyed }) {
  const known = Boolean(security && security.controle && surveyed);
  const unchecked = security ? security.apps.filter(app => app.installed && !app.checked).length : 0;
  return { known, unchecked };
}
