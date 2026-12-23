// Les liens entre apps (js/broker/links.js, contrats 5.4 points 2 et 7) : la lecture des deux demandes, les fichiers qu'un choix laisse passer, et le déroulement de `choisir` et `ouvrir` face à un
// contrôleur joué par l'essai. Ce que Grist envoie (les tables, les fenêtres, le cadre) se mesure dans un vrai Grist : labo/run-liens.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AppLinks, chooser, readChoice, readOpen, readPersonChoice, personAnswer, mayAskPerson, mayReference, mayPlaces, directoriesAnswer, placesAnswer, createAnswer } from '../js/broker/links.js';
import { ERR } from '../js/broker/filter.js';
import { automation, form, publipostage, calendrier, policyOf } from './helpers.mjs';

const refused = (run, code) => assert.throws(run, error => error.code === code, `attendu : ${code}`);
const refusedLater = (promise, code) => assert.rejects(promise, error => error.code === code, `attendu : ${code}`);

test('readChoice : les types, les apps et le titre d\'une demande de choix', () => {
  assert.deepEqual(readChoice({ types: ['document', 'grille', 'document'] }), { types: ['document', 'grille'], apps: null, titre: '' });
  assert.deepEqual(readChoice({ types: ['projet'], apps: ['tuesday'], titre: '  Lier\n un   projet ' }), { types: ['projet'], apps: ['tuesday'], titre: 'Lier un projet' });
  assert.equal(readChoice({ types: ['a'], titre: 'x'.repeat(300) }).titre.length, 120, 'un titre trop long est coupé');
  for (const bad of [{}, { types: [] }, { types: 'document' }, { types: [1] }, { types: [''] }, { types: ['x'.repeat(65)] }, { types: Array.from({ length: 17 }, (_, i) => `t${i}`) },
    { types: ['a'], apps: [] }, { types: ['a'], apps: 'form' }, { types: ['a'], titre: 5 }]) {
    refused(() => readChoice(bad), ERR.REFUSE);
  }
});

test('chooser : un fichier se choisit si son type est demandé ET offert par son app (actions.choisir), dans les apps demandées', () => {
  const manifests = [publipostage(), form(), automation()];
  const file = (app, type) => ({ app, type });
  const all = chooser(manifests, { types: ['document', 'grille', 'presentation', 'email', 'formulaire'], apps: null });
  assert.equal(all(file('publipostage', 'document')), true);
  assert.equal(all(file('publipostage', 'grille')), true);
  assert.equal(all(file('publipostage', 'presentation')), true, 'décision du 03/11 : les présentations de Publipostage+ se lient aussi');
  assert.equal(all(file('publipostage', 'email')), false, 'demandé, mais pas offert par l\'app (choisir ne le déclare pas)');
  assert.equal(all(file('form', 'formulaire')), false, 'Form+ n\'offre rien à choisir');
  assert.equal(all(file('inconnue', 'document')), false, 'une app que GFS ne connaît pas n\'offre rien');
  const documents = chooser(manifests, { types: ['document'], apps: null });
  assert.equal(documents(file('publipostage', 'grille')), false, 'offert, mais pas demandé');
  const only = chooser(manifests, { types: ['document'], apps: ['automation'] });
  assert.equal(only(file('publipostage', 'document')), false, 'une app qui n\'est pas dans `apps`');
});

test('readOpen : la clé { app, fichier: { id, type } } d\'un lien ; l\'id se lit comme texte', () => {
  assert.deepEqual(readOpen({ app: 'tuesday', fichier: { id: '7', type: 'projet' } }), { app: 'tuesday', id: '7', type: 'projet' });
  assert.deepEqual(readOpen({ app: 'tuesday', fichier: { id: 12, type: 'projet' }, raison: 'lien' }), { app: 'tuesday', id: '12', type: 'projet' });
  for (const bad of [{}, { app: 'a' }, { app: 'a', fichier: null }, { app: 'a', fichier: { id: '1' } }, { app: 'a', fichier: { type: 't' } }, { app: '', fichier: { id: '1', type: 't' } },
    { app: 'a', fichier: { id: ' ', type: 't' } }, { app: 'a', fichier: { id: 1.5, type: 't' } }, { app: 'a', fichier: { id: {}, type: 't' } }, { app: 'a'.repeat(65), fichier: { id: '1', type: 't' } },
    { app: 'a', fichier: { id: 'x'.repeat(201), type: 't' } }, { app: 'a', fichier: { id: '1', type: 't' }, raison: 'nouveau' }, { app: 'a', fichier: { id: '1', type: 't' }, raison: 'importer' }]) {
    refused(() => readOpen(bad), ERR.REFUSE);
  }
});

