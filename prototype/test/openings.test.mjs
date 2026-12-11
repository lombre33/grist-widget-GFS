// Les ouvertures (js/broker/openings.js, contrats 5.4) : ouvrir un fichier, créer un fichier vierge (« Nouveau »), importer, lire un fichier que GFS garde, et quitter l'app active pour une autre,
// face à un contrôleur joué par l'essai (`host`, qui note chaque appel). Ce que Grist et l'app envoient vraiment (le cadre, les messages, le sélecteur de fichier) se mesure dans un vrai Grist :
// labo/run-ouvrir.mjs, run-importer.mjs, run-fermer.mjs, run-lire.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Openings } from '../js/broker/openings.js';
import { FILES_APP } from '../js/files/gfs-files.js';
import { OpenedFiles } from '../js/explorer/opened-files.js';
import { ERR } from '../js/broker/filter.js';

const text = (key, vars) => (vars ? `${key} ${JSON.stringify(vars)}` : key);
const refusal = code => Object.assign(new Error('refus'), { code });

// `apps` : { id: { ouverture } } les apps qu'on peut activer. `session` : l'app active (id, closeApp, openFile…), ou rien.
function host({ apps = { form: { ouverture: { fichier: true, nouveau: true } }, publipostage: { ouverture: { fichier: true, nouveau: true, importer: true, lire: true } } }, session = null, contextServed = true, lock = null, kept = null, reader = null } = {}) {
  const calls = [];
  const notes = [];
  const c = {
    t: text, calls, notes, session, opened: new OpenedFiles(), opening: 'gardée', contextServed, explorer: { state: { view: 'folder', path: 'Dossier' }, isOpen: true }, doc: {}, refreshFiles: () => {},
    lockOf: file => { calls.push(['lockOf', file.id]); return lock; },
    unlock: async value => { calls.push(['unlock', value]); },
    appById: id => (apps[id] ? { app: { id }, manifest: apps[id] } : null),
    manifestOf: id => (id === FILES_APP ? { ouverture: {} } : (apps[id] || null)), appName: id => id.toUpperCase(),
    notice: note => notes.push(note), hideExplorer: () => calls.push(['hideExplorer']),
    openable: id => Boolean(apps[id]), isOpen: id => Boolean(c.session) && c.session.id === id,
    activate: (id, opening) => { calls.push(['activate', id, opening]); if (!apps[id]) return false; c.opening = opening; if (!c.isOpen(id)) c.session = { id, openFile: async () => ({ ouvert: true }) }; return true; },
    ask: async question => { calls.push(['ask', question.title]); return false; },
    readerOf: () => reader,
    kept: {
      has: file => Boolean(kept && kept.has === file.id), open: async file => calls.push(['kept.open', file.id]), load: async file => { calls.push(['kept.load', file.id]); return kept.bytes; },
      importFile: async entry => calls.push(['kept.importFile', entry.label]),
    },
    otherDocuments: { receive: async () => calls.push(['receive']) },
  };
  return { c, openings: new Openings(c) };
}
const sessionOf = (id, extra = {}) => ({ id, closeApp: async () => ({ ferme: true }), stayApp: async () => ({ repris: true }), openFile: async () => ({ ouvert: true }), ...extra });
const steps = (c, name) => c.calls.filter(([step]) => step === name);

test('openFile : le grisé s\'explique, un fichier que GFS garde passe par son lecteur, une app absente est dite, sinon l\'app s\'ouvre sur le fichier', async () => {
  const locked = host({ lock: { text: 'raison', focus: 'app:form' } });
  locked.openings.openFile({ id: 'f1', app: 'form' });
  assert.deepEqual(steps(locked.c, 'unlock'), [['unlock', { text: 'raison', focus: 'app:form' }]]);
  assert.equal(steps(locked.c, 'activate').length, 0, 'une ligne grisée n\'ouvre rien');

  const missing = host();
  missing.openings.openFile({ id: 'f1', app: 'inconnue' });
  assert.deepEqual(missing.c.notes, ['ex.notice.noApp']);

  const open = host();
  open.openings.openFile({ id: '7', app: 'form', type: 'formulaire' });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(steps(open.c, 'activate'), [['activate', 'form', { fichier: { id: '7', type: 'formulaire' }, type: 'formulaire', dossier: 'Dossier', raison: 'explorateur' }]]);
  assert.equal(steps(open.c, 'hideExplorer').length, 1, 'l\'explorateur se referme sur l\'app');
  assert.deepEqual(open.c.notes, [], 'l\'app connaît l\'ouverture « fichier » : rien à dire');
});

