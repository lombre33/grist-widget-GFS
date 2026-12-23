// Fabriquer un fichier pour une autre app (contrats 5.4, point 20 ; js/broker/fabrication.js, fabrication-file.js, manifest-fabrication.js) : la forme de la
// demande, le fichier rendu (nom, premiers octets, taille), les droits, le second cadre (démarré, gardé 30 s, détruit), les délais, la question des tables.
// Des doublures du contrôleur et de la session : ce que fait une vraie app dans son cadre caché, et ce que Grist envoie, se mesure avec les vraies apps dans
// le labo (labo/run-fabriquer.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Fabrication, quietState } from '../js/broker/fabrication.js';
import { BYTES_MAX, EXPORT_FORMATS, checkFile, fileName, mimeOf, readExport, readRequest } from '../js/broker/fabrication-file.js';
import { tablesQuestion } from '../js/broker/quiet-tables-window.js';
import { ERR, readRefusal, writeRefusal } from '../js/broker/filter.js';
import { validateManifest } from '../js/apps/manifest.js';
import { EXPORT_FORMAT_LIST, exportFormat, exportFormats, fabricationAsked, fabricationMade } from '../js/apps/manifest-fabrication.js';
import { createI18n } from '../js/i18n/i18n.js';
import { calendrier, policyOf, publipostage } from './helpers.mjs';

const { t } = createI18n('fr');
const TIMING = { poll: 1, start: 30, make: 40, idle: 25 };
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const PDF = new TextEncoder().encode('%PDF-1.7 corps');
const png = (name = 'Agenda.png') => new File([PNG], name, { type: 'image/png' });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const ask = (over = {}) => ({ app: 'publipostage', modele: 'agenda-linkedin-mois', format: 'png', table: 'Calendrier_Events', lignes: [3, 5], ...over });
const code = expected => error => error.code === expected;

// Le contrôleur et le second cadre en doublure : `answer` rend la réponse de l'app qui fabrique (une fonction de l'appel), `served` le dit prête au contexte.
function setup({ answer = async () => ({ fichier: png(), nom: 'Agenda décembre', modele: { app: 'publipostage', id: '12', type: 'document' } }), served = true,
  lock = null, agree = true, askDelay = 0, caller = null, target = publipostage() } = {}) {
  const log = { says: [], opened: [], closed: 0, calls: [], asked: [], second: [], contexts: 0, unlocked: 0 };
  const manifest = calendrier();
  const active = caller || { id: 'calendrier', manifest, policy: policyOf(manifest) };
  const state = { session: active, lock };
  const router = { setSecond: (win, handler) => log.second.push(['set', win, typeof handler]), clearSecond: win => log.second.push(['clear', win]) };
  const host = {
    session: () => state.session, appById: id => (id === 'publipostage' ? { manifest: target } : id === 'calendrier' ? { manifest } : null),
    appName: id => ({ publipostage: 'Publipostage+', calendrier: 'Calendrier+' }[id] || id), t, say: text => log.says.push(text),
    appTableRole: table => (table === 'PP_Modeles' ? 'vos modèles' : ''),
    ask: async opts => { log.asked.push(opts); await wait(askDelay); return agree; },
    lockOf: () => state.lock, unlock: async () => { log.unlocked += 1; if (lock && lock.unlocks) state.lock = null; },
    router, contextFor: async () => { log.contexts += 1; return { contrat: 0 }; }, storage: () => ({ 'stockage.ecrire': async () => ({}) }),
    openService: (app, parts) => {
      const win = { name: `cadre-${log.opened.length + 1}` };
      const session = { id: app.manifest.id, gaveUp: false, win, parts,
        open() { parts.router.setActive(win, () => {}); if (served) setTimeout(() => parts.envelopeHandlers(session).contexte(), 2); },
        show() {}, close() {
          log.closed += 1;
          parts.router.clearActive();
          if (session.reject) session.reject(Object.assign(new Error('L\'app n\'est plus active.'), { code: 'GFS_INACTIF' })); // comme EnvelopePeer.close()
        },
        fabricate: args => new Promise((resolve, reject) => { log.calls.push(args); session.reject = reject; Promise.resolve(answer(args)).then(resolve, reject); }) };
      log.opened.push(session);
      return session;
    },
  };
  const fabrication = new Fabrication(host, TIMING);
  return { fabrication, log, state, host, active, call: (args, session = active) => fabrication.handlers(session).fabriquer(args) };
}

// ---------- la forme de la demande ----------

test('contrats 5.4 point 20 : une demande lue telle que l\'app l\'a écrite, périodes et noms comprises', () => {
  const request = readRequest(ask({ periode: { du: '2026-12-01', au: '2026-12-31', libelle: 'Décembre 2026' }, nom: 'Agenda décembre' }));
  assert.deepEqual(request, { app: 'publipostage', modele: 'agenda-linkedin-mois', format: 'png', table: 'Calendrier_Events', lignes: [3, 5],
    periode: { du: '2026-12-01', au: '2026-12-31', libelle: 'Décembre 2026' }, nom: 'Agenda décembre' });
  assert.deepEqual(readRequest(ask({ lignes: [] })).lignes, [], 'zéro ligne : permis (un modèle sans lignes, l\'agenda vide du mois)');
  assert.equal(Object.hasOwn(readRequest(ask()), 'periode'), false);
});

