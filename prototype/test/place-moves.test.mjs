// Les flèches « précédent / suivant » (js/broker/place-moves.js ; demande du porteur, 04/12) : un faux contrôleur et un faux onglet. Ce que l'historique apprend, ce
// que chaque flèche rouvre, ce qu'elle dit quand l'endroit n'existe plus, ce qu'elle ne note pas, et ce que l'onglet garde. Le clic, le clic droit et l'affichage
// sont dans le labo (« vrai Grist », labo/run-fleches.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PlaceMoves, historyKeyOf } from '../js/broker/place-moves.js';
import { Resume } from '../js/broker/resume.js';
import { MEMORY_PREFIX } from '../js/broker/resume-place.js';

const WHO = 'essai@example.com';
const file = (id, name, folder = '') => ({ key: `publipostage:${id}`, app: 'publipostage', id: String(id), name, folder, type: 'document' });
const FILES = [file(1, 'Contrat'), file(2, 'Quittance', 'Formation'), file(3, 'Facture', 'Formation/Archives')];
const place = (path, view = 'folder') => ({ v: 1, who: WHO, lieu: 'explorateur', view, path });
const open = f => ({ v: 1, who: WHO, lieu: 'fichier', key: f.key, name: f.name, app: f.app, id: f.id, type: f.type });
const store = (data = {}) => ({ data, read: () => (data.text === undefined ? null : data.text), write(value) { if (value === null) delete data.text; else data.text = value; return true; } });

function bench({ files = FILES, folders = [], openResult = true, lock = () => null, identity = WHO } = {}) {
  const log = { goTo: [], opened: [], shown: 0, refresh: 0, notices: [], sync: 0 };
  const c = {
    identity, locale: 'fr',
    explorer: { files, folders, goTo: target => log.goTo.push(target) },
    lockOf: item => lock(item),
    refreshFiles: async () => { log.refresh++; },
    openings: { openFile: async item => { log.opened.push(item.key); return typeof openResult === 'function' ? openResult(item) : openResult; } },
    showExplorer: () => { log.shown++; },
    notice: text => log.notices.push(text),
    t: (key, vars) => (vars ? `${key} ${JSON.stringify(vars)}` : key),
  };
  const moves = new PlaceMoves(c, () => { log.sync++; });
  return { moves, c, log };
}
const visit = (moves, ...places) => places.forEach(each => moves.note(each));
const where = moves => moves.list().find(item => item.current).index;

test('la liste va du plus récent au plus ancien, l\'endroit où la personne est est marqué', () => {
  const { moves } = bench();
  visit(moves, place(''), place('Formation'), open(FILES[0]));
  const list = moves.list();
  assert.deepEqual(list.map(item => item.index), [2, 1, 0]);
  assert.deepEqual(list.map(item => item.current), [true, false, false]);
  assert.equal(moves.canBack, true);
  assert.equal(moves.canForward, false);
});

test('« précédent » vers un dossier : l\'explorateur y est montré, rien de nouveau n\'est noté, « suivant » revient au fichier', async () => {
  const { moves, log } = bench();
  visit(moves, place(''), place('Formation'), open(FILES[0]));
  assert.equal(await moves.back(), true);
  assert.deepEqual(log.goTo, [{ view: 'folder', path: 'Formation' }]);
  assert.equal(log.shown, 1);
  moves.note(place('Formation')); // ce que la reprise dit après le goTo
  assert.equal(moves.list().length, 3, 'rien ne s\'ajoute');
  assert.equal(moves.canForward, true);
  assert.equal(await moves.forward(), true);
  assert.deepEqual(log.opened, ['publipostage:1']);
  assert.equal(where(moves), 2);
});

test('un fichier se vérifie dans la liste du moment avant d\'être rouvert', async () => {
  const { moves, log } = bench();
  visit(moves, open(FILES[1]), place(''));
  await moves.back();
  assert.equal(log.refresh, 1);
  assert.deepEqual(log.opened, ['publipostage:2']);
  assert.equal(where(moves), 0);
});

