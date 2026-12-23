// Demander à une autre app d'écrire chez elle (contrats 5.4, point 30 ; décision du porteur du 23/12, « Calendar+ crée l'événement » ; js/broker/demande-file.js,
// fabrication.js `demander`, manifest-fabrication.js) : la forme de la demande et de la réponse, les déclarations des deux côtés, les droits, le second cadre
// caché (le même que `fabriquer`), les délais, la question des tables. Des doublures du contrôleur et de la session : ce que font les vraies apps dans leur
// cadre caché se mesure dans le labo (labo/run-demander.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Fabrication } from '../js/broker/fabrication.js';
import { EVENTS_MAX, demandCount, readAnswer, readDemand } from '../js/broker/demande-file.js';
import { tablesQuestion } from '../js/broker/quiet-tables-window.js';
import { ERR } from '../js/broker/filter.js';
import { validateManifest } from '../js/apps/manifest.js';
import { DEMAND_ACTIONS, demandAccepted, demandAsked } from '../js/apps/manifest-fabrication.js';
import { createI18n } from '../js/i18n/i18n.js';
import { board, calendrier, policyOf, publipostage } from './helpers.mjs';

const { t } = createI18n('fr');
const TIMING = { poll: 1, start: 30, make: 40, idle: 25 };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const code = expected => error => error.code === expected;
const refused = pattern => error => error.code === ERR.REFUSE && pattern.test(error.message);

// Board+ demande, Calendar+ accepte : les deux déclarations que fera chaque app quand elle saura (GFS ne les écrit pas pour elle).
const asker = () => ({ ...board(), actions: { ...board().actions, demander: [{ app: 'calendrier', actions: ['evenement.creer'] }] } });
const receiver = () => ({ ...calendrier(), actions: { ...calendrier().actions, accepte: [{ action: 'evenement.creer' }] } });
const event = (over = {}) => ({ titre: 'Réunion de lancement', debut: '2026-12-30T14:00', fin: '2026-12-30T15:30', ...over });
const demand = (over = {}) => ({ app: 'calendrier', action: 'evenement.creer', valeurs: { evenements: [event(), event({ titre: 'Bilan', debut: '2027-01-04', fin: '2027-01-05' })] }, ...over });
const created = args => ({ crees: args.valeurs.evenements.map((_, index) => ({ index, id: String(100 + index), agenda: 'Mon agenda' })), refuses: [] });

// Le contrôleur et le second cadre en doublure (comme test/fabrication.test.mjs) : `answer` rend la réponse de l'app qui reçoit (une fonction de l'appel).
function setup({ answer = async args => created(args), served = true, lock = null, agree = true, askDelay = 0, caller = null, target = receiver() } = {}) {
  const log = { says: [], opened: [], closed: 0, calls: [], asked: [], second: [], contexts: 0 };
  const manifest = asker();
  const active = caller || { id: 'board', manifest, policy: policyOf(manifest) };
  const state = { session: active, lock };
  const router = { setSecond: (win, handler) => log.second.push(['set', win, typeof handler]), clearSecond: win => log.second.push(['clear', win]) };
  const host = {
    session: () => state.session, appById: id => (id === 'calendrier' ? { manifest: target } : id === 'board' ? { manifest } : id === 'publipostage' ? { manifest: publipostage() } : null),
    appName: id => ({ calendrier: 'Calendar+', board: 'Board+', publipostage: 'Publipostage+' }[id] || id), t, say: text => log.says.push(text), appTableRole: () => '',
    ask: async opts => { log.asked.push(opts); await wait(askDelay); return agree; },
    lockOf: () => state.lock, unlock: async () => { if (lock && lock.unlocks) state.lock = null; },
    router, contextFor: async () => { log.contexts += 1; return { contrat: 0 }; }, storage: () => ({ 'stockage.ecrire': async () => ({}) }),
    openService: (app, parts) => {
      const win = { name: `cadre-${log.opened.length + 1}` };
      const session = { id: app.manifest.id, gaveUp: false, win, parts,
        open() { parts.router.setActive(win, () => {}); if (served) setTimeout(() => parts.envelopeHandlers(session).contexte(), 2); },
        show() {}, close() {
          log.closed += 1;
          parts.router.clearActive();
          if (session.reject) session.reject(Object.assign(new Error('L\'app n\'est plus active.'), { code: 'GFS_INACTIF' }));
        },
        demand: args => new Promise((resolve, reject) => { log.calls.push(args); session.reject = reject; Promise.resolve(answer(args)).then(resolve, reject); }) };
      log.opened.push(session);
      return session;
    },
  };
  const fabrication = new Fabrication(host, TIMING);
  return { fabrication, log, state, host, active, call: (args, session = active) => fabrication.handlers(session).demander(args) };
}