// Le contrôleur joué par l'essai : l'explorateur, la fenêtre qui débloque, les fichiers de l'app visée, l'ouverture. `log` note ce que GFS a fait, dans l'ordre.
function setup({ full = true, locks = new Map(), files = [], problems = [], opened = true, explorerOpen = false } = {}) {
  const log = [];
  const state = { session: 'S1', explorerOpen };
  const manifests = [publipostage(), form()];
  const lockFor = new Map(locks);
  let choice = null;
  const explorer = {
    get isOpen() { return state.explorerOpen; },
    enterChoice: c => { choice = c; log.push(['enterChoice', c.title]); },
    exitChoice: () => { choice = null; log.push(['exitChoice']); },
  };
  const host = {
    explorer: () => explorer, session: () => state.session, manifests: () => manifests, appById: id => manifests.map(manifest => ({ manifest })).find(item => item.manifest.id === id) || null,
    appName: id => `App ${id}`, fullAccess: () => full, t: (key, vars) => (vars ? `${key} ${JSON.stringify(vars)}` : key), notice: text => log.push(['notice', text]),
    lockOf: file => lockFor.get(file.id) || null,
    unlock: async lock => { log.push(['unlock', lock.text]); if (lock.unlockedBy) { lockFor.delete(lock.unlockedBy); } },
    showExplorer: () => { state.explorerOpen = true; log.push(['showExplorer']); },
    hideExplorer: () => { state.explorerOpen = false; log.push(['hideExplorer']); },
    loadFiles: async apps => { log.push(['loadFiles', apps.map(app => app.manifest.id)]); return { files, problems }; },
    openIn: async (appId, opening) => { log.push(['openIn', appId, opening]); return opened; },
  };
  return { links: new AppLinks(host), log, state, explorer, lockFor, choice: () => choice, host };
}

const doc = (id, extra = {}) => ({ app: 'publipostage', id, type: 'document', name: `Modèle ${id}`, folder: 'Contrats', ...extra });

test('choisir : l\'explorateur s\'ouvre en mode choix, le fichier désigné est rendu avec le nom que la personne a vu, puis l\'explorateur se referme', async () => {
  const { links, log, state, choice } = setup();
  const pending = links.choose('S1', { types: ['document'], titre: 'Lier un modèle' });
  assert.deepEqual(log, [['enterChoice', 'Lier un modèle'], ['showExplorer']]);
  assert.equal(choice().accept(doc('3')), true);
  assert.equal(choice().accept({ ...doc('3'), type: 'email' }), false);
  choice().onPick(doc('3'));
  assert.deepEqual(await pending, { app: 'publipostage', id: '3', nom: 'Modèle 3', type: 'document' });
  assert.deepEqual(log.slice(2), [['exitChoice'], ['hideExplorer']]);
  assert.equal(state.explorerOpen, false);
  const second = links.choose('S1', { types: ['document'] });
  choice().onPick(doc('4', { name: '' }));
  assert.equal((await second).nom, 'ex.untitled', 'un fichier sans nom porte le texte « sans nom » que la liste montrait');
});

test('choisir : Annuler rend null ; l\'explorateur déjà ouvert avant la demande reste ouvert ; un seul choix à la fois', async () => {
  const { links, log, choice } = setup();
  const pending = links.choose('S1', { types: ['document'] });
  assert.throws(() => links.choose('S1', { types: ['document'] }), error => error.code === ERR.REFUSE && /déjà en cours/.test(error.message));
  choice().onCancel();
  assert.equal(await pending, null);
  assert.deepEqual(log.slice(-2), [['exitChoice'], ['hideExplorer']]);
  log.length = 0;
  const open = setup({ explorerOpen: true });
  const kept = open.links.choose('S1', { types: ['document'] });
  open.links.cancel();
  assert.equal(await kept, null);
  assert.deepEqual(open.log, [['enterChoice', ''], ['showExplorer'], ['exitChoice']], 'l\'explorateur qui était ouvert le reste');
});

test('choisir : cancel(false) et drop() finissent le choix sans toucher à l\'affichage ; sans choix en cours, ils ne font rien', async () => {
  for (const end of [links => links.cancel(false), links => links.drop()]) {
    const { links, log } = setup();
    const pending = links.choose('S1', { types: ['document'] });
    end(links);
    assert.equal(await pending, null);
    assert.deepEqual(log, [['enterChoice', ''], ['showExplorer'], ['exitChoice']]);
    end(links);
    assert.equal(log.length, 3);
  }
});