test('openFile d\'un fichier que GFS garde : aucun lecteur, il se télécharge ; lecteur pas prêt, son grisé ; lecteur prêt, l\'app reçoit les octets (raison « lire »)', async () => {
  const download = host({ kept: { has: 'p1' } });
  download.openings.openFile({ id: 'p1', app: FILES_APP, type: 'pdf' });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(steps(download.c, 'kept.open'), [['kept.open', 'p1']]);

  const waiting = host({ kept: { has: 'p1' }, reader: { app: 'publipostage', name: 'PUBLIPOSTAGE', lock: { text: 'éteinte', focus: 'ext:publipostage/lecture-pdf' } } });
  waiting.openings.openFile({ id: 'p1', app: FILES_APP, type: 'pdf' });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(steps(waiting.c, 'unlock'), [['unlock', { text: 'éteinte', focus: 'ext:publipostage/lecture-pdf' }]]);
  assert.equal(steps(waiting.c, 'kept.load').length, 0, 'les octets ne se chargent pas pour une app qui ne peut pas lire');

  const ready = host({ kept: { has: 'p1', bytes: new Uint8Array([1, 2]) }, reader: { app: 'publipostage', name: 'PUBLIPOSTAGE', lock: null } });
  ready.openings.openFile({ id: 'p1', app: FILES_APP, type: 'pdf' });
  await new Promise(resolve => setImmediate(resolve));
  const [, , opening] = steps(ready.c, 'activate')[0];
  assert.equal(opening.raison, 'lire');
  assert.equal(opening.lecture.id, 'p1');
  assert.equal(opening.dossier, 'Dossier');
});

test('openNew : l\'article grisé dit sa raison (ou son rappel) ; sinon l\'app s\'ouvre sur un fichier vierge du type', async () => {
  const grey = host();
  grey.openings.openNew({ greyed: true, reason: '', hint: 'Pas là', focus: 'app:form' });
  assert.deepEqual(steps(grey.c, 'unlock'), [['unlock', { text: 'Pas là', focus: 'app:form' }]]);
  const fresh = host();
  fresh.openings.openNew({ app: 'form', type: 'formulaire' });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(steps(fresh.c, 'activate'), [['activate', 'form', { fichier: null, type: 'formulaire', dossier: 'Dossier', raison: 'nouveau' }]]);
});

test('openNew : l\'article « Annuaire » passe par le module de GFS (aucune app n\'est activée) ; grisé, il dit sa raison ; un module qui plante se dit', async () => {
  const entry = { kind: 'annuaire', app: 'gfs-annuaires', type: 'annuaire' };
  const { c, openings } = host();
  c.annuaire = { createNew: async () => { c.calls.push(['createNew']); } };
  openings.openNew(entry);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(steps(c, 'createNew'), [['createNew']]);
  assert.deepEqual(steps(c, 'activate'), [], 'l\'annuaire n\'est pas une app : aucune app n\'est ouverte');
  const grey = host();
  grey.c.annuaire = { createNew: async () => { grey.c.calls.push(['createNew']); } };
  grey.openings.openNew({ ...entry, greyed: true, reason: 'Accès complet', focus: null });
  assert.deepEqual(steps(grey.c, 'unlock'), [['unlock', { text: 'Accès complet', focus: null }]]);
  assert.deepEqual(steps(grey.c, 'createNew'), [], 'grisé : rien ne se crée');
  const broken = host();
  broken.c.annuaire = { createNew: async () => { throw new Error('plante'); } };
  const log = console.error;
  console.error = () => {};
  try {
    broken.openings.openNew(entry);
    await new Promise(resolve => setImmediate(resolve));
  } finally { console.error = log; }
  assert.deepEqual(broken.c.notes, ['an.loadFailed'], 'le module qui plante se dit à la personne');
});