// ---------- la forme de la demande ----------

test('contrats 5.4 point 30 : le manifeste de Calendar+ déclare ce qu\'elle sait recevoir (0.92.0, consigne 028), sans qu\'un essai le lui ajoute', () => {
  assert.deepEqual(demandAccepted(calendrier()), ['evenement.creer']);
  assert.deepEqual(validateManifest(calendrier()), { ok: true, errors: [] });
});

test('contrats 5.4 point 30 : une demande lue telle que l\'app l\'a écrite, dans des objets neufs', () => {
  const raw = demand({ valeurs: { evenements: [event({ agenda: 'Équipe', lieu: 'Salle 12', note: 'Apporter le plan.' })] } });
  const read = readDemand(raw);
  assert.deepEqual(read, raw);
  assert.notEqual(read.valeurs.evenements[0], raw.valeurs.evenements[0], 'rendue dans un objet neuf');
  assert.equal(demandCount(read), 1);
  assert.deepEqual(readDemand(demand({ valeurs: { evenements: [{ titre: 'Seul', debut: '2026-12-30' }] } })).valeurs.evenements[0], { titre: 'Seul', debut: '2026-12-30' },
    'titre et début suffisent : la fin et le reste sont à l\'app qui reçoit');
  assert.deepEqual(DEMAND_ACTIONS, ['evenement.creer'], 'la liste est fermée : une action de plus s\'ajoute par un avenant');
});

test('contrats 5.4 point 30 : jusqu\'à 200 événements, jamais zéro ni plus', () => {
  const many = n => demand({ valeurs: { evenements: Array.from({ length: n }, (_, i) => event({ titre: `Événement ${i}` })) } });
  assert.equal(readDemand(many(EVENTS_MAX)).valeurs.evenements.length, 200);
  assert.throws(() => readDemand(many(EVENTS_MAX + 1)), refused(/1 à 200 événements/));
  assert.throws(() => readDemand(many(0)), refused(/1 à 200 événements/));
});

test('contrats 5.4 point 30 : les dates — un jour, ou un jour et une heure de la personne ; la fin ne précède pas le début ; la même forme des deux côtés', () => {
  const ok = [['2026-12-30', undefined], ['2026-12-30', '2026-12-30'], ['2026-12-30', '2027-01-02'], ['2026-12-30T09:00', '2026-12-30T09:00'], ['2026-12-30T23:59', '2026-12-31T00:00'],
    ['2028-02-29', undefined]];
  for (const [debut, fin] of ok) assert.ok(readDemand(demand({ valeurs: { evenements: [{ titre: 'x', debut, ...(fin ? { fin } : {}) }] } })), `${debut} ${fin}`);
  const bad = [['2026-12-31', '2026-12-30', /fin ne peut pas être avant/], ['2026-12-30T10:00', '2026-12-30T09:59', /fin ne peut pas être avant/],
    ['2026-12-30', '2026-12-30T10:00', /même forme/], ['2026-12-30T10:00', '2026-12-31', /même forme/],
    ['2026-02-30', undefined, /debut doit être/], ['2027-02-29', undefined, /debut doit être/], ['30/12/2026', undefined, /debut doit être/], ['2026-12-30T24:00', undefined, /debut doit être/],
    ['2026-12-30T10:60', undefined, /debut doit être/], ['2026-12-30T10:00:00', undefined, /debut doit être/], ['2026-12-30T10:00Z', undefined, /debut doit être/],
    ['2026-12-30T10:00+01:00', undefined, /debut doit être/], [20261230, undefined, /debut doit être/], [undefined, undefined, /debut doit être/],
    ['2026-12-30', '2026-13-01', /fin doit être/], ['2026-12-30', 'demain', /fin doit être/]];
  for (const [debut, fin, pattern] of bad) assert.throws(() => readDemand(demand({ valeurs: { evenements: [{ titre: 'x', debut, ...(fin !== undefined ? { fin } : {}) }] } })),
    refused(pattern), `${debut} ${fin}`);
});