test('choisir : un fichier grisé ne se choisit pas, la fenêtre qui le débloque s\'ouvre et le choix continue', async () => {
  const lock = { text: 'Demande l\'app', focus: 'row-app' };
  const { links, log, choice } = setup({ locks: new Map([['9', lock]]) });
  const pending = links.choose('S1', { types: ['document'] });
  choice().onPick(doc('9'));
  assert.deepEqual(log.slice(2), [['unlock', 'Demande l\'app']]);
  assert.equal(choice() !== null, true, 'toujours en mode choix');
  choice().onPick(doc('3'));
  assert.equal((await pending).id, '3');
});

test('choisir : une demande hors règle est refusée avant que rien ne s\'ouvre ; sans l\'accès complet, GFS_ACCES', () => {
  const { links, log } = setup();
  refused(() => links.choose('S1', { types: [] }), ERR.REFUSE);
  assert.deepEqual(log, []);
  const poor = setup({ full: false });
  refused(() => poor.links.choose('S1', { types: ['document'] }), ERR.ACCES);
  assert.deepEqual(poor.log, []);
});

test('ouvrir : le fichier est relu chez l\'app visée, puis ouvert avec la raison « lien » et son dossier ; la réponse dit si l\'app a ouvert', async () => {
  const { links, log } = setup({ files: [doc('3'), doc('4', { folder: '' })] });
  assert.deepEqual(await links.open('S1', { app: 'publipostage', fichier: { id: 3, type: 'document' } }), { ouvert: true });
  assert.deepEqual(log, [['loadFiles', ['publipostage']], ['openIn', 'publipostage', { fichier: { id: '3', type: 'document' }, type: 'document', dossier: 'Contrats', raison: 'lien' }]]);
  const declined = setup({ files: [doc('3')], opened: false });
  assert.deepEqual(await declined.links.open('S1', { app: 'publipostage', fichier: { id: '3', type: 'document' }, raison: 'lien' }), { ouvert: false });
});

test('ouvrir : une app inconnue, un type que l\'app n\'ouvre pas, une forme hors règle, ou pas d\'accès complet, sont refusés sans rien lire', async () => {
  const { links, log } = setup({ files: [doc('3')] });
  await refusedLater(links.open('S1', { app: 'nulle-part', fichier: { id: '1', type: 'document' } }), ERR.INTROUVABLE);
  await refusedLater(links.open('S1', { app: 'publipostage', fichier: { id: '3', type: 'secret' } }), ERR.REFUSE);
  await refusedLater(links.open('S1', { app: 'publipostage' }), ERR.REFUSE);
  await refusedLater(setup({ full: false }).links.open('S1', { app: 'publipostage', fichier: { id: '3', type: 'document' } }), ERR.ACCES);
  assert.deepEqual(log, []);
});

test('ouvrir : un fichier qui n\'est plus dans la table de l\'app visée n\'ouvre rien, GFS le dit (GFS_INTROUVABLE) ; une table illisible est dite avec sa raison', async () => {
  const { links, log } = setup({ files: [doc('3')] });
  await refusedLater(links.open('S1', { app: 'publipostage', fichier: { id: '99', type: 'document' } }), ERR.INTROUVABLE);
  await refusedLater(links.open('S1', { app: 'publipostage', fichier: { id: '3', type: 'grille' } }), ERR.INTROUVABLE);
  assert.equal(log.filter(entry => entry[0] === 'openIn').length, 0);
  assert.deepEqual(log.filter(entry => entry[0] === 'notice').map(entry => entry[1]), ['link.gone {"app":"App publipostage"}', 'link.gone {"app":"App publipostage"}']);
  const broken = setup({ files: [], problems: [{ app: 'publipostage', reason: 'Table inconnue' }] });
  await refusedLater(broken.links.open('S1', { app: 'publipostage', fichier: { id: '3', type: 'document' } }), ERR.INTROUVABLE);
  assert.match(broken.log.find(entry => entry[0] === 'notice')[1], /^ex\.readFailed .*Table inconnue/);
});

