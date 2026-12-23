// La page d'essai de la console SQL (js/console/, lots 1 et 5 ; test/console-firefox.mjs) : le vrai contrôle, la vraie fenêtre et les vraies feuilles de style de index.html, sur un document fictif en
// mémoire (trois tables) et une « réponse de Grist » fixe : vingt-cinq personnes pour toute requête permise (et, pour la lecture d'une modification, leurs valeurs d'avant et d'après). `?lang=fr|en`. `window.__open()` ouvre la console, `window.__console` est le contrôle,
// `window.__statements` garde les requêtes parties, `window.__actions` les actions appliquées, `window.__notices` les messages. Ce que Grist répond vraiment se mesure dans un vrai Grist (labo/run-console-sql.mjs).
import { createI18n } from '/js/i18n/i18n.js';
import { installSprite } from '/js/ui/icons.js';
import { ConsoleControl } from '/js/console/console-control.js';
import { makeDoor, file } from '/test/fake-door.mjs';

const language = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'fr';
const i18n = createI18n(language);
installSprite(document);

const TABLES = { Clients: ['Nom', 'Ville'], Personnes: ['Nom', 'Service', 'Age', 'Order'], Secrets: ['Note'] };
const names = Object.keys(TABLES);
const columns = Object.entries(TABLES).flatMap(([table, list], at) => list.map((name, position) => ({ parent: at + 1, name, position, table })));
const doc = { listTables: async () => names, fetchTable: async name => (name === '_grist_Tables'
  ? { id: names.map((unused, at) => at + 1), tableId: names }
  : { id: columns.map((unused, at) => at + 1), parentId: columns.map(each => each.parent), colId: columns.map(each => each.name), parentPos: columns.map(each => each.position),
    type: columns.map(each => (each.name === 'Age' ? 'Numeric' : 'Text')), isFormula: columns.map(() => false) }) };

const people = Array.from({ length: 25 }, (unused, at) => ({ id: at + 1, manualSort: at + 1, Nom: `Personne ${String(at + 1).padStart(2, '0')}`, Service: ['Accueil', 'Comptabilité', 'Direction'][at % 3],
  Age: 22 + at, Order: 'x' }));

// Le moteur Python de doublure (js/console/python-frame.js) : ce que Pyodide fait vraiment se mesure dans un vrai navigateur (labo/run-console-python.mjs). Il écrit trois
// lignes, lit la table « Personnes » par la page, et propose de passer l'âge de quatre personnes à 99.
window.__scripts = [];
const fakePython = () => ({ element: document.createElement('span'), phase: 'ready', busy: false, ready: Promise.resolve(), onStatus() {},
  async run(opts) {
    window.__scripts.push(opts.code);
    opts.onOutput({ stream: 'stdout', text: 'bonjour' });
    opts.onOutput({ stream: 'stderr', text: 'avertissement' });
    const table = JSON.parse(await opts.read('Personnes'));
    opts.onOutput({ stream: 'stdout', text: `${table.ids.length} lignes lues` });
    return { ok: true, error: '', changes: JSON.stringify([{ kind: 'update', table: 'Personnes', rows: table.ids.slice(0, 4).map(id => ({ id, values: { Age: 99 } })) }]) };
  },
  close() {} });

window.__statements = [];
window.__notices = [];
window.__actions = [];
window.__named = []; // les noms de script demandés (« Enregistrer ») : la fenêtre du nom est une doublure qui renonce, rien ne s'écrit
// L'explorateur de doublure du volet « Fichiers » (test/fake-door.mjs) : quelques fichiers dans trois dossiers, assez pour que le journal défile.
const door = makeDoor({ files: [file('pp:1', 'Contrat', '', 'pp', 'doc'), file('pp:2', 'Facture mars.pdf', 'Factures', 'pp', 'pdf'), file('pp:3', 'Facture avril.pdf', 'Factures', 'pp', 'pdf'),
  file('pp:4', 'Plan', 'Factures/2024'), file('pp:5', 'Notes', 'Notes')], folders: ['Vide'] });
window.__door = door;
// L'explorateur ouvre un dossier (la souris, dans la vraie page) : la porte le dit aux écouteurs, comme à chaque dessin de l'explorateur.
window.__explorerGoes = path => { door.state.cwd = path; door.state.watchers.forEach(listener => listener()); };
const control = new ConsoleControl({ port: { doc }, container: document.getElementById('stage'), t: (key, vars) => i18n.t(key, vars), inertTargets: () => [],
  notice: text => window.__notices.push(text), win: { sessionStorage: undefined },
  sql: async statement => {
    window.__statements.push(statement);
    if (/AS "__n0"/.test(statement)) return people.map(row => ({ __id: row.id, __o0: row.Age, __n0: row.Age + 1 })); // un UPDATE : avant et après
    if (/WHERE id IN/.test(statement)) return people.map(row => ({ __id: row.id, __c0: row.Age + 1 })); // le retour en arrière relit : les lignes sont comme l'UPDATE les a laissées
    return people;
  },
  apply: async actions => { window.__actions.push(actions); return { retValues: [null] }; }, denied: async () => false, door, frame: () => fakePython(),
  name: async opts => { window.__named.push(opts.value); return null; } });
window.__console = control;
window.__open = () => control.open();
window.__ready = Promise.resolve(true);