test('contrats 5.4 point 30 : une forme hors règle est refusée avec sa raison en mots (GFS_REFUSE), avant que rien ne démarre', () => {
  const one = patch => demand({ valeurs: { evenements: [event(patch)] } });
  const bad = [
    [{ app: '' }, /app doit être un texte/], [{ app: 'x'.repeat(65) }, /app/], [{ action: 'evenement.supprimer' }, /action doit valoir.*evenement\.creer/], [{ action: undefined }, /action doit valoir/],
    [{ valeurs: undefined }, /valeurs doit être/], [{ valeurs: 'x' }, /valeurs doit être/], [{ valeurs: [] }, /valeurs doit être/], [{ valeurs: { evenements: [event()], plus: 1 } }, /valeurs doit être/],
    [{ valeurs: { evenements: 'x' } }, /1 à 200/], [{ valeurs: { evenements: ['x'] } }, /evenements\[0\] doit être un objet/], [{ valeurs: { evenements: [null] } }, /evenements\[0\] doit être un objet/],
  ];
  for (const [patch, pattern] of bad) assert.throws(() => readDemand({ ...demand(), ...patch }), refused(pattern), JSON.stringify(patch).slice(0, 60));
  for (const patch of [{ titre: '' }, { titre: '  ' }, { titre: 'T'.repeat(201) }, { titre: 3 }, { agenda: '' }, { agenda: 'A'.repeat(121) }, { lieu: '' }, { lieu: 'L'.repeat(201) },
    { note: '' }, { note: 'N'.repeat(2001) }, { note: 5 }]) {
    assert.throws(() => readDemand(one(patch)), refused(/doit être un texte de 1 à/), JSON.stringify(patch).slice(0, 40));
  }
  assert.throws(() => readDemand(one({ couleur: 'rouge' })), refused(/couleur n'est pas une clé de l'événement/), 'une clé que le contrat ne nomme pas : un avenant d\'abord');
  assert.throws(() => readDemand(null), code(ERR.REFUSE));
  const edge = readDemand(one({ titre: 'T'.repeat(200), agenda: 'A'.repeat(120), lieu: 'L'.repeat(200), note: 'N'.repeat(2000) }));
  assert.equal(edge.valeurs.evenements[0].note.length, 2000, 'aux limites, ça passe');
});

// ---------- la réponse ----------

test('contrats 5.4 point 30 : la réponse — un élément par événement, des index qui sont ceux de la demande ; ce qui n\'a pas de réponse est dit refusé, jamais deviné créé', () => {
  const gap = 'sans réponse';
  assert.deepEqual(readAnswer({ crees: [{ index: 0, id: 12, agenda: 'Équipe' }, { index: 2, id: 'ev-3' }], refuses: [{ index: 1, code: 'GFS_ACCES', raison: 'Agenda en lecture seule.' }] }, 3, gap),
    { crees: [{ index: 0, id: '12', agenda: 'Équipe' }, { index: 2, id: 'ev-3' }], refuses: [{ index: 1, code: 'GFS_ACCES', raison: 'Agenda en lecture seule.' }] });
  assert.deepEqual(readAnswer({ crees: [{ index: 0, id: '1' }] }, 3, gap), { crees: [{ index: 0, id: '1' }],
    refuses: [{ index: 1, code: ERR.ECHEC, raison: gap }, { index: 2, code: ERR.ECHEC, raison: gap }] }, 'les index sans réponse sont dits refusés (GFS_ECHEC)');
  assert.deepEqual(readAnswer({}, 2, gap).refuses.map(item => item.index), [0, 1], 'une réponse vide : tous sans réponse');
  assert.equal(readAnswer({ refuses: [{ index: 0, code: 'oups', raison: 'x'.repeat(400) }] }, 1, gap).refuses[0].code, ERR.ECHEC, 'un code qui n\'est pas de GFS devient GFS_ECHEC');
  assert.equal(readAnswer({ refuses: [{ index: 0, code: 'GFS_ACCES', raison: 'x'.repeat(400) }] }, 1, gap).refuses[0].raison.length, 300, 'la raison est bornée à 300 signes');
  const bad = [null, 'oui', [], { crees: 'x' }, { refuses: {} }, { crees: [null] }, { crees: [{ index: 3, id: '1' }] }, { crees: [{ index: -1, id: '1' }] }, { crees: [{ index: 1.5, id: '1' }] },
    { crees: [{ index: '0', id: '1' }] }, { crees: [{ index: 0 }] }, { crees: [{ index: 0, id: '' }] }, { crees: [{ index: 0, id: 'x'.repeat(65) }] }, { crees: [{ index: 0, id: true }] },
    { crees: [{ index: 0, id: '1', agenda: '' }] }, { crees: [{ index: 0, id: '1', agenda: 'A'.repeat(121) }] },
    { crees: [{ index: 0, id: '1' }, { index: 0, id: '2' }] }, { crees: [{ index: 0, id: '1' }], refuses: [{ index: 0, code: 'GFS_ACCES', raison: 'x' }] },
    { refuses: [{ index: 0, code: 'GFS_ACCES' }] }, { refuses: [{ index: 0, code: 'GFS_ACCES', raison: '  ' }] },
    { crees: [{ index: 0, id: '1' }, { index: 1, id: '2' }, { index: 2, id: '3' }, { index: 0, id: '4' }] }];
  for (const answer of bad) assert.equal(readAnswer(answer, 3, gap), null, JSON.stringify(answer));
});

