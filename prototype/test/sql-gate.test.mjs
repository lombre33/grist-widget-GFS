// La mémoire des lectures SQL refusées (js/broker/sql-gate.js ; faits vérifiés 173) : le premier refus du serveur ferme la lecture légère de la page, et l'onglet s'en souvient un temps.
// Relevé du porteur sur la DINUM : deux comptes de lignes refusés par Grist (403, en-têtes CORS lus), puis la lecture de la structure et celle du poids refusées par le pare-feu (403 sans
// en-tête CORS : une erreur de réseau pour la page). Chaque requête refusée s'écrit dans la console, et GFS les refaisait à chaque affichage de l'explorateur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSqlGate, reasonOf, SqlClosedError, GATE_PREFIX, HOLD_MS } from '../js/broker/sql-gate.js';
import { createLightReader } from '../js/explorer/explorer-sql.js';
import { countRows } from '../js/apps/row-count.js';
import { TransferError } from '../js/broker/transfer.js';
import { keyStore } from '../js/shell/stored-choice.js';

const DOC = 'mcXUUuqh7qz1';
const KEY = `${GATE_PREFIX}${DOC}`;
const refused = () => new TransferError('http', 'Grist a refusé', 403);
const silent = () => new TransferError('network', 'NetworkError when attempting to fetch resource.');

// Un onglet de doublure : `values` ce qu'il garde.
function tab({ values = {}, refuse = false } = {}) {
  const win = { sessionStorage: {
    getItem: key => { if (refuse) throw new Error('stockage refusé'); return key in values ? values[key] : null; },
    setItem: (key, value) => { if (refuse) throw new Error('stockage refusé'); values[key] = value; },
    removeItem: key => { if (refuse) throw new Error('stockage refusé'); delete values[key]; },
  } };
  return { values, store: key => keyStore(win, key, 'sessionStorage') };
}
// Un serveur de doublure : rend les lignes, ou lève ce que `fail` désigne ; `calls` : les requêtes parties.
function server(fail = null) {
  const calls = [];
  const tokens = []; // `true` : la requête est partie avec le jeton qui peut écrire
  return { calls, tokens, sql: async (statement, writable = false) => { calls.push(statement); tokens.push(writable); const error = fail ? fail(writable) : null; if (error) throw error; return [{ n: 1 }]; } };
}
// Un document à règles d'accès, lu par son propriétaire : Grist refuse le jeton en lecture seule (403 lisible) et sert celui qui peut écrire (faits vérifiés 43).
const ownerOfRuledDocument = () => server(writable => (writable ? null : refused()));
const gateOver = (remote, { browser = tab(), now = () => 1000, docId = async () => DOC } = {}) => createSqlGate({ sql: remote.sql, docId, store: browser.store, now });

test('reasonOf : le refus de Grist, l\'erreur de réseau (le pare-feu sans en-tête CORS), la lecture coupée et le reste', () => {
  assert.equal(reasonOf(new TransferError('http', 'refusé', 403)), 'denied');
  assert.equal(reasonOf(new TransferError('http', 'refusé', 401)), 'denied');
  assert.equal(reasonOf(new TransferError('http', 'a slow statement resulted in a database interrupt', 400)), 'slow');
  assert.equal(reasonOf(new TransferError('http', 'erreur', 500)), 'failed');
  assert.equal(reasonOf(silent()), 'network');
  for (const kind of ['timeout', 'token', 'answer', 'frame']) assert.equal(reasonOf(new TransferError(kind, 'x')), 'failed', kind);
  assert.equal(reasonOf(new Error('autre')), 'failed');
  assert.equal(reasonOf(null), 'failed');
});

test('un refus du jeton qui peut écrire (l\'éditeur, le lecteur) ferme la lecture : plus aucune requête ne part, la lecture lève SqlClosedError', async () => {
  const remote = server(refused);
  const gate = gateOver(remote);
  await assert.rejects(gate.read('SELECT 1'), error => error.status === 403, 'le premier refus est celui du serveur');
  assert.equal(gate.isClosed(), true);
  for (let i = 0; i < 3; i++) await assert.rejects(gate.read('SELECT 2'), error => error instanceof SqlClosedError && error.reason === 'denied');
  assert.deepEqual(remote.tokens, [false, true], 'deux requêtes refusées dans la console (le jeton prudent, puis celui qui peut écrire), pas une par lecture');
});