test('ouvrir : un fichier grisé ouvre la fenêtre qui le débloque et l\'appel attend ; débloqué, il s\'ouvre, sinon GFS_ANNULE', async () => {
  const lock = { text: 'Demande l\'app Publipostage+', focus: 'row', unlockedBy: '3' };
  const unlocked = setup({ files: [doc('3')], locks: new Map([['3', lock]]) });
  assert.deepEqual(await unlocked.links.open('S1', { app: 'publipostage', fichier: { id: '3', type: 'document' } }), { ouvert: true });
  assert.deepEqual(unlocked.log.map(entry => entry[0]), ['loadFiles', 'unlock', 'openIn']);
  const stuck = setup({ files: [doc('3')], locks: new Map([['3', { text: 'Demande l\'extension', focus: 'row' }]]) });
  await refusedLater(stuck.links.open('S1', { app: 'publipostage', fichier: { id: '3', type: 'document' } }), ERR.ANNULE);
  assert.deepEqual(stuck.log.map(entry => entry[0]), ['loadFiles', 'unlock']);
});

test('ouvrir : l\'app qui a demandé a été remplacée pendant l\'attente, rien ne s\'ouvre', async () => {
  const { links, log, state } = setup({ files: [doc('3')] });
  const pending = links.open('S1', { app: 'publipostage', fichier: { id: '3', type: 'document' } });
  state.session = 'S2';
  await refusedLater(pending, ERR.INACTIF);
  assert.equal(log.filter(entry => entry[0] === 'openIn').length, 0);
});

test('les poignées de l\'enveloppe : `choisir`, `ouvrir`, `ouvrirLien`, `choisirPersonne`, `annuaires`, `lieux`, `creerAnnuaire` et `creerLieux`, rien d\'autre', () => {
  const { links } = setup();
  assert.deepEqual(Object.keys(links.handlers('S1')).sort(), ['annuaires', 'choisir', 'choisirPersonne', 'creerAnnuaire', 'creerLieux', 'lieux', 'ouvrir', 'ouvrirLien']);
});

// ---------- choisirPersonne (contrats 5.4, point 16) ----------

test('readPersonChoice : le texte que l\'app dit dans la fenêtre, sur une ligne, 120 signes au plus', () => {
  assert.deepEqual(readPersonChoice({}), { titre: '' });
  assert.deepEqual(readPersonChoice({ titre: '  Choisir\n un   destinataire ' }), { titre: 'Choisir un destinataire' });
  assert.equal(readPersonChoice({ titre: 'x'.repeat(300) }).titre.length, 120);
  for (const bad of [{ titre: 5 }, { titre: {} }, { titre: ['a'] }]) refused(() => readPersonChoice(bad), ERR.REFUSE);
});

test('personAnswer : cinq textes, jamais autre chose de la fiche ; null quand la personne annule', () => {
  assert.equal(personAnswer(null), null);
  assert.equal(personAnswer(undefined), null);
  assert.equal(personAnswer('Léa'), null);
  assert.deepEqual(personAnswer({ nom: 'Léa Garnier', email: 'lea@exemple.fr', titre: 'Cheffe', telephone: '01', annuaire: 'Annuaire principal', row: 3, fields: { Pole: ['A'] } }),
    { nom: 'Léa Garnier', email: 'lea@exemple.fr', titre: 'Cheffe', telephone: '01', annuaire: 'Annuaire principal' }, 'ni numéro de ligne, ni champs');
  assert.deepEqual(personAnswer({ nom: 'Noé', email: 5, titre: null }), { nom: 'Noé', email: '', titre: '', telephone: '', annuaire: '' }, 'ce qui n\'est pas un texte devient vide');
});

test('mayAskPerson : seule une app qui déclare actions.personnes.choisir peut demander une personne', () => {
  assert.equal(mayAskPerson({ actions: { personnes: { choisir: true } } }), true);
  for (const manifest of [null, {}, { actions: {} }, { actions: { personnes: {} } }, { actions: { personnes: { choisir: false } } }, { actions: { personnes: { choisir: 'oui' } } },
    { actions: { personnes: { inserer: { fr: 'x', en: 'x' } } } }]) assert.equal(mayAskPerson(manifest), false);
});

// Le contrôleur joué par l'essai pour `choisirPersonne` : `answer` rend la personne (ou null), ou la retient jusqu'à `finish`.
function personSetup({ full = true, manifest = { actions: { personnes: { choisir: true } } }, hold = false } = {}) {
  const log = [];
  const asker = { id: 'S1' };
  const state = { session: asker };
  let finish = null;
  const host = {
    session: () => state.session, fullAccess: () => full, t: key => key, appName: id => `App ${id}`, manifestOf: id => (id === 'S1' ? manifest : null),
    pickPerson: opts => { log.push(['pickPerson', opts]); return hold ? new Promise(resolve => { finish = resolve; }) : Promise.resolve({ nom: 'Léa', email: 'l@e.fr', titre: 'T', telephone: '', annuaire: 'A', row: 9 }); },
    cancelPick: () => { log.push(['cancelPick']); if (finish) finish(null); },
  };
  return { links: new AppLinks(host), log, state, asker, finish: value => finish(value) };
}

