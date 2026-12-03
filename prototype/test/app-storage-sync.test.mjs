// Les choix de chaque app rangés dans le document (contrats 5.3, points 4 à 6) : ce que GFS lit au démarrage, ce qu'il écrit à chaque choix, et ce qui ne vaut que pour la page.
// Le rangement est un pied qui suit les règles du vrai (js/files/rangement.js : l'accord pour créer la table, rien sans l'adresse de la personne) ; la vraie table est
// mesurée dans un vrai Grist (labo/run-choix-par-personne.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AppStorage, memoryBackend, PREFIX } from '../js/broker/app-storage.js';
import { StorageSync } from '../js/broker/app-storage-sync.js';
import { TableDeclined } from '../js/files/own-table.js';
import { CHOICES_APP } from '../js/files/app-choices.js';

const ME = 'ana@exemple.fr';

// Le rangement : une table de lignes { id, User, App, File, Value }, des écritures qui s'y appliquent. `consent` : la personne accepte de créer la table.
function fakeRangement({ exists = true, identity = ME, rows = [], consent = true, fail = null } = {}) {
  const state = { exists, rows: rows.map((row, i) => ({ id: i + 1, ...row })), asked: 0, writes: [], reads: 0 };
  const data = () => Object.fromEntries(['id', 'User', 'App', 'File', 'Value'].map(column => [column, state.rows.map(row => row[column] ?? '')]));
  return {
    state,
    get known() { return state.exists; },
    async readChoiceRows() { state.reads += 1; return state.exists ? { data: data(), identity } : { data: null, identity: '' }; },
    async writeChoices(make) {
      if (fail) throw fail;
      if (!state.exists) {
        state.asked += 1;
        if (!consent) throw new TableDeclined('GFS_Filing');
        state.exists = true;
      }
      if (!identity) return false;
      const actions = make({ data: data(), tableId: 'GFS_Filing', identity });
      if (!actions.length) return false;
      state.writes.push(actions);
      for (const [kind, , row, values] of actions) {
        if (kind === 'AddRecord') state.rows.push({ id: state.rows.length + 1, ...values });
        else if (kind === 'UpdateRecord') Object.assign(state.rows.find(each => each.id === row), values);
        else if (kind === 'RemoveRecord') state.rows = state.rows.filter(each => each.id !== row);
      }
      return true;
    },
  };
}
const choiceRow = (File, values, User = ME) => ({ User, App: CHOICES_APP, File, Value: JSON.stringify(values) });
const valueOf = (rangement, File) => { const row = rangement.state.rows.find(each => each.App === CHOICES_APP && each.File === File && each.User === ME); return row && JSON.parse(row.Value); };
const legacyOf = entries => ({ list: prefix => Object.entries(entries).filter(([key]) => key.startsWith(prefix)) });
function make(options = {}) {
  const rangement = options.rangement || fakeRangement(options);
  const storage = new AppStorage({ backend: memoryBackend() });
  const warnings = [];
  const sync = new StorageSync({ storage, rangement, legacy: options.legacy ? legacyOf(options.legacy) : null, canWrite: options.canWrite || (() => true),
    isOwner: options.isOwner || (async () => true), warn: (text, error) => warnings.push([text, error && error.message]) });
  return { rangement, storage, sync, warnings };
}
// Un choix de l'app : en mémoire d'abord (le courtier), puis dans le document.
const choose = async ({ storage, sync }, app, key, value) => { storage.write(app, key, value); return sync.persist(app, key); };

test('au démarrage, la ligne de la personne remplit l\'espace de chaque app ; la ligne d\'une autre personne et d\'une autre app n\'y entre pas', async () => {
  const { storage, sync } = make({ rows: [choiceRow('calendrier', { cal_ui: '{"v":1}', theme: 'dark' }), choiceRow('form', { x: 'y' }, 'leo@exemple.fr'), { User: ME, App: 'gfs-shortcut', File: 's1', Value: '{}' }] });
  await sync.load();
  assert.deepEqual(storage.read('calendrier'), { cal_ui: '{"v":1}', theme: 'dark' });
  assert.deepEqual(storage.read('form'), {}, 'les choix de Léo ne sont pas ceux d\'Ana');
  assert.deepEqual(storage.read('gfs-shortcut'), {});
});