test('denied() : vrai après un refus de Grist (cette page ou une page de l\'onglet), faux après une erreur de réseau, un refus périmé ou sans rien lu', async () => {
  const browser = tab();
  const first = gateOver(server(refused), { browser });
  assert.equal(await first.denied(), false, 'rien n\'a encore été refusé');
  await assert.rejects(first.read('SELECT 1'));
  assert.equal(await first.denied(), true, 'le refus de cette page');
  const reloaded = gateOver(server(), { browser, now: () => 1000 + 60 * 1000 });
  assert.equal(await reloaded.denied(), true, 'la page rechargée sait le refus sans envoyer une requête');
  const later = gateOver(server(), { browser, now: () => 1000 + HOLD_MS.denied + 1 });
  assert.equal(await later.denied(), false, 'le refus a passé ses 30 minutes');
  const silenced = gateOver(server(silent));
  await assert.rejects(silenced.read('SELECT 1'));
  assert.equal(await silenced.denied(), false, 'une erreur de réseau n\'est pas un refus de droits : le jeton qui peut écrire n\'y changerait rien');
});

test('une erreur de réseau (le pare-feu) ferme aussi la lecture ; une lecture coupée par Grist (400) ne ferme rien', async () => {
  const blocked = server(silent);
  const gate = gateOver(blocked);
  await assert.rejects(gate.read('SELECT 1'));
  await assert.rejects(gate.read('SELECT 2'), error => error instanceof SqlClosedError && error.reason === 'network');
  assert.equal(blocked.calls.length, 1);
  const slow = server(() => new TransferError('http', 'a slow statement resulted in a database interrupt', 400));
  const open = gateOver(slow);
  await assert.rejects(open.read('SELECT 1'), error => error.status === 400);
  await assert.rejects(open.read('SELECT 2'), error => error.status === 400, 'la lecture suivante part : seule celle-ci était trop longue');
  assert.equal(slow.calls.length, 2);
  assert.equal(open.isClosed(), false);
});

test('une lecture qui réussit ne ferme rien ; la page garde sur l\'onglet que `/sql` passe (une note `ok`, sans rien d\'autre)', async () => {
  const remote = server();
  const browser = tab();
  const gate = gateOver(remote, { browser });
  assert.deepEqual(await gate.read('SELECT 1'), [{ n: 1 }]);
  assert.deepEqual(await gate.read('SELECT 2'), [{ n: 1 }]);
  assert.equal(remote.calls.length, 2);
  assert.equal(gate.isClosed(), false);
  assert.equal(gate.refused(), false);
  assert.deepEqual(browser.values, { [KEY]: 'ok:1000' });
});

test('le refus se garde sur l\'onglet : la page rechargée n\'envoie rien tant que la note est fraîche, puis réessaie et efface la note périmée', async () => {
  const browser = tab();
  const first = server(refused);
  await assert.rejects(gateOver(first, { browser }).read('SELECT 1'));
  assert.deepEqual(browser.values, { [KEY]: 'denied:1000' }, 'le motif et la date, rien d\'autre');
  const reload = server();
  const fresh = gateOver(reload, { browser, now: () => 1000 + HOLD_MS.denied - 1 });
  await assert.rejects(fresh.read('SELECT 1'), error => error instanceof SqlClosedError && error.reason === 'denied');
  assert.equal(reload.calls.length, 0, 'aucune requête : la console ne reçoit rien');
  const later = gateOver(reload, { browser, now: () => 1000 + HOLD_MS.denied });
  assert.deepEqual(await later.read('SELECT 1'), [{ n: 1 }], 'la note est périmée : le serveur est interrogé de nouveau');
  assert.equal(reload.calls.length, 1);
  assert.deepEqual(browser.values, { [KEY]: `ok:${1000 + HOLD_MS.denied}` }, 'la note périmée est effacée, remplacée par celle de la lecture qui a abouti');
});