test('choisirPersonne : la fenêtre s\'ouvre avec le texte de l\'app et son nom ; la personne choisie est rendue en cinq textes', async () => {
  const { links, log, asker } = personSetup();
  const answer = await links.handlers(asker).choisirPersonne({ titre: ' Choisir  un destinataire ' });
  assert.deepEqual(log, [['pickPerson', { title: 'Choisir un destinataire', app: 'App S1' }]]);
  assert.deepEqual(answer, { nom: 'Léa', email: 'l@e.fr', titre: 'T', telephone: '', annuaire: 'A' });
});

test('choisirPersonne : refusée sans la déclaration du manifeste ; sans l\'accès complet : refus d\'accès ; une seule demande à la fois', async () => {
  const noDeclaration = personSetup({ manifest: { actions: {} } });
  await refusedLater(noDeclaration.links.choosePerson(noDeclaration.asker, {}), ERR.REFUSE);
  assert.deepEqual(noDeclaration.log, [], 'la fenêtre ne s\'ouvre pas');
  const noAccess = personSetup({ full: false });
  await refusedLater(noAccess.links.choosePerson(noAccess.asker, {}), ERR.ACCES);
  assert.deepEqual(noAccess.log, []);
  const { links, finish, asker } = personSetup({ hold: true });
  const first = links.choosePerson(asker, {});
  await refusedLater(links.choosePerson(asker, {}), ERR.REFUSE);
  finish({ nom: 'Noé' });
  assert.equal((await first).nom, 'Noé');
  const again = links.choosePerson(asker, {});
  finish({ nom: 'Mia' });
  assert.equal((await again).nom, 'Mia', 'une fois le choix fini, un autre peut s\'ouvrir');
});

test('choisirPersonne : annuler rend null ; l\'app remplacée pendant le choix ferme la fenêtre et n\'a plus de destinataire', async () => {
  const cancelled = personSetup({ hold: true });
  const pending = cancelled.links.choosePerson(cancelled.asker, {});
  cancelled.finish(null);
  assert.equal(await pending, null);
  const { links, log, state, asker } = personSetup({ hold: true });
  const later = links.choosePerson(asker, {});
  state.session = { id: 'S2' };
  links.drop();
  assert.deepEqual(log.at(-1), ['cancelPick'], 'la fenêtre de choix se ferme');
  await refusedLater(later, ERR.INACTIF);
  const idle = personSetup();
  idle.links.drop();
  assert.deepEqual(idle.log, [], 'sans choix de personne en cours, drop() ne ferme rien');
});

// ---------- les annuaires et la ligne de la personne (contrats 5.4, point 17) ----------

test('mayReference : seule une app qui déclare actions.personnes.reference pose une Référence vers l\'annuaire', () => {
  assert.equal(mayReference({ actions: { personnes: { reference: true } } }), true);
  for (const manifest of [null, {}, { actions: {} }, { actions: { personnes: {} } }, { actions: { personnes: { choisir: true } } }, { actions: { personnes: { reference: false } } },
    { actions: { personnes: { reference: 'oui' } } }]) assert.equal(mayReference(manifest), false);
});

test('personAnswer : une app qui déclare `reference` reçoit aussi `table` et `ligne` ; les autres gardent leurs cinq textes', () => {
  const source = { table: 'Personnes', ligne: 12 };
  const person = { nom: 'Léa', email: 'l@e.fr', titre: 'T', telephone: '', annuaire: 'A', source };
  const reads = table => table === 'Personnes';
  assert.deepEqual(personAnswer(person), { nom: 'Léa', email: 'l@e.fr', titre: 'T', telephone: '', annuaire: 'A' }, 'sans la déclaration : la réponse du point 16, sans table ni ligne');
  assert.deepEqual(personAnswer(person, reads), { nom: 'Léa', email: 'l@e.fr', titre: 'T', telephone: '', annuaire: 'A', table: 'Personnes', ligne: 12 });
  assert.deepEqual(personAnswer({ ...person, source: null }, reads), { nom: 'Léa', email: 'l@e.fr', titre: 'T', telephone: '', annuaire: 'A', table: null, ligne: null },
    'la copie d\'un sous-annuaire n\'a pas de ligne dans le document');
  assert.equal(personAnswer({ ...person, source: { table: 'Autre', ligne: 3 } }, reads).table, null, 'une table que l\'app ne lit pas ne lui est pas dite');
  assert.equal(personAnswer({ ...person, source: { table: 'Autre', ligne: 3 } }, reads).ligne, null);
  for (const bad of [{ table: 'Personnes', ligne: 0 }, { table: 'Personnes', ligne: 1.5 }, { table: 'Personnes', ligne: '4' }, { table: '', ligne: 4 }, { table: 7, ligne: 4 }, 'Personnes', []]) {
    assert.equal(personAnswer({ ...person, source: bad }, reads).ligne, null, `une source mal formée ne passe pas : ${JSON.stringify(bad)}`);
  }
  assert.equal(personAnswer(null, reads), null, 'annuler rend toujours null');
});