test('« Nouveau », un modèle de départ et « Importer » créent dans le dossier ouvert ; hors d\'un dossier (« Récents », « Favoris », la corbeille), à la racine', async () => {
  const apps = { publipostage: { ouverture: { fichier: true, nouveau: true, modele: true, importer: true } } };
  for (const view of ['recent', 'fav', 'trash', 'shared', 'opened']) {
    const away = host({ apps });
    away.c.explorer.state.view = view; // le chemin de la dernière visite reste : « Dossier »
    away.openings.openNew({ app: 'publipostage', type: 'document' });
    away.openings.openTemplate({ app: 'publipostage', type: 'document', id: 'facture' });
    await new Promise(resolve => setImmediate(resolve));
    const folders = steps(away.c, 'activate').map(([, , opening]) => opening.dossier);
    assert.deepEqual(folders, ['', ''], `depuis la vue « ${view} », le fichier neuf naît à la racine, pas dans le dernier dossier visité`);
  }
});

test('le fichier qu\'une app crée après « Nouveau » est rangé dans le dossier où la personne était, une seule fois ; tout autre geste fait oublier l\'attente', async () => {
  const apps = { publipostage: { ouverture: { fichier: true, nouveau: true }, fichiers: [{ table: 'Publipostage_Modeles' }] } };
  const placed = [];
  const { c, openings } = host({ apps });
  c.filing = { rangeNew: async entries => { placed.push(entries); } };
  openings.openNew({ app: 'publipostage', type: 'document' });
  await new Promise(resolve => setImmediate(resolve));
  const session = c.session;
  assert.equal(session.id, 'publipostage', 'l\'app est ouverte');
  openings.created.written(session, [['AddRecord', 'Publipostage_Modeles', null, { Nom: 'Neuf' }]], { retValues: [21] });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(placed, [[{ app: 'publipostage', file: '21', pinned: false, folder: 'Dossier' }]], 'le fichier neuf va dans le dossier ouvert (Moi, sous-dossier ou espace : le rangement sait)');
  openings.created.written(session, [['AddRecord', 'Publipostage_Modeles', null, { Nom: 'Autre' }]], { retValues: [22] });
  assert.equal(placed.length, 1, 'une seule fois : le fichier suivant que l\'app crée de son côté n\'est pas celui de « Nouveau »');
  // ouvrir un fichier précis fait oublier la création en attente
  openings.openNew({ app: 'publipostage', type: 'document' });
  await new Promise(resolve => setImmediate(resolve));
  await openings.openIn('publipostage', { fichier: { id: '3', type: 'document' }, type: 'document', dossier: 'Dossier', raison: 'explorateur' }, 'ex.notice.open');
  openings.created.written(c.session, [['AddRecord', 'Publipostage_Modeles', null, {}]], { retValues: [23] });
  assert.equal(placed.length, 1, 'après l\'ouverture d\'un fichier précis, ce que l\'app crée n\'est plus ce « Nouveau »');
});