test('l\'erreur de réseau ne se garde que moins longtemps que le refus de Grist ; le délai dépassé et le reste ne ferment que la page', async () => {
  assert.ok(HOLD_MS.network < HOLD_MS.denied);
  const browser = tab();
  await assert.rejects(gateOver(server(silent), { browser }).read('SELECT 1'));
  assert.deepEqual(browser.values, { [KEY]: 'network:1000' });
  const again = server();
  await assert.rejects(gateOver(again, { browser, now: () => 1000 + HOLD_MS.network - 1 }).read('SELECT 1'), SqlClosedError);
  assert.equal((await gateOver(again, { browser, now: () => 1000 + HOLD_MS.network }).read('SELECT 1')).length, 1);
  const timed = tab();
  const gate = gateOver(server(() => new TransferError('timeout', 'Le transfert est trop long.')), { browser: timed });
  await assert.rejects(gate.read('SELECT 1'));
  await assert.rejects(gate.read('SELECT 2'), SqlClosedError, 'la page ne réessaie pas');
  assert.deepEqual(timed.values, {}, 'mais l\'onglet ne retient pas un serveur lent');
});

test('sans stockage, sans identifiant de document ou avec une note illisible : la mémoire ne vaut que pour la page, rien ne lève', async () => {
  for (const options of [{ browser: tab({ refuse: true }) }, { docId: async () => null }, { docId: async () => { throw new Error('Grist tarde'); } },
    { browser: tab({ values: { [KEY]: 'denied:pas-une-date' } }) }, { browser: tab({ values: { [KEY]: 'dehors:1000' } }) }]) {
    const remote = server(refused);
    const gate = gateOver(remote, options);
    await assert.rejects(gate.read('SELECT 1'), error => error.status === 403);
    await assert.rejects(gate.read('SELECT 2'), SqlClosedError);
    assert.equal(remote.calls.length, 2, 'les deux jetons, une fois chacun');
  }
  const none = createSqlGate({ sql: server(refused).sql, docId: async () => DOC });
  await assert.rejects(none.read('SELECT 1'));
  await assert.rejects(none.read('SELECT 2'), SqlClosedError, 'sans magasin du tout');
});

test('des lectures lancées ensemble attendent la même note d\'avant ; une note venue d\'un autre document ne ferme rien', async () => {
  const browser = tab({ values: { [`${GATE_PREFIX}AUTREDOC`]: 'denied:1000' } });
  const remote = server();
  const gate = gateOver(remote, { browser });
  await Promise.all([gate.read('SELECT 1'), gate.read('SELECT 2'), gate.read('SELECT 3')]);
  assert.equal(remote.calls.length, 3);
  const closed = tab({ values: { [KEY]: 'denied:1000' } });
  const none = server();
  const together = gateOver(none, { browser: closed });
  const results = await Promise.allSettled([together.read('SELECT 1'), together.read('SELECT 2')]);
  assert.deepEqual(results.map(result => result.reason instanceof SqlClosedError), [true, true]);
  assert.equal(none.calls.length, 0);
});

test('les deux lectures légères partagent la mémoire : un compte de lignes refusé éteint la lecture des fichiers sans une requête de plus', async () => {
  const remote = server(refused);
  const gate = gateOver(remote);
  const doc = { fetchTable: async () => ({ id: [1, 2, 3] }) };
  assert.equal(await countRows('Publipostage_PreferencesModeles', { sql: statement => gate.read(statement), doc }), 3, 'la table entière, comme avant');
  assert.equal(await countRows('Publipostage_TemplatePreferences', { sql: statement => gate.read(statement), doc }), 3);
  const warned = [];
  const reader = createLightReader({ sql: statement => gate.read(statement), warn: error => warned.push(error) });
  assert.equal(await reader.prepare([{ table: 'Publipostage_Templates', wanted: ['Name'] }]), null, 'le plan ne part pas');
  assert.equal(reader.isActive(), false, 'la lecture légère est éteinte : l\'explorateur lit en entier');
  assert.equal(await reader.read('Publipostage_Templates', ['Name']), null);
  assert.equal(remote.calls.length, 2, 'deux requêtes refusées (les deux jetons) pour tout ce passage (avant : deux comptes, la structure, puis les mêmes à chaque affichage)');
  assert.equal(warned.length, 1, 'un seul avertissement dans la console');
  assert.ok(warned[0] instanceof SqlClosedError);
});

