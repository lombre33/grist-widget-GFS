// Les boutons « jamais d'impasse » du courtier (js/broker/redirections.js, contrats 5.4, points 23 à 27) : la forme des demandes, ce que chaque geste demande à
// GFS et dans quel ordre, et les refus. Le contrôleur est joué par un objet qui note ses appels ; ce que Grist et les vraies fenêtres font se mesure dans un
// vrai Grist (labo/run-redirections.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ERR } from '../js/broker/filter.js';
import { Redirections, readApp, readSection } from '../js/broker/redirections.js';

const code = expected => error => error.code === expected;

function setup({ full = true, apps = ['calendrier', 'publipostage'], locked = {}, files = [], leaves = true } = {}) {
  const log = [];
  const state = { session: { id: 'bi' }, locked: { ...locked } };
  const host = {
    session: () => state.session, fullAccess: () => full, t: (key, vars) => (vars ? `${key} ${JSON.stringify(vars)}` : key), notice: text => log.push(['notice', text]),
    appById: id => (apps.includes(id) || id === 'bi' ? { id } : null), appName: id => `App ${id}`,
    lockOf: file => (state.locked[file.app] ? { text: `verrou ${file.app}`, focus: `app:${file.app}` } : null),
    unlock: async lock => { log.push(['unlock', lock.focus]); delete state.locked[lock.focus.slice(4)]; },
    openTheme: () => { log.push(['theme']); return Promise.resolve(); }, openLanguage: () => { log.push(['langue']); return Promise.resolve(); },
    openModules: () => { log.push(['apps']); return Promise.resolve(); }, openApp: async id => { log.push(['openApp', id]); return true; },
    showExplorer: () => log.push(['showExplorer']), refreshFiles: async () => { log.push(['refresh']); }, files: () => files,
    showFile: file => log.push(['showFile', file.key]), leaveToReload: async () => { log.push(['leave']); return leaves; }, reopen: id => log.push(['reopen', id]),
  };
  return { redirections: new Redirections(host), log, state, session: state.session, host };
}

test('readSection et readApp : la forme des demandes, refusée par GFS_REFUSE avec sa raison', () => {
  assert.equal(readSection({ section: 'langue' }), 'langue');
  assert.equal(readSection({ section: 'theme' }), 'theme');
  for (const bad of [undefined, null, {}, { section: '' }, { section: 'Langue' }, { section: 'apps' }, { section: ['theme'] }, 'theme']) {
    assert.throws(() => readSection(bad), error => error.code === ERR.REFUSE && /langue.*theme/.test(error.message), JSON.stringify(bad));
  }
  assert.equal(readApp({ app: ' calendrier ' }), 'calendrier');
  for (const bad of [undefined, null, {}, { app: '' }, { app: '  ' }, { app: 3 }, { app: 'x'.repeat(65) }]) {
    assert.throws(() => readApp(bad), code(ERR.REFUSE), JSON.stringify(bad));
  }
});

test('les poignées de l\'enveloppe : `reglages`, `ouvrirApps`, `ouvrirApp`, `montrer` et `recharger`, rien d\'autre', () => {
  const { redirections, session } = setup();
  assert.deepEqual(Object.keys(redirections.handlers(session)).sort(), ['montrer', 'ouvrirApp', 'ouvrirApps', 'recharger', 'reglages']);
});

test('reglages : « Langue » et « Thème » s\'ouvrent par-dessus l\'app, la réponse est { ferme: true } ; une autre section est refusée avant toute fenêtre', async () => {
  const { redirections, log, session } = setup();
  assert.deepEqual(await redirections.settings(session, { section: 'langue' }), { ferme: true });
  assert.deepEqual(await redirections.settings(session, { section: 'theme' }), { ferme: true });
  assert.deepEqual(log, [['langue'], ['theme']]);
  await assert.rejects(redirections.settings(session, { section: 'apps' }), code(ERR.REFUSE));
  assert.equal(log.length, 2, 'rien ne s\'est ouvert');
});

test('reglages et ouvrirApps : une seule fenêtre de GFS à la fois pour les apps ; une fois fermée, une autre peut s\'ouvrir ; l\'app remplacée n\'a plus de destinataire', async () => {
  const { redirections, host, session, state } = setup();
  let release;
  host.openTheme = () => new Promise(resolve => { release = resolve; });
  const first = redirections.settings(session, { section: 'theme' });
  await assert.rejects(redirections.settings(session, { section: 'langue' }), code(ERR.REFUSE));
  await assert.rejects(redirections.openApps(session), code(ERR.REFUSE));
  state.session = { id: 'autre' };
  release();
  await assert.rejects(first, code(ERR.INACTIF));
  state.session = session;
  assert.deepEqual(await redirections.openApps(session), { ferme: true }, 'la fenêtre fermée, la suivante passe');
});

test('ouvrirApps : « Apps et extensions » sans ligne choisie, { ferme: true } à sa fermeture', async () => {
  const { redirections, log, session } = setup();
  assert.deepEqual(await redirections.openApps(session), { ferme: true });
  assert.deepEqual(log, [['apps']]);
});

