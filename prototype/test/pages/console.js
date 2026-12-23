// La page d'essai de la console SQL (js/console/, lot 1 ; test/console-firefox.mjs) : le vrai contrôle, la vraie fenêtre et les vraies feuilles de style de index.html, sur un document fictif en
// mémoire (trois tables) et une « réponse de Grist » fixe : vingt-cinq personnes pour toute requête permise. `?lang=fr|en`. `window.__open()` ouvre la console, `window.__console` est le contrôle,
// `window.__statements` garde les requêtes parties, `window.__notices` les messages. Ce que Grist répond vraiment se mesure dans un vrai Grist (labo/run-console-sql.mjs).
import { createI18n } from '/js/i18n/i18n.js';
import { installSprite } from '/js/ui/icons.js';
import { ConsoleControl } from '/js/console/console-control.js';

const language = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'fr';
const i18n = createI18n(language);
installSprite(document);

const TABLES = { Clients: ['Nom', 'Ville'], Personnes: ['Nom', 'Service', 'Age', 'Order'], Secrets: ['Note'] };
const names = Object.keys(TABLES);
const columns = Object.entries(TABLES).flatMap(([table, list], at) => list.map((name, position) => ({ parent: at + 1, name, position, table })));
const doc = { fetchTable: async name => (name === '_grist_Tables'
  ? { id: names.map((unused, at) => at + 1), tableId: names }
  : { id: columns.map((unused, at) => at + 1), parentId: columns.map(each => each.parent), colId: columns.map(each => each.name), parentPos: columns.map(each => each.position),
    type: columns.map(each => (each.name === 'Age' ? 'Numeric' : 'Text')), isFormula: columns.map(() => false) }) };

const people = Array.from({ length: 25 }, (unused, at) => ({ id: at + 1, manualSort: at + 1, Nom: `Personne ${String(at + 1).padStart(2, '0')}`, Service: ['Accueil', 'Comptabilité', 'Direction'][at % 3],
  Age: 22 + at, Order: 'x' }));

window.__statements = [];
window.__notices = [];
const control = new ConsoleControl({ port: { doc }, container: document.getElementById('stage'), t: (key, vars) => i18n.t(key, vars), inertTargets: () => [],
  notice: text => window.__notices.push(text), win: { sessionStorage: undefined },
  sql: async statement => { window.__statements.push(statement); return people; }, denied: async () => false });
window.__console = control;
window.__open = () => control.open();
window.__ready = Promise.resolve(true);