test('le propriétaire d\'un document à règles d\'accès : le refus du jeton prudent fait repartir la lecture avec celui qui peut écrire, une fois, et la page y reste', async () => {
  const remote = ownerOfRuledDocument();
  const browser = tab();
  const gate = gateOver(remote, { browser });
  assert.deepEqual(await gate.read('SELECT 1'), [{ n: 1 }], 'la lecture refusée repart et rend ses lignes');
  assert.deepEqual(await gate.read('SELECT 2'), [{ n: 1 }]);
  assert.deepEqual(await gate.read('SELECT 3'), [{ n: 1 }]);
  assert.deepEqual(remote.tokens, [false, true, true, true], 'un seul refus ; les lectures suivantes partent d\'emblée avec le jeton qui peut écrire');
  assert.equal(gate.isClosed(), false, 'rien n\'est fermé : la lecture légère sert');
  assert.equal(await gate.denied(), true, 'la surveillance du poids part, elle aussi, avec le jeton qui peut écrire');
  assert.deepEqual(browser.values, { [KEY]: 'writable:1000' }, 'l\'onglet ne retient que « jeton prudent refusé » et une date : jamais un jeton, une requête ou un nom');
});

test('la page rechargée dans l\'onglet part d\'emblée avec le jeton qui peut écrire : la console ne reçoit plus le refus ; la note périmée s\'efface et le jeton prudent revient', async () => {
  const browser = tab({ values: { [KEY]: 'writable:1000' } });
  const fresh = ownerOfRuledDocument();
  assert.equal((await gateOver(fresh, { browser, now: () => 1000 + 60 * 1000 }).read('SELECT 1')).length, 1);
  assert.deepEqual(fresh.tokens, [true], 'aucun refus');
  const stale = ownerOfRuledDocument();
  await gateOver(stale, { browser, now: () => 1000 + HOLD_MS.writable }).read('SELECT 1');
  assert.deepEqual(stale.tokens, [false, true], 'la note est périmée : le jeton prudent d\'abord (le document a pu changer de règles), puis le refus se retient de nouveau');
  assert.deepEqual(browser.values, { [KEY]: `writable:${1000 + HOLD_MS.writable}` });
});

test('des lectures lancées ensemble par une page qui n\'a rien vu passer : la première part seule, Grist la refuse UNE fois, puis toutes repartent avec le jeton qui peut écrire', async () => {
  const remote = ownerOfRuledDocument();
  const browser = tab();
  const gate = gateOver(remote, { browser });
  const results = await Promise.all([1, 2, 3, 4].map(n => gate.read(`SELECT ${n}`)));
  assert.deepEqual(results.map(rows => rows.length), [1, 1, 1, 1]);
  assert.equal(remote.tokens.filter(token => !token).length, 1, 'un seul refus du jeton prudent (relecture du 23/12 : un par table avant ce garde-fou)');
  assert.equal(remote.tokens.filter(Boolean).length, 4, 'quatre lectures abouties avec le jeton qui peut écrire');
  assert.equal(gate.isClosed(), false);
  assert.deepEqual(browser.values, { [KEY]: 'writable:1000' }, 'le jeton qui peut écrire est la seule note : « ok » ne la remplace pas');
});