test('contrats 5.4 point 20 : `valeurs` (des textes : nom -> valeur) est lu et rendu tel quel ; une forme hors règle est refusée', () => {
  const valeurs = { 'Nom de la salle': 'Salle des fêtes', code: '42', vide: '' };
  assert.deepEqual(readRequest(ask({ valeurs })).valeurs, valeurs, 'les textes passent tels quels, même vides');
  assert.equal(Object.hasOwn(readRequest(ask()), 'valeurs'), false, 'sans valeurs, rien de plus');
  assert.deepEqual(readRequest(ask({ valeurs: {} })).valeurs, {}, 'aucune valeur est permis');
  const many = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`v${i}`, 'x']));
  assert.equal(Object.keys(readRequest(ask({ valeurs: many })).valeurs).length, 200, 'jusqu\'à 200 noms');
  const bad = [[null, /valeurs doit être un objet/], ['x', /valeurs doit être un objet/], [['a'], /valeurs doit être un objet/],
    [{ ...many, plus: 'x' }, /200 noms/], [{ '': 'x' }, /nom de valeur/], [{ ['n'.repeat(101)]: 'x' }, /nom de valeur/],
    [{ a: 3 }, /textes/], [{ a: true }, /textes/], [{ a: null }, /textes/], [{ a: { b: 'c' } }, /textes/], [{ a: 'x'.repeat(2001) }, /2000/]];
  for (const [valeurs, pattern] of bad) assert.throws(() => readRequest(ask({ valeurs })), error => error.code === ERR.REFUSE && pattern.test(error.message),
    JSON.stringify(valeurs).slice(0, 40));
  const wild = JSON.parse('{"__proto__": "x"}');
  assert.equal(Object.getPrototypeOf(readRequest(ask({ valeurs: wild })).valeurs), Object.prototype, 'un nom « __proto__ » n\'abîme pas l\'objet rendu');
  assert.equal(Object.hasOwn(readRequest(ask({ valeurs: wild })).valeurs, '__proto__'), true, 'il reste une valeur comme les autres');
});

test('contrats 5.4 point 20 : une forme hors règle est refusée avec sa raison en mots (GFS_REFUSE), avant que rien ne démarre', () => {
  const bad = [
    [{ app: '' }, /app doit être un texte/], [{ modele: 'x'.repeat(201) }, /modele doit être un texte de 1 à 200/], [{ modele: '  ' }, /modele/],
    [{ format: 'jpg' }, /png.*pdf/], [{ format: undefined }, /png.*pdf/], [{ table: '' }, /table/], [{ table: 'T'.repeat(101) }, /table/],
    [{ lignes: 'tout' }, /lignes doit être une liste/], [{ lignes: [0] }, /lignes/], [{ lignes: [1.5] }, /lignes/], [{ lignes: ['3'] }, /lignes/],
    [{ lignes: Array.from({ length: 5001 }, (_, i) => i + 1) }, /0 à 5000/],
    [{ periode: 'décembre' }, /periode/], [{ periode: { du: '2026-12-01', au: '2026-12-31' } }, /libelle/], [{ periode: { du: '2026-02-30', au: '2026-03-01', libelle: 'x' } }, /periode/],
    [{ periode: { du: '2026-12-31', au: '2026-12-01', libelle: 'x' } }, /le second pas avant le premier/], [{ periode: { du: '2026-12-01', au: '2026-12-31', libelle: 'L'.repeat(121) } }, /libelle/],
    [{ nom: '' }, /nom/], [{ nom: 'N'.repeat(121) }, /nom/],
  ];
  for (const [patch, pattern] of bad) assert.throws(() => readRequest({ ...ask(), ...patch }), error => error.code === ERR.REFUSE && pattern.test(error.message), JSON.stringify(patch).slice(0, 60));
  assert.throws(() => readRequest(null), code(ERR.REFUSE));
});

// ---------- le fichier rendu ----------

test('le nom : retours à la ligne et barres retirés, borné à 200 signes, terminaison du format posée une seule fois', () => {
  assert.equal(fileName('Agenda décembre', 'png', 'x'), 'Agenda décembre.png');
  assert.equal(fileName('Agenda.PNG', 'png', 'x'), 'Agenda.png', 'la terminaison déjà là n\'est pas doublée');
  assert.equal(fileName('a/b\\c\nd\r\ne', 'pdf', 'x'), 'a b c d e.pdf');
  assert.equal(fileName('../../etc/passwd', 'png', 'x'), '.. .. etc passwd.png', 'aucune barre : le nom ne peut pas sortir d\'un dossier');
  assert.equal(fileName(undefined, 'pdf', 'Programme du mois'), 'Programme du mois.pdf', 'sans nom de l\'app : celui de la demande');
  assert.equal(fileName('   ', 'pdf', ''), 'pdf.pdf', 'rien du tout : un nom quand même');
  const long = fileName('é'.repeat(500), 'png', 'x');
  assert.equal(long.length, 200);
  assert.ok(long.endsWith('.png'));
});

test('contrats 5.4 point 20 : le fichier doit commencer comme le format annoncé, de 1 octet à 50 Mo', async () => {
  assert.equal(await checkFile(new Blob([PNG]), 'png'), true);
  assert.equal(await checkFile(new Blob([PDF]), 'pdf'), true);
  assert.equal(await checkFile(new Blob([PDF]), 'png'), false, 'un PDF n\'est pas une image');
  assert.equal(await checkFile(new Blob([PNG]), 'pdf'), false);
  assert.equal(await checkFile(new Blob(['<html>%PDF-</html>']), 'pdf'), false, 'les premiers octets, pas le contenu');
  assert.equal(await checkFile(new Blob([]), 'png'), false, 'vide');
  assert.equal(await checkFile(new Blob([PNG.slice(0, 4)]), 'png'), false, 'l\'en-tête incomplet');
  const big = new Blob([PNG]);
  Object.defineProperty(big, 'size', { value: BYTES_MAX + 1 });
  assert.equal(await checkFile(big, 'png'), false, 'plus de 50 Mo');
  assert.equal(await checkFile('%PDF-', 'pdf'), false, 'un texte n\'est pas un fichier');
  assert.equal(await checkFile(null, 'png'), false);
});

// ---------- les déclarations ----------

// Retour de Publipostage+ (consigne 123, page du 04/12) : `*` ne vaut que les tables de la personne ; les tables d'une autre app se déclarent (contrats 2.7, point 9).
test('contrats 2.7 point 9 : l\'app qui fabrique lit les tables de l\'app qui demande (`Calendrier_*`), sans pouvoir les écrire', () => {
  const policy = policyOf(publipostage());
  for (const table of ['Calendrier_Events', 'Calendrier_Agendas']) {
    assert.equal(readRefusal(policy, table), null, `Publipostage+ lit ${table} pour fabriquer`);
    assert.match(writeRefusal(policy, table), /appartient à une autre app/, `et ne l'écrit pas : ${table}`);
  }
  assert.match(readRefusal(policy, 'Automation_Rules'), /non déclarée/, 'rien d\'autre d\'une autre app : Automation+ reste fermée à Publipostage+');
});