test('ce que le navigateur gardait sert de départ : lu, jamais écrit ; la ligne du document passe devant pour une app qui en a une', async () => {
  const { storage, sync, rangement } = make({ rows: [choiceRow('calendrier', { theme: 'light' })],
    legacy: { [`${PREFIX}calendrier.theme`]: 'dark', [`${PREFIX}calendrier.zoom`]: '120', [`${PREFIX}form.theme`]: 'blue', 'gfs.langue': 'en' } });
  await sync.load();
  assert.deepEqual(storage.read('calendrier'), { theme: 'light' }, 'la ligne du document passe devant : ni la clé qu\'elle n\'a pas, ni l\'ancienne valeur');
  assert.deepEqual(storage.read('form'), { theme: 'blue' }, 'sans ligne, le navigateur donne ce qu\'il avait');
  assert.deepEqual(storage.read('gfs.langue'), {}, 'les autres clés de GFS ne sont pas des choix d\'app');
  assert.equal(rangement.state.writes.length, 0, 'lire n\'écrit rien dans le document');
});

test('le premier choix d\'une app sans ligne écrit tout son espace (le départ du navigateur compris) ; les suivants, la seule clé, sur la ligne telle qu\'elle est', async () => {
  const ctx = make({ legacy: { [`${PREFIX}form.theme`]: 'blue', [`${PREFIX}form.zoom`]: '110' } });
  await ctx.sync.load();
  assert.equal(await choose(ctx, 'form', 'theme', 'dark'), true);
  assert.deepEqual(valueOf(ctx.rangement, 'form'), { theme: 'dark', zoom: '110' }, 'la ligne naît avec tout ce que la page avait');
  ctx.rangement.state.rows[0].Value = JSON.stringify({ theme: 'dark', zoom: '110', ailleurs: 'un autre onglet' });
  assert.equal(await choose(ctx, 'form', 'zoom', '130'), true);
  assert.deepEqual(valueOf(ctx.rangement, 'form'), { theme: 'dark', zoom: '130', ailleurs: 'un autre onglet' }, 'la clé écrite par l\'autre onglet est intacte');
  assert.equal(await choose(ctx, 'form', 'theme', null), true);
  assert.deepEqual(valueOf(ctx.rangement, 'form'), { zoom: '130', ailleurs: 'un autre onglet' });
});

test('un choix qui ne change rien au document y est déjà : `true` sans écriture', async () => {
  const ctx = make({ rows: [choiceRow('form', { theme: 'dark' })] });
  await ctx.sync.load();
  assert.equal(await choose(ctx, 'form', 'theme', 'dark'), true);
  assert.equal(ctx.rangement.state.writes.length, 0);
  assert.equal(await choose(ctx, 'form', 'inconnue', null), true, 'retirer une clé que le document n\'a pas : rien à faire, c\'est fait');
});

test('en lecture seule (le document ne s\'écrit pas) : rien n\'est lu ni écrit, le choix vaut pour la page', async () => {
  const ctx = make({ rows: [choiceRow('form', { theme: 'dark' })], canWrite: () => false, legacy: { [`${PREFIX}form.theme`]: 'blue' } });
  await ctx.sync.load();
  assert.deepEqual(ctx.storage.read('form'), { theme: 'blue' }, 'une personne qui ne peut pas être reconnue garde ce que le navigateur donnait');
  assert.equal(ctx.rangement.state.reads, 0);
  assert.equal(await choose(ctx, 'form', 'theme', 'green'), false);
  assert.deepEqual(ctx.storage.read('form'), { theme: 'green' }, 'la page relit ce qu\'elle vient d\'écrire');
  assert.equal(ctx.rangement.state.writes.length, 0);
});

test('une personne dont Grist n\'a pas dit l\'adresse : le choix vaut pour la page, rien n\'est écrit à la place de quelqu\'un', async () => {
  const ctx = make({ identity: '', rows: [choiceRow('form', { theme: 'dark' })] });
  await ctx.sync.load();
  assert.deepEqual(ctx.storage.read('form'), {}, 'sans adresse, la ligne de personne ne se lit pas');
  assert.equal(await choose(ctx, 'form', 'theme', 'green'), false);
  assert.equal(ctx.rangement.state.writes.length, 0);
});