// ---------- les déclarations ----------

test('contrats 2.7 point 9 : `actions.demander` et `actions.accepte` sont validés ; une action hors liste, un doublon, soi-même sont refusés', () => {
  const asks = patch => validateManifest({ ...asker(), actions: { ...asker().actions, demander: patch } });
  const accepts = patch => validateManifest({ ...receiver(), actions: { ...receiver().actions, accepte: patch } });
  assert.equal(validateManifest(asker()).ok, true);
  assert.equal(validateManifest(receiver()).ok, true);
  assert.deepEqual(demandAsked(asker(), 'calendrier'), ['evenement.creer']);
  assert.deepEqual(demandAsked(asker(), 'publipostage'), [], 'une app qu\'elle ne nomme pas : rien');
  assert.deepEqual(demandAsked(board(), 'calendrier'), ['evenement.creer'], 'Board+ le déclare elle-même depuis la 0.29.2 (consigne 028) : GFS a recopié son `gfs.json`');
  assert.deepEqual(demandAsked({ ...board(), actions: { ...board().actions, demander: undefined } }, 'calendrier'), [], 'sans la ligne, rien');
  assert.deepEqual(demandAccepted(receiver()), ['evenement.creer']);
  assert.deepEqual(demandAccepted(calendrier()), ['evenement.creer'], 'Calendar+ le déclare elle-même depuis la 0.92.0 (consigne 028)');
  assert.deepEqual(demandAccepted({ ...calendrier(), actions: { ...calendrier().actions, accepte: undefined } }), [], 'sans la ligne, rien');
  assert.equal(asks('calendrier').errors.join(), 'actions.demander : liste attendue');
  assert.match(asks([{ actions: ['evenement.creer'] }]).errors.join(), /actions\.demander\[\] : \{ app, actions \} attendu/);
  assert.match(asks([{ app: 'board', actions: ['evenement.creer'] }]).errors.join(), /à elle-même/);
  assert.match(asks([{ app: 'calendrier', actions: ['evenement.creer'] }, { app: 'calendrier', actions: ['evenement.creer'] }]).errors.join(), /app déjà déclarée/);
  assert.match(asks([{ app: 'calendrier' }]).errors.join(), /actions\.demander calendrier : liste non vide attendue/);
  assert.match(asks([{ app: 'calendrier', actions: [] }]).errors.join(), /actions\.demander calendrier : liste non vide attendue/);
  assert.match(asks([{ app: 'calendrier', actions: ['evenement.supprimer'] }]).errors.join(), /action « evenement\.supprimer » inconnue/);
  assert.match(asks([{ app: 'calendrier', actions: ['evenement.creer', 'evenement.creer'] }]).errors.join(), /action evenement\.creer déjà déclarée/);
  assert.equal(accepts('x').errors.join(), 'actions.accepte : liste attendue');
  assert.match(accepts([{}]).errors.join(), /actions\.accepte\[\] : \{ action \} attendu/);
  assert.match(accepts([{ action: 'agenda.vider' }]).errors.join(), /action « agenda\.vider » inconnue/);
  assert.match(accepts([{ action: 'evenement.creer' }, { action: 'evenement.creer' }]).errors.join(), /action evenement\.creer déjà déclarée/);
});