test('contrats 2.7 point 9 et 2.8 : `actions.fabriquer` et `actions.fabrique` sont validés ; les deux manifestes livrés les déclarent', () => {
  const ok = patch => validateManifest({ ...calendrier(), ...patch });
  const actions = extra => ({ ...calendrier().actions, ...extra });
  assert.equal(ok({}).ok, true);
  assert.deepEqual(fabricationAsked(calendrier(), 'publipostage'), ['png', 'pdf'], 'Calendrier+ demande l\'image et le PDF à Publipostage+');
  assert.deepEqual(fabricationAsked(calendrier(), 'form'), [], 'une app qu\'elle ne nomme pas : rien');
  assert.deepEqual(fabricationMade(publipostage()), ['png', 'pdf']);
  assert.deepEqual(fabricationMade(calendrier()), [], 'Calendrier+ ne fabrique rien');
  assert.equal(validateManifest(publipostage()).ok, true);
  assert.equal(ok({ actions: actions({ fabriquer: 'publipostage' }) }).errors.join(), 'actions.fabriquer : liste attendue');
  assert.match(ok({ actions: actions({ fabriquer: [{ formats: ['png'] }] }) }).errors.join(), /actions\.fabriquer\[\] : \{ app, formats \} attendu/);
  assert.match(ok({ actions: actions({ fabriquer: [{ app: 'calendrier', formats: ['png'] }] }) }).errors.join(), /à elle-même/);
  assert.match(ok({ actions: actions({ fabriquer: [{ app: 'publipostage', formats: ['png'] }, { app: 'publipostage', formats: ['pdf'] }] }) }).errors.join(), /app déjà déclarée/);
  assert.match(ok({ actions: actions({ fabriquer: [{ app: 'publipostage' }] }) }).errors.join(), /formats : liste non vide attendue/);
  assert.match(ok({ actions: actions({ fabriquer: [{ app: 'publipostage', formats: [] }] }) }).errors.join(), /formats : liste non vide attendue/);
  assert.match(ok({ actions: actions({ fabriquer: [{ app: 'publipostage', formats: ['gif'] }] }) }).errors.join(), /format « gif » inconnu/);
  assert.match(ok({ actions: actions({ fabriquer: [{ app: 'publipostage', formats: ['png', 'png'] }] }) }).errors.join(), /format png déjà déclaré/);
  const made = extra => validateManifest({ ...publipostage(), actions: { ...publipostage().actions, fabrique: extra } });
  assert.equal(made({ formats: ['pdf'] }).ok, true);
  assert.equal(made(['png']).errors.join(), 'actions.fabrique : objet { formats } attendu');
  assert.match(made({}).errors.join(), /actions\.fabrique : formats : liste non vide attendue/);
  assert.match(made({ formats: ['svg'] }).errors.join(), /format « svg » inconnu/);
});

// ---------- l'appel ----------

test('contrats 5.4 point 20 : `valeurs` arrive à l\'app qui fabrique sans que GFS les lise ni les change', async () => {
  const { call, log, fabrication } = setup();
  const valeurs = { 'Nom de la salle': 'Salle des fêtes', numero: '12' };
  await call(ask({ valeurs }));
  assert.deepEqual(log.calls, [{ de: { app: 'calendrier' }, modele: 'agenda-linkedin-mois', format: 'png', table: 'Calendrier_Events', lignes: [3, 5], valeurs }]);
  await call(ask());
  assert.equal(Object.hasOwn(log.calls.at(-1), 'valeurs'), false, 'sans valeurs, l\'appel n\'en porte pas');
  fabrication.callerGone();
});

test('contrats 5.4 point 20 : une fabrication — le second cadre démarre caché, reçoit `fabriquer` tel que le contrat le dit, GFS rend le fichier vérifié, nommé et typé par GFS', async () => {
  const { call, log, fabrication } = setup();
  const periode = { du: '2026-12-01', au: '2026-12-31', libelle: 'Décembre 2026' };
  const reply = await call(ask({ periode }));
  assert.equal(reply.type, 'png');
  assert.equal(reply.nom, 'Agenda décembre.png', 'le nom de l\'app, la terminaison de GFS');
  assert.ok(reply.fichier instanceof File);
  assert.deepEqual([reply.fichier.name, reply.fichier.type, reply.fichier.size], ['Agenda décembre.png', 'image/png', PNG.length], 'le type est celui du format, jamais celui que l\'app a mis');
  assert.deepEqual(reply.modele, { app: 'publipostage', id: '12', type: 'document' });
  assert.deepEqual(log.calls, [{ de: { app: 'calendrier' }, modele: 'agenda-linkedin-mois', format: 'png', table: 'Calendrier_Events', lignes: [3, 5], periode }],
    'les numéros de ligne seulement, `de` dit qui demande, rien d\'autre');
  assert.equal(log.contexts, 1, 'le cadre a eu son contexte avant l\'appel');
  assert.deepEqual(log.second.map(entry => entry[0]), ['set'], 'le routeur reconnaît le second cadre ; l\'app active n\'est pas touchée');
  assert.deepEqual(log.says, [t('fab.status', { name: 'Décembre 2026', app: 'Publipostage+' }), ''], 'la phrase « Fabrication de « Décembre 2026 » par Publipostage+… », puis la ligne d\'état s\'efface');
  assert.match(log.says[0], /^Fabrication de « Décembre 2026 » par Publipostage\+…$/);
  fabrication.callerGone();
});