// 11/12 : l'app déjà ouverte (cadre gardé vivant) qui demande d'abord un nom ne répond à `ouvrir` qu'une fois son fichier écrit (Calendrier+ : la fenêtre « Nouvel agenda » attend
// « Créer l'agenda »). Le lot de l'app arrive donc au courtier AVANT la réponse : l'attente du dossier se pose avant, sinon l'agenda reste à la racine, hors du dossier où la personne était.
test('une app déjà ouverte qui n\'écrit son fichier qu\'avant de répondre à `ouvrir` : le fichier neuf va dans le dossier ouvert ; annulée, rien n\'est attendu', async () => {
  const apps = { calendrier: { ouverture: { fichier: true, nouveau: true }, fichiers: [{ table: 'Calendrier_Agendas' }] } };
  const placed = [];
  const { c, openings } = host({ apps });
  c.filing = { rangeNew: async entries => { placed.push(entries); } };
  openings.openNew({ app: 'calendrier', type: 'agenda' });
  await new Promise(resolve => setImmediate(resolve));
  const session = c.session;
  assert.equal(session.id, 'calendrier', 'l\'app est ouverte, son contexte lu');
  openings.created.cancel(); // la première création (l'app qui démarre) n'écrit rien dans cet essai
  // la personne revient à l'explorateur, dans un dossier, et refait « Nouveau > Agenda » : l'app, déjà là, reçoit `ouvrir` ; elle écrit l'agenda puis répond
  session.openFile = async () => {
    await new Promise(resolve => setImmediate(resolve)); // l'écriture de l'app arrive au courtier plus tard, comme un message
    openings.created.written(session, [['AddRecord', 'Calendrier_Agendas', null, { Name: 'Réunions', Kind: 'agenda' }]], { retValues: [31] });
    return { ouvert: true };
  };
  assert.equal(await openings.openIn('calendrier', { fichier: null, type: 'agenda', dossier: 'Dossier', raison: 'nouveau' }, 'ex.notice.new'), true);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(placed, [[{ app: 'calendrier', file: '31', pinned: false, folder: 'Dossier' }]], 'l\'agenda est dans le dossier où la personne était');
  // la personne annule la fenêtre : rien n'est écrit, rien n'est attendu ; ce que l'app écrit plus tard n'est pas ce « Nouveau »
  session.openFile = async () => ({ ouvert: false });
  assert.equal(await openings.openIn('calendrier', { fichier: null, type: 'agenda', dossier: 'Dossier', raison: 'nouveau' }, 'ex.notice.new'), false);
  assert.equal(openings.created.waiting, false, 'annulé : plus d\'attente');
  openings.created.written(session, [['AddRecord', 'Calendrier_Agendas', null, { Name: 'Plus tard' }]], { retValues: [32] });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(placed.length, 1, 'l\'agenda créé après l\'annulation n\'est pas rangé dans l\'ancien dossier');
  // l'app qui plante pendant l'attente : rien n'est attendu non plus
  session.openFile = async () => { throw refusal(ERR.INCONNU); };
  assert.equal(await openings.openIn('calendrier', { fichier: null, type: 'agenda', dossier: 'Dossier', raison: 'nouveau' }, 'ex.notice.new'), false);
  assert.equal(openings.created.waiting, false);
});

test('openTemplate : l\'article grisé dit sa raison ; sinon l\'app s\'ouvre sur le modèle choisi, une seule fois, avec l\'identifiant du modèle ; une app qui ne sait pas l\'ouvrir le dit', async () => {
  const grey = host();
  grey.openings.openTemplate({ greyed: true, reason: 'Demande l\'extension Graphique', focus: 'ext:publipostage/graphique' });
  assert.deepEqual(steps(grey.c, 'unlock'), [['unlock', { text: 'Demande l\'extension Graphique', focus: 'ext:publipostage/graphique' }]]);
  assert.equal(steps(grey.c, 'activate').length, 0, 'un modèle grisé n\'ouvre rien');
  const apps = { publipostage: { ouverture: { fichier: true, nouveau: true, modele: true } } };
  const fresh = host({ apps });
  fresh.openings.openTemplate({ app: 'publipostage', type: 'presentation', id: 'proposition-commerciale' });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(steps(fresh.c, 'activate'), [['activate', 'publipostage', { fichier: null, type: 'presentation', dossier: 'Dossier', raison: 'modele', modele: { id: 'proposition-commerciale' } }]]);
  assert.deepEqual(fresh.c.notes, [], 'l\'app sait ouvrir un modèle : rien à dire');
  const old = host(); // l'app du jeu d'essai n'a pas `ouverture.modele`
  old.openings.openTemplate({ app: 'publipostage', type: 'document', id: 'facture' });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(old.c.notes, ['ex.notice.template {"app":"PUBLIPOSTAGE"}'], 'une app qui ne sait pas encore ouvrir un modèle s\'ouvre et le dit');
});