// ---------- l'appel ----------

test('contrats 5.4 point 30 : une demande — le second cadre démarre caché, reçoit `demande` tel que le contrat le dit, GFS rend la réponse lue', async () => {
  const { call, log, fabrication } = setup();
  const reply = await call(demand());
  assert.deepEqual(reply, { crees: [{ index: 0, id: '100', agenda: 'Mon agenda' }, { index: 1, id: '101', agenda: 'Mon agenda' }], refuses: [] });
  assert.deepEqual(log.calls, [{ de: { app: 'board' }, action: 'evenement.creer', valeurs: demand().valeurs }], '`de` dit qui demande, les valeurs sont celles que la personne a vues dans Board+');
  assert.equal(log.contexts, 1, 'le cadre a eu son contexte avant l\'appel');
  assert.deepEqual(log.second.map(entry => entry[0]), ['set'], 'le routeur reconnaît le second cadre');
  assert.deepEqual(log.says, [t('dem.status', { name: t('dem.what.evenement.creer', { n: 2 }), app: 'Calendar+' }), ''], 'la ligne d\'état dit ce qui se passe, puis s\'efface');
  assert.equal(log.says[0], 'Calendar+ : ajout de 2 événements…');
  assert.equal(log.asked.length, 0, 'GFS ne repose pas la question : le geste est celui que la personne vient de faire dans l\'app qui demande');
  fabrication.callerGone();
});

test('contrats 5.4 point 30 : un événement refusé n\'empêche pas les autres ; le code et la raison de l\'app qui reçoit arrivent à celle qui demande', async () => {
  const { call, fabrication } = setup({ answer: async () => ({ crees: [{ index: 0, id: '7', agenda: 'Équipe' }], refuses: [{ index: 1, code: 'GFS_ACCES', raison: 'L\'agenda « Direction » est en lecture seule.' }] }) });
  assert.deepEqual(await call(demand()), { crees: [{ index: 0, id: '7', agenda: 'Équipe' }], refuses: [{ index: 1, code: 'GFS_ACCES', raison: 'L\'agenda « Direction » est en lecture seule.' }] });
  fabrication.callerGone();
});