test('ouvrirApp : l\'app du catalogue s\'ouvre sans fichier ; GFS ne connaît pas l\'app -> GFS_INTROUVABLE ; sans l\'accès complet -> GFS_ACCES ; elle-même : rien à faire', async () => {
  const { redirections, log, session } = setup();
  assert.deepEqual(await redirections.openApp(session, { app: 'calendrier' }), { ouvert: true });
  assert.deepEqual(log, [['openApp', 'calendrier']]);
  await assert.rejects(redirections.openApp(session, { app: 'inconnue' }), code(ERR.INTROUVABLE));
  await assert.rejects(redirections.openApp(session, {}), code(ERR.REFUSE));
  assert.deepEqual(await redirections.openApp(session, { app: 'bi' }), { ouvert: true });
  assert.equal(log.length, 1, 'l\'app qui se demande ne s\'ouvre pas une seconde fois');
  const closed = setup({ full: false });
  await assert.rejects(closed.redirections.openApp(closed.session, { app: 'calendrier' }), code(ERR.ACCES));
});

test('ouvrirApp : une app non installée ouvre la fenêtre des apps sur sa ligne, l\'appel attend, puis l\'app s\'ouvre ; sans choix -> GFS_ANNULE avec la raison', async () => {
  const { redirections, log, session } = setup({ locked: { calendrier: true } });
  assert.deepEqual(await redirections.openApp(session, { app: 'calendrier' }), { ouvert: true });
  assert.deepEqual(log, [['unlock', 'app:calendrier'], ['openApp', 'calendrier']], 'débloquée d\'abord, ouverte ensuite');
  const stays = setup({ locked: { calendrier: true } });
  stays.host.unlock = async lock => { stays.log.push(['unlock', lock.focus]); };
  await assert.rejects(stays.redirections.openApp(stays.session, { app: 'calendrier' }), error => error.code === ERR.ANNULE && /verrou calendrier/.test(error.message));
  assert.deepEqual(stays.log, [['unlock', 'app:calendrier']], 'rien ne s\'ouvre');
});

test('ouvrirApp : { ouvert: false } quand la personne a annulé dans l\'app qui partait', async () => {
  const { redirections, host, session } = setup();
  host.openApp = async () => false;
  assert.deepEqual(await redirections.openApp(session, { app: 'calendrier' }), { ouvert: false });
});

const FILE = { app: 'publipostage', id: '12', type: 'document', key: 'publipostage:12', folder: 'Stock' };

test('montrer : l\'explorateur s\'ouvre, la liste se relit, puis le dossier du fichier s\'affiche, la ligne choisie ; { montre: true }', async () => {
  const { redirections, log, session } = setup({ files: [{ app: 'publipostage', id: '1', type: 'document', key: 'autre' }, FILE] });
  assert.deepEqual(await redirections.show(session, { app: 'publipostage', fichier: { id: 12, type: 'document' } }), { montre: true });
  assert.deepEqual(log, [['showExplorer'], ['refresh'], ['showFile', 'publipostage:12']], 'l\'identifiant numérique est pris comme texte ; la liste est relue avant de chercher');
});

test('montrer : un fichier qui n\'est plus dans la liste est dit à la personne et refusé (GFS_INTROUVABLE) ; forme hors règle et accès sont refusés avant d\'ouvrir', async () => {
  const { redirections, log, session } = setup({ files: [FILE] });
  await assert.rejects(redirections.show(session, { app: 'publipostage', fichier: { id: '99', type: 'document' } }), code(ERR.INTROUVABLE));
  assert.deepEqual(log.at(-1)[0], 'notice');
  assert.match(log.at(-1)[1], /link\.gone/);
  assert.ok(!log.some(entry => entry[0] === 'showFile'));
  const before = log.length;
  await assert.rejects(redirections.show(session, { app: 'publipostage' }), error => error.code === ERR.REFUSE && /^montrer/.test(error.message));
  await assert.rejects(redirections.show(session, { app: 'publipostage', fichier: { id: '12', type: 'document' }, raison: 'x' }), code(ERR.REFUSE));
  assert.equal(log.length, before, 'rien ne s\'est ouvert');
  const closed = setup({ full: false, files: [FILE] });
  await assert.rejects(closed.redirections.show(closed.session, { app: 'publipostage', fichier: { id: '12', type: 'document' } }), code(ERR.ACCES));
  assert.deepEqual(closed.log, [], 'sans l\'accès complet, l\'explorateur ne s\'ouvre même pas');
});

test('montrer : l\'app remplacée pendant la relecture n\'a plus de destinataire et rien n\'est montré', async () => {
  const { redirections, host, log, session, state } = setup({ files: [FILE] });
  host.refreshFiles = async () => { state.session = { id: 'autre' }; };
  await assert.rejects(redirections.show(session, { app: 'publipostage', fichier: { id: '12', type: 'document' } }), code(ERR.INACTIF));
  assert.ok(!log.some(entry => entry[0] === 'showFile'));
});

test('recharger : l\'app s\'enregistre d\'abord (`fermer`), puis son cadre est refait ; la personne qui reste garde l\'app en place', async () => {
  const { redirections, log, session } = setup();
  assert.deepEqual(await redirections.reload(session), { recharge: true });
  assert.deepEqual(log, [['leave'], ['reopen', 'bi']], 'fermer d\'abord, rouvrir ensuite');
  const stays = setup({ leaves: false });
  assert.deepEqual(await stays.redirections.reload(stays.session), { recharge: false });
  assert.deepEqual(stays.log, [['leave']], 'rien n\'est rouvert');
});

test('recharger : l\'app remplacée pendant sa fermeture n\'est pas rouverte', async () => {
  const { redirections, host, log, session, state } = setup();
  host.leaveToReload = async () => { state.session = { id: 'autre' }; return true; };
  await assert.rejects(redirections.reload(session), code(ERR.INACTIF));
  assert.deepEqual(log, []);
});