test('openPerson : « Insérer dans… » ouvre l\'app avec la personne (cinq textes) ; une app qui ne sait pas la recevoir le dit ; la personne part une seule fois', async () => {
  const person = { nom: 'Léa Garnier', email: 'lea@exemple.fr', titre: 'Cheffe', telephone: '', annuaire: 'Annuaire principal', row: 4 };
  const knows = host({ apps: { publipostage: { ouverture: { personne: true } } } });
  assert.equal(await knows.openings.openPerson('publipostage', person), true);
  const [, , opening] = knows.c.calls.find(call => call[0] === 'activate');
  assert.equal(opening.raison, 'personne');
  assert.deepEqual(opening.personne, { nom: 'Léa Garnier', email: 'lea@exemple.fr', titre: 'Cheffe', telephone: '', annuaire: 'Annuaire principal' });
  assert.deepEqual(knows.c.notes, [], 'l\'app déclare `ouverture.personne` : rien à dire');
  const silent = host({ apps: { publipostage: { ouverture: { fichier: true, nouveau: true } } } });
  assert.equal(await silent.openings.openPerson('publipostage', person), true);
  assert.deepEqual(silent.c.notes, ['ex.notice.person {"app":"PUBLIPOSTAGE"}'], 'sans `ouverture.personne`, l\'app s\'ouvre sur son modèle habituel et GFS le dit');
  const running = host({ apps: { publipostage: { ouverture: { personne: true } } }, session: sessionOf('publipostage') });
  const received = [];
  running.c.session.openFile = async value => { received.push(value.raison); return { ouvert: true }; };
  assert.equal(await running.openings.openPerson('publipostage', person), true);
  assert.deepEqual(received, ['personne'], 'l\'app déjà ouverte reçoit la personne par l\'appel `ouvrir`');
  assert.equal(running.c.opening, null, 'la personne part une seule fois');
  const absent = host();
  assert.equal(await absent.openings.openPerson('inconnue', person), false, 'une app qu\'on ne peut pas activer : rien ne part');
});

test('openReservation : « Réserver » ouvre l\'app avec la salle et le créneau ; une app qui ne sait pas la recevoir le dit ; la réservation part une seule fois', async () => {
  const reservation = { lieu: { nom: 'Salle Atlas', table: 'Directory_Places', ligne: 4 }, debut: 1793192400, fin: 1793196000 };
  const knows = host({ apps: { publipostage: { ouverture: { reservation: true } } } });
  assert.equal(await knows.openings.openReservation('publipostage', reservation), true);
  const [, , opening] = knows.c.calls.find(call => call[0] === 'activate');
  assert.equal(opening.raison, 'reservation');
  assert.deepEqual(opening.reservation, reservation);
  assert.deepEqual(knows.c.notes, [], 'l\'app déclare `ouverture.reservation` : rien à dire');
  const silent = host({ apps: { publipostage: { ouverture: { fichier: true, nouveau: true, personne: true } } } });
  assert.equal(await silent.openings.openReservation('publipostage', reservation), true);
  assert.deepEqual(silent.c.notes, ['ex.notice.reservation {"app":"PUBLIPOSTAGE"}'], 'sans `ouverture.reservation`, l\'app s\'ouvre sur son modèle habituel et GFS le dit');
  const running = host({ apps: { publipostage: { ouverture: { reservation: true } } }, session: sessionOf('publipostage') });
  const received = [];
  running.c.session.openFile = async value => { received.push([value.raison, value.reservation.lieu.nom]); return { ouvert: true }; };
  assert.equal(await running.openings.openReservation('publipostage', reservation), true);
  assert.deepEqual(received, [['reservation', 'Salle Atlas']], 'l\'app déjà ouverte reçoit la réservation par l\'appel `ouvrir`');
  assert.equal(running.c.opening, null, 'la réservation part une seule fois');
  assert.equal(await host().openings.openReservation('inconnue', reservation), false, 'une app qu\'on ne peut pas activer : rien ne part');
});