test('`modele` de la réponse : gardé seulement quand il désigne un fichier de l\'app qui répond', async () => {
  for (const modele of [{ app: 'form', id: '1', type: 'document' }, { app: 'publipostage', id: '', type: 'document' }, { app: 'publipostage', id: '1' }, 'oups', null]) {
    const { call, fabrication } = setup({ answer: async () => ({ fichier: png(), modele }) });
    const reply = await call(ask());
    assert.equal(Object.hasOwn(reply, 'modele'), false, JSON.stringify(modele));
    assert.equal(reply.nom, 'agenda-linkedin-mois.png', 'sans nom de l\'app : le nom de la demande (ici le modèle)');
    fabrication.callerGone();
  }
  const { call, fabrication } = setup({ answer: async () => ({ fichier: new File([PDF], 'x.pdf') }) });
  assert.equal((await call(ask({ format: 'pdf', nom: 'Programme' }))).nom, 'Programme.pdf');
  fabrication.callerGone();
});

test('contrats 5.4 point 20 : qui peut demander — déclaration des deux côtés, jamais à soi-même, app connue, app active, table lisible par l\'app qui demande', async () => {
  const s = setup();
  await assert.rejects(s.call(ask({ format: 'gif' })), code(ERR.REFUSE));
  await assert.rejects(s.call(ask({ app: 'calendrier' })), error => error.code === ERR.REFUSE && /à elle-même/.test(error.message));
  await assert.rejects(s.call(ask({ app: 'inconnue' })), code(ERR.INTROUVABLE));
  await assert.rejects(s.call(ask(), { id: 'calendrier', manifest: calendrier(), policy: policyOf(calendrier()) }), code(ERR.INACTIF), 'une app qui n\'est pas l\'active');
  assert.equal(s.log.opened.length, 0, 'aucun refus n\'a démarré un cadre');
  // l'app qui demande ne déclare pas le format
  const half = calendrier();
  half.actions.fabriquer = [{ app: 'publipostage', formats: ['pdf'] }];
  const noPng = setup({ caller: { id: 'calendrier', manifest: half, policy: policyOf(half) } });
  await assert.rejects(noPng.call(ask()), error => error.code === ERR.REFUSE && /actions\.fabriquer/.test(error.message));
  const undeclared = calendrier();
  delete undeclared.actions.fabriquer;
  const silent = setup({ caller: { id: 'calendrier', manifest: undeclared, policy: policyOf(undeclared) } });
  await assert.rejects(silent.call(ask()), error => error.code === ERR.REFUSE && /actions\.fabriquer/.test(error.message));
  // l'app visée ne fabrique pas ce format
  const strict = setup();
  const only = publipostage();
  only.actions.fabrique = { formats: ['pdf'] };
  strict.host.appById = id => (id === 'publipostage' ? { manifest: only } : null);
  await assert.rejects(new Fabrication(strict.host, TIMING).handlers(strict.active).fabriquer(ask()), error => error.code === ERR.REFUSE && /actions\.fabrique/.test(error.message));
  // une table que l'app qui demande ne peut pas lire
  const narrow = calendrier();
  narrow.permissions.lit = ['Calendrier_*'];
  const limited = setup({ caller: { id: 'calendrier', manifest: narrow, policy: policyOf(narrow) } });
  await assert.rejects(limited.call(ask({ table: 'Clients' })), code(ERR.ACCES), 'pas de pixels de ce qu\'on n\'a pas le droit de lire');
  assert.ok((await limited.call(ask())).fichier, 'sa propre table passe');
  limited.fabrication.callerGone();
});

test('une app non installée : la fenêtre des apps s\'ouvre, l\'appel attend ; débloquée il fabrique, sinon GFS_ANNULE avec la raison du grisé', async () => {
  const unlocking = setup({ lock: { text: 'Installez Publipostage+', focus: 'publipostage', unlocks: true } });
  assert.ok((await unlocking.call(ask())).fichier);
  assert.equal(unlocking.log.unlocked, 1);
  unlocking.fabrication.callerGone();
  const refusing = setup({ lock: { text: 'Installez Publipostage+', focus: 'publipostage' } });
  await assert.rejects(refusing.call(ask()), error => error.code === ERR.ANNULE && error.message === 'Installez Publipostage+');
  assert.equal(refusing.log.opened.length, 0, 'rien n\'a démarré');
});

test('l\'erreur de l\'app qui fabrique repart à l\'app qui demande avec son code ; un code qui n\'est pas de GFS devient GFS_ECHEC', async () => {
  for (const [thrown, expected] of [['GFS_INTROUVABLE', 'GFS_INTROUVABLE'], ['GFS_ACCES', 'GFS_ACCES'], ['GFS_INCONNU', 'GFS_INCONNU'], ['oups', ERR.ECHEC], [undefined, ERR.ECHEC]]) {
    const { call, fabrication } = setup({ answer: async () => { throw Object.assign(new Error('Le modèle n\'existe pas'), { code: thrown }); } });
    await assert.rejects(call(ask()), error => error.code === expected && error.message === 'Le modèle n\'existe pas', String(thrown));
    fabrication.callerGone();
  }
});

test('contrats 5.4 point 20 : un fichier qui n\'est pas du format annoncé, ou pas un fichier, n\'est jamais rendu (GFS_ECHEC, « n\'a pas fabriqué un fichier png »)', async () => {
  for (const reply of [{ fichier: new File([PDF], 'x.png') }, { fichier: new File([], 'vide.png') }, { fichier: 'iVBOR…' }, { nom: 'sans fichier' }, null, 'oui']) {
    const { call, fabrication } = setup({ answer: async () => reply });
    await assert.rejects(call(ask()), error => error.code === ERR.ECHEC && /Publipostage\+ n’a pas fabriqué un fichier png\./.test(error.message), JSON.stringify(reply).slice(0, 40));
    fabrication.callerGone();
  }
});

// ---------- le second cadre et le temps ----------