test('directoriesAnswer : { nom, table, colonneNom } des tables que l\'app lit, rien d\'autre', () => {
  const reads = table => table !== 'Cachee';
  const list = [{ nom: 'Annuaire', table: 'Personnes', colonneNom: 'Nom', row: 4, config: { secret: 1 } }, { nom: 'Prénom et nom', table: 'Equipe', colonneNom: null },
    { nom: 'Fermé', table: 'Cachee', colonneNom: 'Nom' }, { nom: 'Sans table' }, null, 'x', { nom: 'Colonne mal formée', table: 'Lieux', colonneNom: 5 }];
  assert.deepEqual(directoriesAnswer(list, reads), [{ nom: 'Annuaire', table: 'Personnes', colonneNom: 'Nom' }, { nom: 'Prénom et nom', table: 'Equipe', colonneNom: null },
    { nom: 'Colonne mal formée', table: 'Lieux', colonneNom: null }]);
  assert.deepEqual(directoriesAnswer(undefined, reads), []);
});

// Le contrôleur joué pour `choisirPersonne` et `annuaires` avec la politique d'une vraie app (Calendrier+ avec ou sans `reference`).
const ROOMS = [{ nom: 'Lieux', table: 'Directory_Places', colonneNom: 'Name', colonneUsage: 'Use', colonneCapacite: 'Capacity' }];
function referenceSetup({ reference = true, lieux = true, full = true, lit = ['*'], list = [{ nom: 'Annuaire', table: 'Personnes', colonneNom: 'Nom' }], places = ROOMS,
  create = { cree: true }, createPlaces = { cree: true } } = {}) {
  const manifest = calendrier();
  manifest.id = 'S1';
  manifest.permissions.lit = lit;
  manifest.actions.personnes = reference ? { choisir: true, reference: true } : { choisir: true };
  if (lieux) manifest.actions.lieux = { reference: true }; else delete manifest.actions.lieux;
  const state = { session: null };
  const asker = { id: 'S1', policy: policyOf(manifest) };
  state.session = asker;
  const host = { session: () => state.session, fullAccess: () => full, t: key => key, appName: id => `App ${id}`, manifestOf: id => (id === 'S1' ? manifest : null),
    pickPerson: () => Promise.resolve({ nom: 'Léa', email: 'l@e.fr', titre: 'T', telephone: '', annuaire: 'A', source: { table: 'Personnes', ligne: 12 } }),
    directories: () => Promise.resolve(list), places: () => Promise.resolve(places), cancelPick: () => {}, createDirectory: () => (typeof create === 'function' ? create() : Promise.resolve(create)),
    createPlaces: () => (typeof createPlaces === 'function' ? createPlaces() : Promise.resolve(createPlaces)) };
  return { links: new AppLinks(host), asker, state };
}

test('choisirPersonne : l\'app qui déclare `reference` reçoit la table et la ligne de la personne ; sans la déclaration, jamais', async () => {
  const withRef = referenceSetup();
  assert.deepEqual(await withRef.links.choosePerson(withRef.asker, {}), { nom: 'Léa', email: 'l@e.fr', titre: 'T', telephone: '', annuaire: 'A', table: 'Personnes', ligne: 12 });
  const without = referenceSetup({ reference: false });
  assert.deepEqual(await without.links.choosePerson(without.asker, {}), { nom: 'Léa', email: 'l@e.fr', titre: 'T', telephone: '', annuaire: 'A' });
});

test('choisirPersonne : une table que le manifeste de l\'app ne lit pas ne lui est pas dite', async () => {
  const { links, asker } = referenceSetup({ lit: ['Evenements'] });
  const answer = await links.choosePerson(asker, {});
  assert.equal(answer.nom, 'Léa');
  assert.equal(answer.table, null);
  assert.equal(answer.ligne, null);
});