test('importFile : l\'arrivée d\'un autre document, les formats que GFS garde et le grisé passent avant le sélecteur de fichier', async () => {
  const { c, openings } = host();
  await openings.importFile({ action: 'receive' });
  await openings.importFile({ app: FILES_APP, label: 'PDF' });
  await openings.importFile({ app: 'form', greyed: true, reason: 'pas encore', hint: 'indice', focus: null });
  assert.deepEqual(c.calls, [['receive'], ['kept.importFile', 'PDF'], ['unlock', { text: 'pas encore', focus: null }]]);
});

test('openIn : une app qui connaît l\'ouverture la reçoit par `ouvrir` ; une app qui ne la connaît pas voit la phrase provisoire ; le fichier part une seule fois', async () => {
  const running = host({ session: sessionOf('publipostage') });
  const answers = [];
  running.c.session.openFile = async opening => { answers.push(opening.raison); return { ouvert: true }; };
  assert.equal(await running.openings.openIn('publipostage', { fichier: { id: '1', type: 'document' }, type: 'document', raison: 'explorateur' }, 'ex.notice.open'), true);
  assert.deepEqual(answers, ['explorateur'], 'l\'app déjà ouverte reçoit l\'appel `ouvrir`, pas un nouveau contexte');

  const cancelled = host({ session: sessionOf('publipostage', { openFile: async () => ({ ouvert: false }) }) });
  assert.equal(await cancelled.openings.openIn('publipostage', { fichier: { id: '1', type: 'document' }, type: 'document', raison: 'explorateur' }, 'ex.notice.open'), false, 'la personne a annulé dans l\'app');

  const unknown = host({ session: sessionOf('publipostage', { openFile: async () => { throw refusal(ERR.INCONNU); } }) });
  assert.equal(await unknown.openings.openIn('publipostage', { fichier: null, type: 'document', raison: 'nouveau' }, 'ex.notice.new'), false);
  assert.deepEqual(unknown.c.notes, ['ex.notice.new {"app":"PUBLIPOSTAGE"}'], 'une app qui ne connaît pas l\'appel : la phrase provisoire');

  const replaced = host({ session: sessionOf('publipostage') });
  replaced.c.session.openFile = async () => { replaced.c.session = null; throw refusal(ERR.INCONNU); };
  assert.equal(await replaced.openings.openIn('publipostage', { fichier: null, type: 'document', raison: 'nouveau' }, 'ex.notice.new'), false);
  assert.deepEqual(replaced.c.notes, [], 'l\'app a été fermée pendant l\'attente : plus rien à dire');

  const failed = host({ session: sessionOf('publipostage', { openFile: async () => { throw Object.assign(new Error('x'.repeat(200)), { code: 'AUTRE' }); } }) });
  await failed.openings.openIn('publipostage', { fichier: null, type: 'document', raison: 'nouveau' }, 'ex.notice.new');
  assert.equal(failed.c.notes.length, 1);
  assert.match(failed.c.notes[0], /^ex\.notice\.openFailed /);
  assert.ok(failed.c.notes[0].length < 220, 'l\'erreur de l\'app est dite, coupée à 120 signes');

  const silent = host({ apps: { form: {} } });
  assert.equal(await silent.openings.openIn('form', { fichier: null, type: 'formulaire', raison: 'nouveau' }, 'ex.notice.new'), true, 'une app qui démarre reçoit l\'ouverture dans son contexte');
  assert.deepEqual(silent.c.notes, ['ex.notice.new {"app":"FORM"}'], 'l\'app ne déclare pas `ouverture.nouveau` : GFS le dit');

  const none = host();
  assert.equal(await none.openings.openIn('inconnue', { fichier: null, type: 'x', raison: 'nouveau' }, 'ex.notice.new'), false, 'une app qu\'on ne peut pas activer');
  assert.equal(steps(none.c, 'hideExplorer').length, 0);

  const withFile = host({ session: sessionOf('publipostage') });
  const importation = { fichier: null, type: 'grille', raison: 'importer', importation: { valeur: 'excel' } };
  await withFile.openings.openIn('publipostage', importation, 'ex.notice.import');
  assert.equal(withFile.c.opening, null, 'le fichier part une seule fois : l\'ouverture gardée est vidée');
});