test('l\'app qui fabrique reste en place après sa réponse : une deuxième demande ne la redémarre pas ; passé 30 s sans demande, son cadre est détruit', async () => {
  const { call, log } = setup();
  await call(ask());
  await call(ask({ format: 'png', lignes: [8] }));
  assert.equal(log.opened.length, 1, 'un seul cadre pour deux demandes');
  assert.equal(log.contexts, 1);
  assert.equal(log.closed, 0);
  await wait(TIMING.idle + 15);
  assert.equal(log.closed, 1, 'le cadre est détruit, le routeur le lâche');
  assert.deepEqual(log.second.map(entry => entry[0]), ['set', 'clear']);
  assert.equal(log.second[1][1], log.opened[0].win, 'le routeur ne lâche que ce cadre-là');
  await call(ask());
  assert.equal(log.opened.length, 2, 'après la destruction, une demande redémarre l\'app');
});

test('une fabrication à la fois, dans l\'ordre d\'arrivée', async () => {
  const order = [];
  const { call, fabrication } = setup({ answer: async args => { order.push(`début ${args.lignes[0]}`); await wait(8); order.push(`fin ${args.lignes[0]}`); return { fichier: png() }; } });
  await Promise.all([call(ask({ lignes: [1] })), call(ask({ lignes: [2] })), call(ask({ lignes: [3] }))]);
  assert.deepEqual(order, ['début 1', 'fin 1', 'début 2', 'fin 2', 'début 3', 'fin 3']);
  fabrication.callerGone();
});

test('l\'app qui demande part pendant l\'attente : la fabrication est abandonnée, le cadre détruit aussitôt, les demandes suivantes sont rejetées (GFS_INACTIF)', async () => {
  const { call, log, fabrication, state } = setup({ answer: () => new Promise(() => {}) });
  const first = call(ask());
  const second = call(ask({ lignes: [9] }));
  await wait(10);
  assert.equal(log.calls.length, 1, 'la première a été envoyée, la seconde attend son tour');
  state.session = null;
  fabrication.callerGone();
  await assert.rejects(first, code(ERR.INACTIF));
  await assert.rejects(second, code(ERR.INACTIF));
  assert.equal(log.closed, 1);
  assert.equal(log.calls.length, 1, 'la seconde n\'a jamais été envoyée');
});

test('contrats 5.4 point 20 : les délais — l\'app qui ne démarre pas, et celle qui ne répond pas, sont dites en échec et leur cadre est détruit', async () => {
  const mute = setup({ served: false });
  await assert.rejects(mute.call(ask()), error => error.code === ERR.ECHEC && error.message === 'Publipostage+ ne s’est pas ouverte pour fabriquer ce fichier.');
  assert.equal(mute.log.closed, 1, 'une app qui n\'a pas démarré n\'est pas gardée');
  assert.equal(mute.log.calls.length, 0);
  const slow = setup({ answer: () => new Promise(() => {}) });
  await assert.rejects(slow.call(ask()), error => error.code === ERR.ECHEC && error.message === 'Publipostage+ n’a pas répondu à temps.');
  assert.equal(slow.log.closed, 1, 'une app qui ne répond pas n\'est pas gardée');
});

test('l\'app qui fabrique renonce (« ne répond pas », ses deux sites muets) : la demande reçoit GFS_ECHEC sans attendre les 90 s', async () => {
  const { call, log } = setup({ served: false });
  const pending = call(ask());
  await wait(5);
  log.opened[0].parts.onStatus('timeout', log.opened[0]);
  await assert.rejects(pending, error => error.code === ERR.ECHEC && /ne s’est pas ouverte/.test(error.message));
});

test('le temps où la personne lit une fenêtre de GFS ne compte pas dans le délai de l\'app', async () => {
  const s = setup({ askDelay: 90, answer: async () => {
    const session = s.log.opened[0];
    return (await session.parts.agreeTables(session, ['PP_Fichiers'])) ? { fichier: png() } : { fichier: null };
  } });
  assert.ok((await s.call(ask())).fichier, 'la personne a mis 90 ms à répondre, le délai de l\'app est de 40 ms : elle n\'est pas jugée muette');
  s.fabrication.callerGone();
});

// ---------- la question des tables ----------

test('une app que la personne ne voit pas ne crée pas de table à son insu : la question une seule fois par fabrication ; refusée, GFS_ANNULE', async () => {
  const asks = setup({ answer: async () => {
    const parts = asks.log.opened[0].parts;
    const first = await parts.agreeTables(asks.log.opened[0], ['PP_Fichiers', 'PP_Modeles']);
    const second = await parts.agreeTables(asks.log.opened[0], ['PP_Autre']);
    return first && second ? { fichier: png() } : { fichier: null };
  } });
  assert.ok((await asks.call(ask({ nom: 'Agenda' }))).fichier);
  assert.equal(asks.log.asked.length, 1, 'une seule question pour deux lots');
  const question = asks.log.asked[0];
  assert.equal(question.title, 'Créer des tables pour fabriquer ce fichier ?');
  assert.match(question.message, /Publipostage\+, ouverte en arrière-plan pour fabriquer « Agenda » à la demande de Calendrier\+, veut créer des tables dans ce document/);
  assert.deepEqual(question.tables, [{ name: 'PP_Fichiers', role: '' }, { name: 'PP_Modeles', role: 'vos modèles' }], 'le rôle vient du manifeste de l\'app');
  assert.equal(question.safeFirst, true, 'le clavier commence sur « Refuser »');
  asks.fabrication.callerGone();
  const refused = setup({ agree: false, answer: async () => {
    const parts = refused.log.opened[0].parts;
    assert.equal(await parts.agreeTables(refused.log.opened[0], ['PP_Fichiers']), false);
    assert.equal(await parts.agreeTables(refused.log.opened[0], ['PP_Autre']), false, 'refusé : les lots suivants sont refusés sans reposer la question');
    throw Object.assign(new Error('Grist a refusé'), { code: 'GFS_ANNULE' });
  } });
  await assert.rejects(refused.call(ask()), error => error.code === ERR.ANNULE && error.message === 'La création de tables a été refusée : le fichier n’est pas fabriqué.');
  assert.equal(refused.log.asked.length, 1);
  refused.fabrication.callerGone();
});