test('sans table, un propriétaire est interrogé une fois : accord, la table naît et le choix y est ; refus, plus aucune question de la page', async () => {
  const yes = make({ exists: false });
  await yes.sync.load();
  assert.equal(await choose(yes, 'form', 'theme', 'dark'), true);
  assert.equal(yes.rangement.state.asked, 1);
  assert.equal(await choose(yes, 'form', 'zoom', '1'), true);
  assert.equal(yes.rangement.state.asked, 1, 'la table existe : plus de question');
  const no = make({ exists: false, consent: false });
  await no.sync.load();
  assert.equal(await choose(no, 'form', 'theme', 'dark'), false);
  assert.equal(await choose(no, 'form', 'zoom', '1'), false);
  assert.equal(no.rangement.state.asked, 1, 'refusée, la table n\'est plus demandée avant le rechargement');
  assert.deepEqual(no.storage.read('form'), { theme: 'dark', zoom: '1' }, 'le choix vaut pour la page');
});

test('sans table, une personne qui n\'est pas propriétaire n\'est pas interrogée : elle ne pourrait pas la créer, le choix vaut pour la page', async () => {
  for (const owner of [false, null]) {
    const ctx = make({ exists: false, isOwner: async () => owner });
    await ctx.sync.load();
    assert.equal(await choose(ctx, 'form', 'theme', 'dark'), false);
    assert.equal(ctx.rangement.state.asked, 0);
  }
});

test('Grist refuse l\'écriture : `false`, une phrase en console, et le choix refusé repart avec le suivant', async () => {
  const failing = fakeRangement({ rows: [choiceRow('form', { a: '1' })] });
  const ctx = make({ rangement: failing });
  await ctx.sync.load();
  const original = failing.writeChoices.bind(failing);
  failing.writeChoices = () => Promise.reject(new Error('Grist refuse : droits'));
  assert.equal(await choose(ctx, 'form', 'b', '2'), false);
  assert.equal(ctx.warnings.length, 1);
  assert.match(ctx.warnings[0][0], /choix de form n’ont pas pu être écrits/);
  failing.writeChoices = original;
  assert.equal(await choose(ctx, 'form', 'c', '3'), true);
  assert.deepEqual(valueOf(failing, 'form'), { a: '1', b: '2', c: '3' }, 'le choix refusé n\'est pas perdu : il part avec le suivant');
});

test('des choix qui se suivent vite partent dans l\'ordre, sans se marcher dessus', async () => {
  const ctx = make({ rows: [choiceRow('form', { a: '0' })] });
  await ctx.sync.load();
  const results = await Promise.all([choose(ctx, 'form', 'a', '1'), choose(ctx, 'form', 'b', '2'), choose(ctx, 'form', 'a', '3'), choose(ctx, 'calendrier', 'k', 'v')]);
  assert.deepEqual(results, [true, true, true, true]);
  assert.deepEqual(valueOf(ctx.rangement, 'form'), { a: '3', b: '2' }, 'la dernière valeur d\'une clé l\'emporte');
  assert.deepEqual(valueOf(ctx.rangement, 'calendrier'), { k: 'v' }, 'chaque app a sa ligne');
});

test('une lecture qui échoue ne casse rien : une phrase en console, l\'espace reste ce que le navigateur donnait, et la lecture n\'est pas refaite', async () => {
  const rangement = fakeRangement();
  rangement.readChoiceRows = async () => { throw new Error('table illisible'); };
  const ctx = make({ rangement, legacy: { [`${PREFIX}form.theme`]: 'blue' } });
  await ctx.sync.load();
  await ctx.sync.load();
  assert.deepEqual(ctx.storage.read('form'), { theme: 'blue' });
  assert.equal(ctx.warnings.length, 1);
  assert.match(ctx.warnings[0][0], /n’ont pas pu être lus/);
});

test('une clé du document hors règle n\'est pas reprise (une phrase en console), et le reste l\'est', async () => {
  const { storage, sync, warnings } = make({ rows: [choiceRow('form', { 'pas valable': 'x', bon: 'y' })] });
  await sync.load();
  assert.deepEqual(storage.read('form'), { bon: 'y' });
  assert.equal(warnings.length, 1);
  assert.match(warnings[0][0], /n’est pas repris \(GFS_REFUSE\)/);
});