test('Ouverts : un fichier que l\'app a ouvert entre dans la liste et c\'est lui qu\'elle affiche ; un refus, une app qui ne connaît pas l\'appel ou un fichier vierge n\'y mettent rien', async () => {
  const one = { fichier: { id: '1', type: 'document' }, type: 'document', raison: 'explorateur' };
  const running = host({ session: sessionOf('publipostage') });
  const first = running.c.session;
  await running.openings.openIn('publipostage', one, 'ex.notice.open');
  assert.deepEqual(running.c.opened.keys(), ['publipostage:1']);
  assert.equal(running.c.opened.shown(first), 'publipostage:1', 'l\'app affiche le fichier que GFS vient de lui donner');
  await running.openings.openIn('publipostage', { ...one, fichier: { id: '2', type: 'document' } }, 'ex.notice.open');
  assert.deepEqual(running.c.opened.keys(), ['publipostage:1', 'publipostage:2']);
  assert.equal(running.c.opened.shown(first), 'publipostage:2');

  await running.openings.openIn('publipostage', { fichier: null, type: 'document', raison: 'nouveau' }, 'ex.notice.new');
  assert.equal(running.c.opened.shown(first), null, 'un fichier vierge n\'est pas dans la liste : l\'app n\'affiche plus aucun fichier ouvert');
  assert.deepEqual(running.c.opened.keys(), ['publipostage:1', 'publipostage:2'], 'la liste garde ce qu\'elle avait');

  const cancelled = host({ session: sessionOf('publipostage', { openFile: async () => ({ ouvert: false }) }) });
  await cancelled.openings.openIn('publipostage', one, 'ex.notice.open');
  assert.deepEqual(cancelled.c.opened.keys(), [], 'la personne a annulé dans l\'app : rien n\'a été ouvert');

  const unknown = host({ session: sessionOf('publipostage', { openFile: async () => { throw refusal(ERR.INCONNU); } }) });
  await unknown.openings.openIn('publipostage', one, 'ex.notice.open');
  assert.deepEqual(unknown.c.opened.keys(), [], 'une app qui ne connaît pas l\'appel n\'a pas ouvert le fichier');

  const silent = host({ apps: { form: {} } });
  await silent.openings.openIn('form', { ...one, type: 'formulaire' }, 'ex.notice.open');
  assert.deepEqual(silent.c.opened.keys(), [], 'l\'app ne déclare pas `ouverture.fichier` : elle ne l\'ouvre pas');

  const fresh = host({ apps: { form: { ouverture: { fichier: true } } } });
  await fresh.openings.openIn('form', { fichier: { id: '9', type: 'formulaire' }, type: 'formulaire', raison: 'lien' }, 'ex.notice.open');
  assert.deepEqual(fresh.c.opened.keys(), ['form:9'], 'une app qui démarre reçoit le fichier dans son contexte : il est ouvert');
  assert.equal(fresh.c.opened.shown(fresh.c.session), 'form:9');
});