test('sans fabrication en cours, l\'app qui fabrique n\'a le droit de créer aucune table', async () => {
  const { call, log, fabrication } = setup();
  await call(ask());
  assert.equal(await log.opened[0].parts.agreeTables(log.opened[0], ['PP_Fichiers']), false);
  assert.equal(log.asked.length, 0, 'et personne n\'est interrogé : aucune fabrication ne l\'explique');
  fabrication.callerGone();
});

test('la fenêtre des tables de l\'import en coulisse est celle d\'avant ; celle de la fabrication a ses mots, et la même liste et les mêmes boutons', () => {
  const base = { t, app: 'Publipostage+', name: 'Agenda', tables: ['A', 'B'] };
  const importing = tablesQuestion(base);
  assert.equal(importing.title, 'Créer des tables pour importer ce fichier ?');
  const making = tablesQuestion({ ...base, kind: 'fab', caller: 'Calendrier+' });
  assert.notEqual(making.title, importing.title);
  assert.deepEqual([making.tables, making.confirmLabel, making.cancelLabel], [importing.tables, importing.confirmLabel, importing.cancelLabel]);
  const english = createI18n('en').t;
  assert.equal(tablesQuestion({ ...base, kind: 'fab', caller: 'Calendar+', t: english }).title, 'Create tables to make this file?');
});

// ---------- l'état que reçoit le second cadre ----------

test('l\'état du second cadre rejoue celui de Grist sans abonnement : une ligne cliquée dans la page ne le réveille pas', () => {
  const live = { options: { settings: { accessLevel: 'full' } }, theme: { theme: { name: 'sombre' } }, table: { tableId: 'T' }, grantedAccess: 'full', tableNow: () => ({ tableId: 'T', rowId: 4 }) };
  const state = quietState(live);
  assert.deepEqual([state.options, state.theme, state.table, state.grantedAccess, state.tableNow()], [live.options, live.theme, live.table, 'full', { tableId: 'T', rowId: 4 }]);
  live.table = { tableId: 'U' };
  assert.equal(state.table.tableId, 'U', 'il lit l\'état d\'à présent, pas une copie');
  const stop = state.subscribe(() => assert.fail('aucun abonné ne doit être rappelé'));
  assert.equal(typeof stop, 'function');
});

// ---------- l'explorateur demande un fichier (contrats 5.4, point 29 ; « Télécharger en ZIP », lot 3 du 10/12) ----------

const DOCX = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 9, 9, 9]);
const EML = new TextEncoder().encode('From: Marie <marie@example.org>\r\nSubject: Bonjour\r\n\r\nCorps');
const docx = () => new File([DOCX], 'Courrier.docx', { type: 'application/octet-stream' });
const exporting = (exporter = { document: 'docx', grille: 'xlsx', presentation: 'pptx', email: 'eml' }) => {
  const manifest = publipostage();
  manifest.actions = { ...manifest.actions, exporter };
  return manifest;
};
// Le manifeste de Publipostage+ sans `actions.exporter` : celui d'avant sa consigne 130 (GFS le déclare depuis le 11/12), ou d'une app qui ne sait pas.
const withoutExport = () => { const manifest = publipostage(); delete manifest.actions.exporter; return manifest; };
const wish = (over = {}) => ({ app: 'publipostage', type: 'document', id: 42, nom: 'Courrier', ...over });
const exportSetup = (over = {}) => setup({ target: exporting(), caller: null, answer: async () => ({ fichier: docx() }), ...over });

test('contrats 5.4 point 29 : `exporter` est lu tel que l\'explorateur l\'écrit ; une forme hors règle est refusée (GFS_REFUSE) avant que rien ne démarre', () => {
  assert.deepEqual(readExport(wish()), { app: 'publipostage', type: 'document', modele: '42', nom: 'Courrier' });
  assert.deepEqual(readExport(wish({ nom: undefined, id: '7' })), { app: 'publipostage', type: 'document', modele: '7' });
  const bad = [[{ app: '' }, /app/], [{ type: '' }, /type/], [{ id: '' }, /id/], [{ id: undefined }, /id/], [{ id: 'x'.repeat(201) }, /id/], [{ nom: '' }, /nom/], [{ nom: 'N'.repeat(121) }, /nom/]];
  for (const [patch, pattern] of bad) assert.throws(() => readExport({ ...wish(), ...patch }), error => error.code === ERR.REFUSE && pattern.test(error.message), JSON.stringify(patch));
  assert.throws(() => readExport(null), code(ERR.REFUSE));
});

test('les formats de l\'explorateur : la liste du manifeste et les en-têtes de GFS sont les mêmes ; Office = archive ZIP, e-mail = ligne d\'en-tête', async () => {
  assert.deepEqual([...EXPORT_FORMAT_LIST].sort(), Object.keys(EXPORT_FORMATS).sort());
  for (const format of ['docx', 'xlsx', 'pptx']) {
    assert.equal(await checkFile(new Blob([DOCX]), format), true, format);
    assert.equal(await checkFile(new Blob([PDF]), format), false, `un PDF n'est pas du ${format}`);
    assert.match(mimeOf(format), /^application\/vnd\.openxmlformats-officedocument\./);
  }
  assert.equal(await checkFile(new Blob([EML]), 'eml'), true);
  assert.equal(mimeOf('eml'), 'message/rfc822');
  for (const bad of [DOCX, PDF, new TextEncoder().encode('Bonjour, voici le texte.\n'), new TextEncoder().encode(': pas de nom\n'), new Uint8Array([0xff, 0xfe, 0, 1])]) {
    assert.equal(await checkFile(new Blob([bad]), 'eml'), false);
  }
  assert.equal(await checkFile(new Blob([]), 'eml'), false);
  assert.equal(fileName('Courrier', 'docx', 'x'), 'Courrier.docx');
  assert.equal(fileName('Bilan.XLSX', 'xlsx', 'x'), 'Bilan.xlsx');
});