test('annuaires : les annuaires que l\'app lit ; refusée sans la déclaration `reference` ; sans l\'accès complet : refus d\'accès ; l\'app remplacée n\'a plus de destinataire', async () => {
  const ok = referenceSetup();
  assert.deepEqual(await ok.links.handlers(ok.asker).annuaires({}), [{ nom: 'Annuaire', table: 'Personnes', colonneNom: 'Nom' }]);
  const unread = referenceSetup({ lit: ['Evenements'] });
  assert.deepEqual(await unread.links.directories(unread.asker), [], 'une table que l\'app ne lit pas n\'est pas dans la liste');
  const none = referenceSetup({ reference: false });
  await refusedLater(none.links.directories(none.asker), ERR.REFUSE);
  const closed = referenceSetup({ full: false });
  await refusedLater(closed.links.directories(closed.asker), ERR.ACCES);
  const replaced = referenceSetup();
  const pending = replaced.links.directories(replaced.asker);
  replaced.state.session = { id: 'S2' };
  await refusedLater(pending, ERR.INACTIF);
});

// ---------- les lieux (contrats 5.4, point 21) ----------

test('placesAnswer : { nom, table, colonneNom, colonneUsage, colonneCapacite } des tables que l\'app lit, rien d\'autre ; une colonne mal formée devient null', () => {
  const reads = table => table !== 'Fermee';
  const list = [{ nom: 'Lieux', table: 'Directory_Places', colonneNom: 'Name', colonneUsage: 'Use', colonneCapacite: 'Capacity', Config: '{"secret":1}' }, { nom: 'Salles', table: 'Salles', colonneNom: 7,
    colonneUsage: '', colonneCapacite: undefined }, { nom: 'Fermée', table: 'Fermee', colonneNom: 'Name' }, { nom: 'Sans table' }, null, 'x'];
  assert.deepEqual(placesAnswer(list, reads), [{ nom: 'Lieux', table: 'Directory_Places', colonneNom: 'Name', colonneUsage: 'Use', colonneCapacite: 'Capacity' },
    { nom: 'Salles', table: 'Salles', colonneNom: null, colonneUsage: null, colonneCapacite: null }]);
  assert.deepEqual(placesAnswer(undefined, reads), []);
  assert.equal(mayPlaces(calendrier()), true, 'Calendrier+ déclare actions.lieux.reference');
  assert.equal(mayPlaces(publipostage()), false);
  assert.equal(mayPlaces({ actions: { lieux: { reference: 'oui' } } }), false, 'seulement un vrai true');
  assert.equal(mayPlaces(null), false);
});

test('lieux : l\'app qui déclare `lieux.reference` reçoit les tables de lieux qu\'elle lit ; refus sans la déclaration (même avec personnes.reference) ; refus d\'accès sans l\'accès complet ; l\'app remplacée n\'a plus de destinataire', async () => {
  const ok = referenceSetup();
  assert.deepEqual(await ok.links.handlers(ok.asker).lieux({}), ROOMS);
  const unread = referenceSetup({ lit: ['Evenements'] });
  assert.deepEqual(await unread.links.places(unread.asker), [], 'une table que l\'app ne lit pas n\'est pas dans la liste');
  const none = referenceSetup({ lieux: false });
  await refusedLater(none.links.places(none.asker), ERR.REFUSE);
  const closed = referenceSetup({ full: false });
  await refusedLater(closed.links.places(closed.asker), ERR.ACCES);
  const replaced = referenceSetup();
  const pending = replaced.links.places(replaced.asker);
  replaced.state.session = { id: 'S2' };
  await refusedLater(pending, ERR.INACTIF);
});

// ---------- la création du premier annuaire (contrats 5.4, point 19) ----------

test('createAnswer : { cree: true } ou { cree: false, raison } ; une raison hors de la liste devient `inconnue`, rien d\'autre de la fenêtre n\'est dit', () => {
  assert.deepEqual(createAnswer({ cree: true, annuaire: 'secret', table: 'GFS_Directories' }), { cree: true });
  for (const raison of ['acces', 'existe', 'ecriture', 'annule', 'inconnue']) assert.deepEqual(createAnswer({ cree: false, raison }), { cree: false, raison });
  assert.deepEqual(createAnswer({ cree: false, raison: 'autre chose' }), { cree: false, raison: 'inconnue' });
  assert.deepEqual(createAnswer({ cree: false }), { cree: false, raison: 'inconnue' });
  assert.deepEqual(createAnswer(null), { cree: false, raison: 'inconnue' });
  assert.deepEqual(createAnswer('oui'), { cree: false, raison: 'inconnue' });
});