test('Ouverts : un fichier que GFS garde et fait lire entre dans la liste sous sa clé ; sans lecteur prêt, rien n\'y entre', async () => {
  const bytes = new Uint8Array([1]);
  const reading = host({ kept: { has: 'p1', bytes }, reader: { app: 'publipostage', lock: null } });
  reading.openings.openFile({ id: 'p1', key: `${FILES_APP}:p1`, app: FILES_APP, name: 'Facture.pdf', type: 'pdf' });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(reading.c.opened.keys(), [`${FILES_APP}:p1`]);
  assert.equal(reading.c.opened.shown(reading.c.session), `${FILES_APP}:p1`);

  const locked = host({ kept: { has: 'p1', bytes }, reader: { app: 'publipostage', lock: { text: 'pas prêt' } } });
  locked.openings.openFile({ id: 'p1', key: `${FILES_APP}:p1`, app: FILES_APP, name: 'Facture.pdf', type: 'pdf' });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(locked.c.opened.keys(), []);
});

test('leave : rien à demander sans app active, pour la même app, sans contexte lu ou pour une app qu\'on ne peut pas activer', async () => {
  assert.equal(await host().openings.leave('app', 'form'), true);
  assert.equal(await host({ session: sessionOf('form') }).openings.leave('app', 'form'), true);
  assert.equal(await host({ session: sessionOf('form'), contextServed: false }).openings.leave('app', 'publipostage'), true);
  const absent = host({ session: sessionOf('form') });
  assert.equal(await absent.openings.leave('app', 'inconnue'), true);
  assert.equal(steps(absent.c, 'hideExplorer').length, 0, 'aucun geste quand rien n\'est demandé');
});

test('leave : l\'app active est priée de se fermer, derrière l\'explorateur refermé ; elle part si la personne n\'a rien fait d\'autre', async () => {
  const stays = host({ session: sessionOf('form', { closeApp: async () => ({ ferme: false }) }) });
  assert.equal(await stays.openings.leave('ouvrir', 'publipostage'), false, 'l\'app a dit non : la personne reste');
  assert.equal(steps(stays.c, 'hideExplorer').length, 1, 'l\'explorateur se referme pour que la question de l\'app se voie');

  const goes = host({ session: sessionOf('form') });
  assert.equal(await goes.openings.leave('ouvrir', 'publipostage'), true);

  const moved = host({ session: sessionOf('form') });
  moved.c.session.closeApp = async () => { moved.openings.moved(); return { ferme: true }; };
  assert.equal(await moved.openings.leave('ouvrir', 'publipostage'), false, 'la personne a fait autre chose (`moved`) pendant l\'attente : l\'app reste');

  const gone = host({ session: sessionOf('form') });
  gone.c.session.closeApp = async () => { gone.c.session = null; return { ferme: true }; };
  assert.equal(await gone.openings.leave('ouvrir', 'publipostage'), false, 'l\'app a été fermée entre-temps : plus personne à qui parler');
});

test('leaveToReload (contrats 5.4, point 27) : la MÊME app est priée de se fermer, raison `rechargement` ; rien à demander sans app ni contexte lu', async () => {
  assert.equal(await host().openings.leaveToReload(), true, 'aucune app active');
  assert.equal(await host({ session: sessionOf('form'), contextServed: false }).openings.leaveToReload(), true, 'une app qui n\'a pas lu son contexte n\'a rien à enregistrer');
  const asked = [];
  const goes = host({ session: sessionOf('form', { closeApp: async reason => { asked.push(reason); return { ferme: true }; } }) });
  assert.equal(await goes.openings.leaveToReload(), true, 'la même app part pour revenir, ce que `leave` ne demande jamais');
  assert.deepEqual(asked, ['rechargement']);
  assert.equal(steps(goes.c, 'hideExplorer').length, 1, 'derrière l\'explorateur refermé, pour que sa question se voie');
  const stays = host({ session: sessionOf('form', { closeApp: async () => ({ ferme: false }) }) });
  assert.equal(await stays.openings.leaveToReload(), false, 'l\'app a dit non : la personne reste');
  const moved = host({ session: sessionOf('form') });
  moved.c.session.closeApp = async () => { moved.openings.moved(); return { ferme: true }; };
  assert.equal(await moved.openings.leaveToReload(), false, 'la personne a fait autre chose pendant l\'attente : l\'app reste');
});