test('contrats 2.7 point 9 : `actions.exporter` relie un type de fichier de l\'app à un format ; type inconnu, format hors liste ou forme fausse refusés', () => {
  const check = exporter => validateManifest(exporting(exporter));
  assert.equal(check({ document: 'docx', grille: 'xlsx', presentation: 'pptx', email: 'eml' }).ok, true);
  assert.equal(check({}).ok, true, 'rien à rendre : permis');
  assert.match(check({ dessin: 'docx' }).errors.join(), /actions\.exporter dessin : type absent de fichiers\[\]\.types/);
  assert.match(check({ document: 'rtf' }).errors.join(), /format « rtf » inconnu \(docx, xlsx, pptx, eml, json, pdf\)/);
  assert.equal(check({ document: 'pdf' }).ok, true, 'le PDF et le JSON sont des formats de l\'explorateur depuis le 23/12 (Board+)');
  assert.equal(check(['docx']).errors.join(), 'actions.exporter : objet { type: format ou [formats] } attendu');
  assert.equal(exportFormat(exporting(), 'document'), 'docx');
  assert.equal(exportFormat(exporting(), 'email'), 'eml');
  assert.equal(exportFormat(exporting(), 'macro'), null, 'un type que l\'app ne déclare pas');
  assert.equal(exportFormat(exporting({ document: 'rtf' }), 'document'), null, 'un format hors liste n\'est pas rendu');
  assert.equal(exportFormat(withoutExport(), 'document'), null, 'sans `exporter` : rien');
  assert.equal(exportFormat(exporting({ document: 'docx' }), '__proto__'), null);
  assert.equal(exportFormat(null, 'document'), null);
});

test('contrats 5.4 point 29 (23/12, Board+) : un type peut déclarer une LISTE de formats, un fichier par format ; sans doublon, trois au plus, rien hors liste', () => {
  const check = exporter => validateManifest(exporting(exporter));
  assert.equal(check({ document: ['json', 'pdf'] }).ok, true);
  assert.equal(check({ document: ['docx'] }).ok, true, 'une liste d\'un format vaut ce format');
  assert.match(check({ document: [] }).errors.join(), /actions\.exporter document : un format, ou une liste de formats, attendu/);
  assert.match(check({ document: 7 }).errors.join(), /un format, ou une liste de formats, attendu/);
  assert.match(check({ document: ['json', 'json'] }).errors.join(), /format json déjà déclaré/);
  assert.match(check({ document: ['json', 'rtf'] }).errors.join(), /format « rtf » inconnu/);
  assert.match(check({ document: ['docx', 'json', 'pdf', 'eml'] }).errors.join(), /3 formats au plus/);
  assert.deepEqual(exportFormats(exporting({ document: ['json', 'pdf'] }), 'document'), ['json', 'pdf']);
  assert.deepEqual(exportFormats(exporting({ document: 'docx' }), 'document'), ['docx']);
  assert.deepEqual(exportFormats(exporting({ document: ['json', 'json', 'rtf', 'pdf'] }), 'document'), ['json', 'pdf'], 'lu sans validation : doublons et formats hors liste écartés');
  assert.deepEqual(exportFormats(exporting({ document: 'docx' }), '__proto__'), []);
  assert.deepEqual(exportFormats(null, 'document'), []);
  assert.equal(exportFormat(exporting({ document: ['json', 'pdf'] }), 'document'), 'json', 'celui d\'un « Télécharger » qui n\'en demande pas un : le premier');
});

test('contrats 5.4 point 29 (23/12) : un JSON commence par { ou [ ; un PDF par %PDF- ; ni l\'un ni l\'autre ne passe pour un Office', async () => {
  const JSON_DOC = new TextEncoder().encode('{"format":"board"}');
  assert.equal(await checkFile(new Blob([JSON_DOC]), 'json'), true);
  assert.equal(await checkFile(new Blob([new TextEncoder().encode('\uFEFF \n[1,2]')]), 'json'), true, 'marque d\'ordre des octets et blancs permis');
  for (const bad of [PDF, DOCX, EML, new TextEncoder().encode('Bonjour'), new Uint8Array([0xff, 0xfe, 0, 1])]) assert.equal(await checkFile(new Blob([bad]), 'json'), false);
  assert.equal(await checkFile(new Blob([]), 'json'), false);
  assert.equal(await checkFile(new Blob([PDF]), 'pdf'), true);
  assert.equal(await checkFile(new Blob([JSON_DOC]), 'pdf'), false);
  assert.equal(await checkFile(new Blob([JSON_DOC]), 'docx'), false);
  assert.equal(mimeOf('json'), 'application/json');
  assert.equal(mimeOf('pdf'), 'application/pdf');
  assert.equal(fileName('Rétro.JSON', 'json', 'x'), 'Rétro.json');
});

test('contrats 5.4 point 29 (23/12) : `exporter` demande UN des formats que l\'app déclare (le premier sans `format`) ; un autre format est refusé avant que rien ne démarre', async () => {
  const both = () => exporting({ document: ['json', 'pdf'] });
  const make = () => exportSetup({ target: both(), answer: async args => ({ fichier: args.format === 'json' ? new File(['{"a":1}'], 'x.json') : new File([PDF], 'x.pdf') }) });
  const { fabrication, log } = make();
  const first = await fabrication.exportFile(wish());
  assert.deepEqual([first.type, first.nom, first.fichier.type], ['json', 'Courrier.json', 'application/json']);
  const second = await fabrication.exportFile(wish({ format: 'pdf' }));
  assert.deepEqual([second.type, second.nom, second.fichier.type, second.fichier.size], ['pdf', 'Courrier.pdf', 'application/pdf', PDF.length]);
  assert.deepEqual(log.calls.map(call => call.format), ['json', 'pdf']);
  assert.equal(log.opened.length, 1, 'le même cadre pour les deux formats');
  await assert.rejects(() => fabrication.exportFile(wish({ format: 'docx' })), error => error.code === ERR.REFUSE && /ne figure pas dans actions\.exporter/.test(error.message));
  await assert.rejects(() => fabrication.exportFile(wish({ format: '' })), code(ERR.REFUSE));
  assert.equal(log.calls.length, 2, 'ces refus n\'ont rien démarré');
  const wrong = exportSetup({ target: both(), answer: async () => ({ fichier: new File([PDF], 'faux.json') }) });
  await assert.rejects(() => wrong.fabrication.exportFile(wish()), error => error.code === ERR.ECHEC && /n’a pas fabriqué un fichier json/.test(error.message));
  fabrication.callerGone();
});