test('creerAnnuaire : l\'app qui déclare `reference` reçoit la réponse de la fenêtre ; sans la déclaration, refus ; sans l\'accès complet, refus d\'accès', async () => {
  const made = referenceSetup({ create: { cree: true } });
  assert.deepEqual(await made.links.handlers(made.asker).creerAnnuaire({}), { cree: true });
  const declined = referenceSetup({ create: { cree: false, raison: 'annule' } });
  assert.deepEqual(await declined.links.createDirectory(declined.asker), { cree: false, raison: 'annule' });
  const none = referenceSetup({ reference: false });
  await refusedLater(none.links.createDirectory(none.asker), ERR.REFUSE);
  const closed = referenceSetup({ full: false });
  await refusedLater(closed.links.createDirectory(closed.asker), ERR.ACCES);
});

test('creerAnnuaire : une réponse hors forme de la fenêtre devient `inconnue` ; une seule fenêtre d\'annuaire à la fois ; l\'app remplacée n\'a plus de destinataire', async () => {
  const odd = referenceSetup({ create: { cree: false, raison: 'le texte d\'une erreur' } });
  assert.deepEqual(await odd.links.createDirectory(odd.asker), { cree: false, raison: 'inconnue' });
  let release;
  const waiting = referenceSetup({ create: () => new Promise(resolve => { release = resolve; }) });
  const first = waiting.links.createDirectory(waiting.asker);
  await refusedLater(waiting.links.createDirectory(waiting.asker), ERR.REFUSE);
  await refusedLater(waiting.links.choosePerson(waiting.asker, {}), ERR.REFUSE);
  release({ cree: true });
  assert.deepEqual(await first, { cree: true });
  assert.deepEqual(await waiting.links.choosePerson(waiting.asker, {}), { nom: 'Léa', email: 'l@e.fr', titre: 'T', telephone: '', annuaire: 'A', table: 'Personnes', ligne: 12 },
    'la fenêtre finie, un autre appel passe');
  const replaced = referenceSetup({ create: () => new Promise(resolve => setTimeout(() => resolve({ cree: true }), 20)) });
  const pending = replaced.links.createDirectory(replaced.asker);
  replaced.state.session = { id: 'S2' };
  await refusedLater(pending, ERR.INACTIF);
});

// ---------- la création de l'annuaire des lieux (contrats 5.4, point 28) ----------

test('creerLieux : l\'app qui déclare `actions.lieux.reference` reçoit la réponse de la fenêtre ; les personnes ne suffisent pas ; sans l\'accès complet, refus d\'accès', async () => {
  const made = referenceSetup({ createPlaces: { cree: true, table: 'Directory_Places' } });
  assert.deepEqual(await made.links.handlers(made.asker).creerLieux({}), { cree: true });
  const declined = referenceSetup({ createPlaces: { cree: false, raison: 'annule' } });
  assert.deepEqual(await declined.links.createPlaces(declined.asker), { cree: false, raison: 'annule' });
  const peopleOnly = referenceSetup({ lieux: false });
  await refusedLater(peopleOnly.links.createPlaces(peopleOnly.asker), ERR.REFUSE);
  const placesOnly = referenceSetup({ reference: false });
  assert.deepEqual(await placesOnly.links.createPlaces(placesOnly.asker), { cree: true }, 'les lieux se déclarent seuls (comme `lieux`)');
  const closed = referenceSetup({ full: false });
  await refusedLater(closed.links.createPlaces(closed.asker), ERR.ACCES);
});

test('creerLieux : réponse hors forme -> `inconnue` ; la même fenêtre d\'annuaire que `creerAnnuaire` (une seule à la fois) ; l\'app remplacée n\'a plus de destinataire', async () => {
  const odd = referenceSetup({ createPlaces: { cree: false, raison: 'le texte d\'une erreur' } });
  assert.deepEqual(await odd.links.createPlaces(odd.asker), { cree: false, raison: 'inconnue' });
  let release;
  const waiting = referenceSetup({ createPlaces: () => new Promise(resolve => { release = resolve; }) });
  const first = waiting.links.createPlaces(waiting.asker);
  await refusedLater(waiting.links.createDirectory(waiting.asker), ERR.REFUSE);
  await refusedLater(waiting.links.createPlaces(waiting.asker), ERR.REFUSE);
  release({ cree: true });
  assert.deepEqual(await first, { cree: true });
  const replaced = referenceSetup({ createPlaces: () => new Promise(resolve => setTimeout(() => resolve({ cree: true }), 20)) });
  const pending = replaced.links.createPlaces(replaced.asker);
  replaced.state.session = { id: 'S2' };
  await refusedLater(pending, ERR.INACTIF);
});