test('contrats 5.4 point 30 : qui peut demander — la forme, soi-même, une app connue, l\'app active, les deux déclarations', async () => {
  const s = setup();
  await assert.rejects(s.call(demand({ action: 'autre' })), code(ERR.REFUSE));
  await assert.rejects(s.call(demand({ app: 'board' })), refused(/à elle-même/));
  await assert.rejects(s.call(demand({ app: 'inconnue' })), code(ERR.INTROUVABLE));
  await assert.rejects(s.call(demand(), { id: 'board', manifest: asker(), policy: policyOf(asker()) }), code(ERR.INACTIF), 'une app qui n\'est pas l\'active');
  assert.equal(s.log.opened.length, 0, 'aucun refus n\'a démarré un cadre');
  // l'app qui demande ne déclare pas la demande : Board+ telle que GFS la copie aujourd'hui
  const barer = { ...board(), actions: { ...board().actions, demander: undefined } };
  const bare = { id: 'board', manifest: barer, policy: policyOf(barer) };
  const silent = setup({ caller: bare });
  await assert.rejects(silent.call(demand()), refused(/actions\.demander de l'app « board » pour l'app « calendrier »/));
  // l'app qui demande en nomme une autre
  const other = { ...asker(), actions: { ...asker().actions, demander: [{ app: 'publipostage', actions: ['evenement.creer'] }] } };
  const wrongTarget = setup({ caller: { id: 'board', manifest: other, policy: policyOf(other) } });
  await assert.rejects(wrongTarget.call(demand()), refused(/actions\.demander/));
  // l'app visée ne dit pas qu'elle sait
  const dumb = setup({ target: { ...calendrier(), actions: { ...calendrier().actions, accepte: undefined } } });
  await assert.rejects(dumb.call(demand()), refused(/ne déclare pas l'action evenement\.creer dans actions\.accepte/));
  assert.equal(dumb.log.opened.length, 0, 'et rien ne démarre : un bouton sans réponse serait pire qu\'un bouton grisé');
  // un `fabriquer` d'une app n'ouvre pas la porte de `demander`
  const fab = { ...asker(), actions: { ...asker().actions, demander: undefined, fabriquer: [{ app: 'calendrier', formats: ['png'] }] } };
  await assert.rejects(setup({ caller: { id: 'board', manifest: fab, policy: policyOf(fab) } }).call(demand()), refused(/actions\.demander/));
});

test('une app non installée : la fenêtre des apps s\'ouvre, l\'appel attend ; débloquée il écrit, sinon GFS_ANNULE avec la raison du grisé', async () => {
  const unlocking = setup({ lock: { text: 'Installez Calendar+', focus: 'calendrier', unlocks: true } });
  assert.deepEqual((await unlocking.call(demand())).refuses, []);
  unlocking.fabrication.callerGone();
  const refusing = setup({ lock: { text: 'Installez Calendar+', focus: 'calendrier' } });
  await assert.rejects(refusing.call(demand()), error => error.code === ERR.ANNULE && error.message === 'Installez Calendar+');
  assert.equal(refusing.log.opened.length, 0, 'rien n\'a démarré');
});

test('l\'erreur de l\'app qui reçoit repart à l\'app qui demande avec son code ; un code qui n\'est pas de GFS devient GFS_ECHEC', async () => {
  for (const [thrown, expected] of [['GFS_INTROUVABLE', 'GFS_INTROUVABLE'], ['GFS_ACCES', 'GFS_ACCES'], ['GFS_INCONNU', 'GFS_INCONNU'], ['oups', ERR.ECHEC], [undefined, ERR.ECHEC]]) {
    const { call, fabrication } = setup({ answer: async () => { throw Object.assign(new Error('Aucun agenda par défaut'), { code: thrown }); } });
    await assert.rejects(call(demand()), error => error.code === expected && error.message === 'Aucun agenda par défaut', String(thrown));
    fabrication.callerGone();
  }
});

test('contrats 5.4 point 30 : une réponse mal formée n\'est jamais rendue telle quelle (GFS_ECHEC) : rien ne dit alors ce qui a été écrit', async () => {
  for (const reply of [null, 'oui', [], { crees: [{ index: 9, id: '1' }] }, { crees: [{ index: 0 }] }, { crees: [{ index: 0, id: '1' }], refuses: [{ index: 0, code: 'GFS_ACCES', raison: 'x' }] }]) {
    const { call, fabrication } = setup({ answer: async () => reply });
    await assert.rejects(call(demand()), error => error.code === ERR.ECHEC && /Calendar\+ a répondu d’une façon que .* ne comprend pas/.test(error.message), JSON.stringify(reply));
    fabrication.callerGone();
  }
  const partial = setup({ answer: async () => ({ crees: [{ index: 0, id: '5' }] }) });
  const reply = await partial.call(demand());
  assert.deepEqual(reply.refuses, [{ index: 1, code: ERR.ECHEC, raison: 'Calendar+ n’a rien répondu pour cet élément.' }], 'l\'événement sans réponse est dit refusé');
  partial.fabrication.callerGone();
});

// ---------- le second cadre, le temps, les tables ----------

test('le même cadre caché sert `fabriquer` et `demander` d\'une même app : une deuxième demande ne la redémarre pas ; passé 30 s, son cadre est détruit', async () => {
  const { call, log } = setup();
  await call(demand());
  await call(demand({ valeurs: { evenements: [event()] } }));
  assert.equal(log.opened.length, 1, 'un seul cadre pour deux demandes');
  assert.equal(log.contexts, 1);
  await wait(TIMING.idle + 15);
  assert.equal(log.closed, 1);
  await call(demand());
  assert.equal(log.opened.length, 2, 'après la destruction, une demande redémarre l\'app');
});

test('une demande à la fois, dans l\'ordre d\'arrivée', async () => {
  const order = [];
  const { call, fabrication } = setup({ answer: async args => { const name = args.valeurs.evenements[0].titre; order.push(`début ${name}`); await wait(8); order.push(`fin ${name}`); return created(args); } });
  const named = titre => demand({ valeurs: { evenements: [event({ titre })] } });
  await Promise.all([call(named('a')), call(named('b')), call(named('c'))]);
  assert.deepEqual(order, ['début a', 'fin a', 'début b', 'fin b', 'début c', 'fin c']);
  fabrication.callerGone();
});

test('l\'app qui demande part pendant l\'attente : la demande est abandonnée, le cadre détruit aussitôt, la suivante rejetée (GFS_INACTIF)', async () => {
  const { call, log, fabrication, state } = setup({ answer: () => new Promise(() => {}) });
  const first = call(demand());
  const second = call(demand());
  await wait(10);
  assert.equal(log.calls.length, 1, 'la première a été envoyée, la seconde attend son tour');
  state.session = null;
  fabrication.callerGone();
  await assert.rejects(first, code(ERR.INACTIF));
  await assert.rejects(second, code(ERR.INACTIF));
  assert.equal(log.closed, 1);
  assert.equal(log.calls.length, 1, 'la seconde n\'a jamais été envoyée');
});

test('contrats 5.4 point 30 : les délais — l\'app qui ne démarre pas, et celle qui ne répond pas, sont dites en échec avec les mots de la demande', async () => {
  const mute = setup({ served: false });
  await assert.rejects(mute.call(demand()), error => error.code === ERR.ECHEC && error.message === 'Calendar+ ne s’est pas ouverte pour recevoir cette demande.');
  assert.equal(mute.log.closed, 1, 'une app qui n\'a pas démarré n\'est pas gardée');
  assert.equal(mute.log.calls.length, 0);
  const slow = setup({ answer: () => new Promise(() => {}) });
  await assert.rejects(slow.call(demand()), error => error.code === ERR.ECHEC && error.message === 'Calendar+ n’a pas répondu à temps.');
  assert.equal(slow.log.closed, 1, 'une app qui ne répond pas n\'est pas gardée');
  const giveUp = setup({ served: false });
  const pending = giveUp.call(demand());
  await wait(5);
  giveUp.log.opened[0].parts.onStatus('timeout', giveUp.log.opened[0]);
  await assert.rejects(pending, error => error.code === ERR.ECHEC && /pour recevoir cette demande/.test(error.message), 'son abandon est dit avec les mots de la demande, pas ceux d\'un fichier');
});

test('contrats 5.4 point 30 : une app cachée ne crée pas de table à l\'insu de la personne — la fenêtre dit la demande ; refusée : GFS_ANNULE, rien n\'est écrit', async () => {
  const run = agree => {
    const s = setup({ agree, answer: async () => {
      const session = s.log.opened[0];
      return (await session.parts.agreeTables(session, ['Calendrier_Events', 'Calendrier_Agendas'])) ? created(demand()) : { crees: [], refuses: [] };
    } });
    return s;
  };
  const yes = run(true);
  assert.deepEqual((await yes.call(demand())).refuses, [], 'acceptée : la demande va au bout');
  assert.equal(yes.log.asked.length, 1);
  const options = yes.log.asked[0];
  assert.deepEqual(options, tablesQuestion({ t, app: 'Calendar+', name: 'ajout de 2 événements', caller: 'Board+', tables: ['Calendrier_Events', 'Calendrier_Agendas'], kind: 'dem' }));
  assert.equal(options.title, 'Créer des tables pour recevoir cette demande ?');
  assert.match(options.message, /^Calendar\+, ouverte en arrière-plan à la demande de Board\+ \(ajout de 2 événements\), veut créer des tables dans ce document :$/);
  assert.equal(options.safeFirst, true, 'le clavier commence sur « Refuser »');
  yes.fabrication.callerGone();
  const no = run(false);
  await assert.rejects(no.call(demand()), error => error.code === ERR.ANNULE && error.message === 'La création de tables a été refusée : rien n’est écrit.');
  no.fabrication.callerGone();
});

test('les textes de la demande existent en français et en anglais, avec le même jeu de clés', () => {
  const en = createI18n('en').t;
  for (const key of ['dem.status', 'dem.what.evenement.creer', 'dem.tables.title', 'dem.tables.text', 'dem.tables.note', 'dem.err.noStart', 'dem.err.declined', 'dem.err.badAnswer', 'dem.err.unanswered']) {
    assert.notEqual(t(key, { app: 'A', name: 'x', n: 2, caller: 'B' }), key, `fr ${key}`);
    assert.notEqual(en(key, { app: 'A', name: 'x', n: 2, caller: 'B' }), key, `en ${key}`);
  }
  assert.equal(en('dem.what.evenement.creer', { n: 1 }), 'adding 1 event');
  assert.equal(t('dem.what.evenement.creer', { n: 1 }), 'ajout de 1 événement');
});