test('le document à règles d\'accès lu en SQL : le compte de lignes et la lecture légère des fichiers servent avec le jeton qui peut écrire, sans fermer la lecture', async () => {
  const remote = server(writable => (writable ? null : refused()));
  const gate = gateOver(remote);
  const doc = { fetchTable: async () => { throw new Error('la table entière ne doit pas être lue'); } };
  assert.equal(await countRows('Publipostage_PreferencesModeles', { sql: statement => gate.read(statement), doc }), 1, 'le compte, en SQL');
  const warned = [];
  const reader = createLightReader({ sql: async statement => (/_grist_Tables_column/.test(statement) ? [{ tableId: 'Publipostage_Templates', colId: 'Name', type: 'Text' }] : gate.read(statement)),
    warn: error => warned.push(error) });
  await reader.prepare([{ table: 'Publipostage_Templates', wanted: ['Name'] }]);
  assert.equal(reader.isActive(), true, 'la lecture légère reste en service');
  assert.deepEqual(warned, [], 'aucun avertissement dans la console');
  assert.deepEqual(remote.tokens, [false, true, true], 'un seul refus pour toute la page : le compte, repris avec le jeton qui peut écrire, puis la lecture des lignes d\'emblée avec lui');
});

test('une page qui n\'a rien vu passer : un serveur qui refuse (Grist sans en-tête, pare-feu) ne reçoit qu\'UNE requête, les autres lectures ne partent pas', async () => {
  for (const [name, error, reason] of [['pare-feu', silent, 'network'], ['Grist refuse même le jeton qui peut écrire', refused, 'denied']]) {
    const remote = server(() => error());
    const gate = gateOver(remote);
    const outcomes = await Promise.allSettled([1, 2, 3, 4, 5].map(n => gate.read(`SELECT ${n}`)));
    assert.equal(outcomes.filter(each => each.status === 'rejected').length, 5, name);
    assert.equal(remote.calls.length, reason === 'denied' ? 2 : 1, `${name} : le refus (et, pour Grist, le même avec le jeton qui peut écrire), pas un par table`);
    assert.deepEqual(outcomes.slice(1).map(each => each.reason instanceof SqlClosedError && each.reason.reason), [reason, reason, reason, reason], name);
    assert.equal(gate.refused(), true, name);
  }
});

test('une page qui a vu passer une lecture (la sienne, ou une note `ok` / `writable` de l\'onglet) lance les lectures ensemble, sans attendre la première', async () => {
  for (const note of ['ok:1000', 'writable:1000']) {
    const remote = server(writable => (note.startsWith('writable') && !writable ? refused() : null));
    const gate = gateOver(remote, { browser: tab({ values: { [KEY]: note } }) });
    const pending = [1, 2, 3].map(n => gate.read(`SELECT ${n}`));
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    assert.equal(remote.calls.length, 3, `${note} : les trois sont parties avant qu'aucune n'ait fini`);
    await Promise.all(pending);
  }
});

test('la première lecture échoue sans que le serveur ait refusé (délai dépassé, jeton absent, cadre d\'envoi) : la page se ferme, ce n\'est pas un refus du serveur', async () => {
  for (const kind of ['timeout', 'token', 'frame', 'answer']) {
    const remote = server(() => new TransferError(kind, 'raté'));
    const gate = gateOver(remote);
    await assert.rejects(Promise.all([gate.read('SELECT 1'), gate.read('SELECT 2')]));
    assert.equal(gate.isClosed(), true, kind);
    assert.equal(gate.refused(), false, kind);
    assert.equal(remote.calls.length, 1, `${kind} : une seule requête, la seconde attend le sort de la première`);
  }
});

test('une lecture coupée par Grist (400) ne ferme rien et ne dit rien du refus : les lectures suivantes partent', async () => {
  let n = 0;
  const remote = server(() => (n++ === 0 ? new TransferError('http', 'trop longue', 400) : null));
  const gate = gateOver(remote);
  const outcomes = await Promise.allSettled([gate.read('SELECT 1'), gate.read('SELECT 2')]);
  assert.deepEqual(outcomes.map(each => each.status), ['rejected', 'fulfilled']);
  assert.equal(gate.isClosed(), false);
  assert.equal(gate.refused(), false);
});

test('refused() : vrai pour le refus de Grist et l\'erreur de réseau, d\'une page d\'avant de l\'onglet aussi ; faux sinon', async () => {
  for (const [note, expected] of [['denied:1000', true], ['network:1000', true], ['ok:1000', false], ['writable:1000', false]]) {
    const gate = gateOver(server(), { browser: tab({ values: { [KEY]: note } }) });
    await gate.read('SELECT 1').catch(() => {});
    assert.equal(gate.refused(), expected, note);
  }
});