test('un fichier qui n\'existe plus : la phrase de la reprise, l\'endroit sort de la liste, la personne reste où elle est', async () => {
  const { moves, c, log } = bench();
  visit(moves, open(file(9, 'Disparu')), place(''), open(FILES[0]));
  assert.equal(await moves.goTo(0), false);
  assert.deepEqual(log.notices, ['resume.gone {"name":"Disparu"}']);
  assert.deepEqual(log.opened, []);
  assert.equal(moves.list().length, 2);
  assert.equal(where(moves), 1, 'le curseur est resté sur le fichier où la personne était');
  assert.equal(c.explorer.files.length, 3);
});

test('un fichier que l\'accès, l\'app ou l\'extension ne laisse plus ouvrir : la phrase le dit, l\'endroit reste dans la liste', async () => {
  const { moves, log } = bench({ lock: item => (item.key === 'publipostage:2' ? { text: 'verrou' } : null) });
  visit(moves, open(FILES[1]), place(''));
  assert.equal(await moves.back(), false);
  assert.deepEqual(log.notices, ['resume.locked {"name":"Quittance"}']);
  assert.equal(moves.list().length, 2);
});

test('l\'app refuse ou la personne annule dans l\'app : le curseur ne bouge pas', async () => {
  const { moves, log } = bench({ openResult: false });
  visit(moves, open(FILES[0]), place(''));
  assert.equal(await moves.back(), false);
  assert.deepEqual(log.notices, []);
  assert.equal(where(moves), 1);
  assert.equal(moves.busy, false);
});

test('un dossier disparu ramène au dossier du dessus, et la liste le dit désormais ainsi', async () => {
  const { moves, log } = bench();
  visit(moves, place('Formation/Disparu'), place(''));
  assert.equal(await moves.back(), true);
  assert.deepEqual(log.goTo, [{ view: 'folder', path: 'Formation' }]);
  assert.equal(moves.list().find(item => item.index === 0).record.path, 'Formation');
});

test('une liste de fichiers encore vide n\'envoie pas un dossier à la racine : elle est lue d\'abord', async () => {
  const { moves, c, log } = bench({ files: [] });
  c.refreshFiles = async () => { log.refresh++; c.explorer.files = FILES; };
  visit(moves, place('Formation'), place(''));
  await moves.back();
  assert.equal(log.refresh, 1);
  assert.deepEqual(log.goTo, [{ view: 'folder', path: 'Formation' }]);
});

test('Récents, Favoris et les autres vues : retrouvés tels quels', async () => {
  const { moves, log } = bench();
  visit(moves, place('', 'recent'), place('', 'trash'), place(''));
  await moves.goTo(0);
  await moves.goTo(1);
  assert.deepEqual(log.goTo, [{ view: 'recent', path: '' }, { view: 'trash', path: '' }]);
});

test('une flèche à la fois : pendant qu\'une est en route, une seconde ne fait rien ; les écouteurs savent qu\'elle est en route', async () => {
  const gate = { release: null };
  const { moves, log } = bench({ openResult: () => new Promise(resolve => { gate.release = () => resolve(true); }) });
  visit(moves, open(FILES[0]), place(''), place('Formation'));
  const states = [];
  moves.onChange(() => states.push(moves.busy));
  const first = moves.goTo(0);
  assert.equal(moves.busy, true);
  assert.equal(await moves.goTo(1), false, 'la seconde ne part pas');
  await new Promise(resolve => setImmediate(resolve));
  gate.release();
  assert.equal(await first, true);
  assert.deepEqual(log.opened, ['publipostage:1']);
  assert.equal(moves.busy, false);
  assert.deepEqual(states, [true, false]);
});