test('contrats 5.4 point 29 : l\'explorateur demande un fichier SANS app active, sans table ni ligne, et GFS rend le fichier vérifié, nommé et typé par GFS', async () => {
  const { fabrication, log, state } = exportSetup();
  state.session = null; // aucune app active
  assert.equal(state.session, null);
  const reply = await fabrication.exportFile(wish());
  assert.deepEqual([reply.type, reply.nom, reply.fichier.name, reply.fichier.type, reply.fichier.size], ['docx', 'Courrier.docx', 'Courrier.docx',
    mimeOf('docx'), DOCX.length], 'le type est celui du format, jamais celui que l\'app a mis');
  assert.deepEqual(log.calls, [{ de: { app: 'gfs' }, modele: '42', format: 'docx', nom: 'Courrier' }], 'le fichier, son format, `de` : l\'explorateur ; ni table ni ligne');
  assert.deepEqual(log.says, [], 'aucune ligne d\'état : le panneau du ZIP dit où il en est');
  assert.equal(log.contexts, 1);
  assert.equal(log.unlocked, 0);
  fabrication.callerGone();
});

test('contrats 5.4 point 29 : le format vient du type du fichier ; un type que l\'app ne déclare pas, une app inconnue ou un fichier qui n\'est pas du bon format sont refusés', async () => {
  const { fabrication, log } = exportSetup({ answer: async args => ({ fichier: args.format === 'eml' ? new File([EML], 'x.eml') : docx() }) });
  assert.equal((await fabrication.exportFile(wish({ type: 'email', id: 3 }))).fichier.name, 'Courrier.eml');
  assert.equal(log.calls[0].format, 'eml');
  await assert.rejects(() => fabrication.exportFile(wish({ type: 'macro' })), error => error.code === ERR.REFUSE && /actions\.exporter/.test(error.message));
  await assert.rejects(() => fabrication.exportFile(wish({ app: 'inconnue' })), code(ERR.INTROUVABLE));
  await assert.rejects(() => fabrication.exportFile({ ...wish(), id: '' }), code(ERR.REFUSE));
  assert.equal(log.calls.length, 1, 'aucun de ces refus n\'a démarré une app');
  const wrong = exportSetup({ answer: async () => ({ fichier: new File([PNG], 'faux.docx') }) });
  await assert.rejects(() => wrong.fabrication.exportFile(wish()), error => error.code === ERR.ECHEC && /n’a pas fabriqué un fichier docx/.test(error.message));
  const without = setup({ target: withoutExport() });
  await assert.rejects(() => without.fabrication.exportFile(wish()), code(ERR.REFUSE));
});

test('contrats 5.4 point 29 : une app éteinte est un refus en clair, jamais une fenêtre au milieu d\'un lot ; l\'erreur de l\'app garde son code et sa phrase', async () => {
  const locked = exportSetup({ lock: { text: 'Publipostage+ n’est pas installée.', unlocks: true } });
  await assert.rejects(() => locked.fabrication.exportFile(wish()), error => error.code === ERR.REFUSE && error.message === 'Publipostage+ n’est pas installée.');
  assert.equal(locked.log.unlocked, 0, 'aucune fenêtre');
  assert.equal(locked.log.opened.length, 0);
  const refused = exportSetup({ answer: async () => { throw Object.assign(new Error('Ce document a des champs liés à une ligne.'), { code: 'GFS_ECHEC' }); } });
  await assert.rejects(() => refused.fabrication.exportFile(wish()), error => error.code === ERR.ECHEC && error.message === 'Ce document a des champs liés à une ligne.');
  refused.fabrication.callerGone();
});

test('contrats 5.4 point 29 : une suite de fichiers garde le même cadre ; l\'app active qui se ferme ne détruit pas le cadre d\'un fichier de l\'explorateur ; une demande à la fois', async () => {
  let release;
  const { fabrication, log } = exportSetup({ answer: args => (args.modele === '1' ? new Promise(resolve => { release = () => resolve({ fichier: docx() }); }) : { fichier: docx() }) });
  const first = fabrication.exportFile(wish({ id: 1 }));
  const second = fabrication.exportFile(wish({ id: 2, nom: 'Suite' }));
  await wait(15);
  assert.equal(log.calls.length, 1, 'la seconde attend la première');
  fabrication.callerGone(); // une app active se ferme pendant ce temps
  assert.equal(log.closed, 0, 'le cadre de l\'explorateur reste');
  release();
  await Promise.all([first, second]);
  assert.deepEqual(log.calls.map(call => call.modele), ['1', '2']);
  assert.equal(log.opened.length, 1, 'un seul cadre pour toute la suite');
  await wait(TIMING.idle + 20);
  assert.equal(log.closed, 1, 'détruit 30 s (ici 25 ms) après la dernière');
});

test('contrats 5.4 point 29 : la question « Créer des tables ? » nomme l\'explorateur comme demandeur ; refusée, le fichier n\'est pas fabriqué', async () => {
  const { fabrication, log } = exportSetup({ agree: false, answer: async () => {
    const [session] = log.opened;
    if (!(await session.parts.agreeTables(session, ['Publipostage_Cache']))) throw Object.assign(new Error('refusé'), { code: 'GFS_ANNULE' });
    return { fichier: docx() };
  } });
  await assert.rejects(() => fabrication.exportFile(wish()), code(ERR.ANNULE));
  assert.equal(log.asked.length, 1);
  assert.match(log.asked[0].message, /à la demande de l’explorateur/);
  fabrication.callerGone();
});