test('une ouverture en route ne note rien (états de passage), et sa fin fait relire où la personne est, une seule fois', () => {
  const { moves, log } = bench();
  visit(moves, place(''));
  const first = moves.hold();
  const second = moves.hold();
  moves.note(open(FILES[0]));
  assert.equal(moves.list().length, 1, 'rien n\'est noté pendant');
  first();
  assert.equal(log.sync, 0, 'une ouverture est encore en route');
  second();
  second();
  assert.equal(log.sync, 1);
  moves.note(open(FILES[0]));
  assert.equal(moves.list().length, 2);
});

test('l\'onglet garde la liste (sauf quand « Rouvrir au rechargement » est coupé), et la rend au démarrage', () => {
  const tab = store();
  const first = bench().moves;
  first.keep(tab);
  assert.equal(tab.data.text, undefined, 'sans endroit, rien n\'est écrit');
  visit(first, place(''), place('Formation'), open(FILES[0]));
  assert.equal(JSON.parse(tab.data.text).entries.length, 3);
  const second = bench().moves;
  second.keep(tab);
  assert.ok(tab.data.text, 'garder une liste vide n\'efface pas ce que l\'onglet gardait');
  let changed = 0;
  second.onChange(() => changed++);
  second.restore();
  assert.equal(second.list().length, 3);
  assert.equal(changed, 1);
  second.keep(null);
  assert.equal(tab.data.text, undefined, 'coupé, ce qui était gardé est effacé');
  second.note(place('Autre'));
  assert.equal(tab.data.text, undefined, 'et rien ne s\'écrit plus');
  assert.equal(second.list().length, 4, 'la liste vit dans la page');
});

test('une autre personne dans le même onglet ne reçoit pas la liste', () => {
  const tab = store();
  const first = bench().moves;
  first.keep(tab);
  visit(first, place(''), place('A'));
  const other = bench({ identity: 'autre@example.com' }).moves;
  other.keep(tab);
  other.restore();
  assert.equal(other.list().length, 0);
});

test('la reprise tient l\'historique : elle le nourrit à chaque changement, le garde sous sa clé, le reprend au démarrage et l\'efface quand elle est coupée', async () => {
  const key = `${MEMORY_PREFIX}doc1.Clients`;
  const session = {};
  const local = {};
  const make = data => ({ getItem: name => (name in data ? data[name] : null), setItem(name, value) { data[name] = String(value); }, removeItem(name) { delete data[name]; } });
  const win = { localStorage: make(local), sessionStorage: make(session), addEventListener() {}, removeEventListener() {} };
  const state = { view: 'folder', path: '', open: new Set() };
  const listeners = [];
  const c = {
    identity: WHO, fullAccess: true, locale: 'fr', session: null,
    docId: async () => 'doc1', state: { whenTable: async () => ({ tableId: 'Clients' }) },
    opened: { onChange: listener => listeners.push(listener), shown: () => null, keys: () => [] },
    explorer: { files: FILES, folders: [], state, isOpen: true, goTo() {} },
    lockOf: () => null, refreshFiles: async () => {}, openings: { openFile: async () => true }, showExplorer() {}, notice() {}, t: k => k,
  };
  const resume = new Resume(c, win);
  await resume.arrive(Promise.resolve(WHO));
  resume.begin();
  state.path = 'Formation';
  resume.sync();
  assert.equal(resume.places.list().length, 2);
  assert.equal(JSON.parse(session[historyKeyOf(key)]).entries.length, 2);
  assert.ok(session[key], 'le souvenir de la reprise garde sa clé');
  const again = new Resume(c, win);
  await again.arrive(Promise.resolve(WHO));
  again.begin();
  assert.equal(again.places.list().length, 2, 'rechargé : les endroits sont repris, l\'endroit d\'arrivée n\'en ajoute pas');
  again.toggle(); // « Rouvrir au rechargement » coupé : le souvenir et l'historique gardés sont effacés, la liste vit dans la page
  assert.equal(session[historyKeyOf(key)], undefined);
  assert.equal(session[key], undefined);
  assert.equal(again.places.list().length, 2);
});
