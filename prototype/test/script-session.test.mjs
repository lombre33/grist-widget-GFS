// Le script de l'éditeur et le fichier qu'il est (console, lot 3 du 23/12 ; js/console/script-session.js). La règle : aucun texte tapé ne se perd. Enregistrer ne
// se fait jamais tout seul ; ouvrir un autre script, ou en créer un, alors que le texte n'est gardé dans aucun fichier, demande d'abord de l'enregistrer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ScriptSession } from '../js/console/script-session.js';
import { TableDeclined, ScriptTooLong, ScriptReadOnly } from '../js/console/script-store.js';

// Une table de scripts en mémoire, avec la forme de ScriptStore.
function memoryStore() {
  const rows = [];
  const calls = { created: [], saved: [] };
  return { rows, calls,
    list: async () => rows.map(each => ({ ...each })),
    read: async row => rows.find(each => String(each.row) === String(row)) || null,
    freeName: async base => (rows.some(each => each.name === base) ? `${base} (2)` : base),
    create: async (name, code) => {
      if (store.declined) throw new TableDeclined('GFS_Scripts');
      if (code.length > 50) throw new ScriptTooLong(code.length);
      const row = rows.length + 1;
      rows.push({ row, name, code });
      calls.created.push([name, code]);
      return row;
    },
    save: async (row, code) => {
      if (store.readOnly && store.readOnly.has(row)) throw new ScriptReadOnly(row);
      const found = rows.find(each => each.row === row);
      calls.saved.push([row, code]);
      if (!found) return false;
      found.code = code;
      return true;
    } };
}
let store;

// La session et tout ce qu'elle demande à la console, avec ce qu'on a vu passer.
function setup({ answers = [], names = [], blocked = null, access = true, kept = null } = {}) {
  store = memoryStore();
  const log = { notices: [], asked: [], named: [], painted: [], placed: [], shown: 0, refreshed: 0, stored: kept };
  let text = '';
  const keep = { read: () => log.stored, write: value => { log.stored = value; return true; } };
  const session = new ScriptSession({ store, t: key => key, code: () => text, setCode: value => { text = value; },
    paint: state => log.painted.push(state), ask: async opts => { log.asked.push(opts); return answers.length ? answers.shift() : true; },
    name: async opts => { log.named.push(opts); return names.length ? names.shift() : null; }, notice: value => log.notices.push(value),
    writeBlock: () => blocked, fullAccess: () => access, place: async row => { log.placed.push(row); }, refresh: async () => { log.refreshed += 1; },
    show: () => { log.shown += 1; }, keep });
  return { session, log, type: value => { text = value; }, get text() { return text; }, store };
}

test('un brouillon sans nom : « Enregistrer » demande un nom libre, écrit le fichier et le garde comme celui de l\'éditeur', async () => {
  const s = setup({ names: ['Totaux'] });
  s.type('print(1)');
  assert.equal(s.session.dirty(), true, 'un texte qu\'aucun fichier ne garde est toujours « pas enregistré »');
  assert.equal(await s.session.save(), true);
  assert.deepEqual(s.store.calls.created, [['Totaux', 'print(1)']]);
  assert.deepEqual(s.session.file, { row: 1, name: 'Totaux' });
  assert.equal(s.session.dirty(), false);
  assert.deepEqual(s.log.placed, [1]);
  assert.equal(JSON.parse(s.log.stored).row, 1, 'le souvenir reste sur l\'onglet');
  assert.equal(s.log.named[0].value, 'cs.script.base', 'un nom libre est proposé d\'avance');
});

test('le nom : « .py » retiré, un nom vide ou déjà pris est refusé avec sa phrase', async () => {
  const s = setup({ names: ['A'] });
  s.store.rows.push({ row: 5, name: 'Existant', code: '' });
  s.type('x');
  await s.session.save();
  const { clean, refuse } = s.log.named[0];
  assert.equal(clean('rapport.py'), 'rapport');
  assert.equal(refuse(''), 'cs.script.name.empty');
  assert.equal(refuse(' EXISTANT '), 'cs.script.name.taken');
  assert.equal(refuse('Neuf'), null);
});

test('renoncer au nom ne perd rien : le texte reste, rien n\'est écrit', async () => {
  const s = setup({ names: [null] });
  s.type('print(1)');
  assert.equal(await s.session.save(), false);
  assert.deepEqual([s.store.rows.length, s.text, s.session.file], [0, 'print(1)', null]);
});

test('un fichier déjà là : « Enregistrer » le met à jour sans rien demander', async () => {
  const s = setup({ names: ['A'] });
  s.type('v1');
  await s.session.save();
  s.type('v2');
  assert.equal(s.session.dirty(), true);
  assert.equal(await s.session.save(), true);
  assert.deepEqual(s.store.calls.saved, [[1, 'v2']]);
  assert.equal(s.log.named.length, 1, 'le nom n\'est demandé qu\'une fois');
  assert.equal(s.session.dirty(), false);
  assert.ok(s.log.refreshed >= 1, 'la liste de l\'explorateur montre la nouvelle date');
});

test('le fichier a disparu (corbeille, suppression) : le texte n\'est pas perdu, un nom est redemandé', async () => {
  const s = setup({ names: ['A', 'B'] });
  s.type('v1');
  await s.session.save();
  s.store.rows.length = 0; // le fichier part à la corbeille
  s.type('v2');
  assert.equal(await s.session.save(), true);
  assert.deepEqual(s.store.calls.created.at(-1), ['B', 'v2']);
  assert.ok(s.log.notices.includes('cs.script.gone'));
});

test('un refus de la table, un texte trop long : le texte reste dans l\'éditeur et la phrase dit pourquoi', async () => {
  const s = setup({ names: ['A', 'B'] });
  s.type('print(1)');
  store.declined = true;
  assert.equal(await s.session.save(), false);
  assert.equal(s.log.notices.at(-1), 'cs.script.declined');
  store.declined = false;
  s.type('x'.repeat(60));
  assert.equal(await s.session.save(), false);
  assert.equal(s.log.notices.at(-1), 'cs.script.tooLong');
  assert.equal(s.text.length, 60);
});

test('document en lecture seule, ou sans accès complet : rien ne s\'écrit et la phrase le dit', async () => {
  const ro = setup({ blocked: 'lecture seule' });
  ro.type('x');
  assert.equal(await ro.session.save(), false);
  assert.deepEqual([ro.log.notices, ro.store.rows.length], [['lecture seule'], 0]);
  const limited = setup({ access: false });
  limited.type('x');
  assert.equal(await limited.session.save(), false);
  assert.equal(limited.log.notices[0], 'cs.script.needsAccess');
  assert.equal(await limited.session.open(1), false);
});

test('un éditeur vide sans fichier : rien à enregistrer', async () => {
  const s = setup();
  assert.equal(await s.session.save(), false);
  assert.equal(s.log.notices.at(-1), 'cs.script.empty');
  assert.equal(s.session.dirty(), false);
});

test('ouvrir un script quand l\'éditeur est vide : son texte prend la place', async () => {
  const s = setup();
  s.store.rows.push({ row: 3, name: 'Rapport', code: 'print("r")' });
  assert.equal(await s.session.open(3), true);
  assert.deepEqual([s.text, s.session.file, s.session.dirty(), s.log.shown], ['print("r")', { row: 3, name: 'Rapport' }, false, 1]);
  assert.equal(s.log.asked.length, 0, 'rien d\'à garder : aucune question');
});

test('ouvrir un autre script alors que le texte n\'est gardé nulle part : « Enregistrer » d\'abord, ou rien ne change', async () => {
  const s = setup({ answers: [false], names: ['Brouillon'] });
  s.store.rows.push({ row: 3, name: 'Rapport', code: 'print("r")' });
  s.type('mon brouillon');
  assert.equal(await s.session.open(3), false, 'la personne annule');
  assert.deepEqual([s.text, s.session.file, s.log.asked.length], ['mon brouillon', null, 1]);
  assert.equal(s.log.asked[0].message, 'cs.script.guard.draft');
  const again = setup({ answers: [true], names: ['Brouillon'] });
  again.store.rows.push({ row: 3, name: 'Rapport', code: 'print("r")' });
  again.type('mon brouillon');
  assert.equal(await again.session.open(3), true);
  assert.deepEqual(again.store.calls.created, [['Brouillon', 'mon brouillon']], 'le brouillon est devenu un fichier avant d\'être remplacé');
  assert.equal(again.text, 'print("r")');
});

test('ouvrir un autre script alors que celui-ci a changé : il est enregistré d\'abord', async () => {
  const s = setup({ answers: [true], names: ['A'] });
  s.type('v1');
  await s.session.save();
  s.store.rows.push({ row: 9, name: 'Autre', code: 'autre' });
  s.type('v2');
  assert.equal(await s.session.open(9), true);
  assert.equal(s.store.rows[0].code, 'v2', 'ce qui a été écrit dans le premier est gardé');
  assert.deepEqual([s.text, s.session.file.row, s.log.asked.at(-1).message], ['autre', 9, 'cs.script.guard.file']);
});

test('rouvrir le script que l\'éditeur montre déjà : le texte tapé n\'est pas écrasé', async () => {
  const s = setup({ names: ['A'] });
  s.type('v1');
  await s.session.save();
  s.type('v2 pas enregistré');
  assert.equal(await s.session.open(1), true);
  assert.equal(s.text, 'v2 pas enregistré');
  assert.equal(s.session.dirty(), true);
  assert.equal(s.log.asked.length, 0);
});

test('un script qui n\'existe plus : la phrase le dit, l\'éditeur ne change pas', async () => {
  const s = setup();
  s.type('x');
  assert.equal(await s.session.open(42), false);
  assert.deepEqual([s.log.notices, s.text], [['cs.script.goneRow'], 'x']);
});

test('« Nouveau script » : un fichier vide, nommé ; le texte d\'avant est gardé d\'abord', async () => {
  const s = setup({ answers: [true], names: ['Vieux', 'Neuf'] });
  s.type('ancien');
  assert.equal(await s.session.create(), true);
  assert.deepEqual(s.store.calls.created, [['Vieux', 'ancien'], ['Neuf', '']]);
  assert.deepEqual([s.text, s.session.file], ['', { row: 2, name: 'Neuf' }]);
  assert.equal(s.log.shown, 1);
  const refused = setup({ answers: [false] });
  refused.type('ancien');
  assert.equal(await refused.session.create(), false);
  assert.deepEqual([refused.text, refused.store.rows.length], ['ancien', 0]);
});

test('après un rechargement : le fichier dont l\'onglet se souvient est relu pour savoir si le texte a changé', async () => {
  const s = setup({ kept: JSON.stringify({ row: 4, name: 'Rapport' }) });
  s.store.rows.push({ row: 4, name: 'Rapport renommé', code: 'enregistré' });
  s.type('enregistré');
  await s.session.restore();
  assert.deepEqual([s.session.file, s.session.dirty()], [{ row: 4, name: 'Rapport renommé' }, false]);
  s.type('modifié');
  assert.equal(s.session.dirty(), true);
  const gone = setup({ kept: JSON.stringify({ row: 8, name: 'Perdu' }) });
  gone.type('texte tapé');
  await gone.session.restore();
  assert.deepEqual([gone.session.file, gone.text, gone.log.stored], [null, 'texte tapé', null], 'le fichier n\'est plus là : le texte reste, comme un brouillon');
});

test('un souvenir illisible laisse un brouillon sans nom', () => {
  const s = setup({ kept: '{pas du json' });
  assert.equal(s.session.file, null);
});

test('un script partagé en lecture seule : « Enregistrer » propose une copie à son nom, le texte tapé n\'est jamais perdu', async () => {
  const s = setup({ names: ['Reçu (2)'], answers: [true] });
  s.store.rows.push({ row: 7, name: 'Reçu', code: 'print(0)' });
  store.readOnly = new Set([7]);
  await s.session.open(7);
  s.type('print(0)\nprint("à moi")');
  assert.equal(s.session.dirty(), true);
  assert.equal(await s.session.save(), true, 'la copie garde le texte');
  const question = s.log.asked.at(-1);
  assert.deepEqual([question.title, question.message, question.confirmLabel], ['cs.script.readonly.title', 'cs.script.readonly.message', 'cs.script.readonly.copy']);
  assert.deepEqual(s.store.calls.created.at(-1), ['Reçu (2)', 'print(0)\nprint("à moi")'], 'le nom libre suivant est proposé : un nom pris n\'est pas écrasé');
  assert.equal(s.log.named.at(-1).value, 'Reçu (2)');
  assert.equal(s.store.rows.find(each => each.row === 7).code, 'print(0)', 'le script reçu n\'a pas changé');
  assert.equal(s.session.file.name, 'Reçu (2)');
  assert.equal(s.session.dirty(), false);
  assert.equal(s.text, 'print(0)\nprint("à moi")');
});

test('lecture seule : refuser la copie laisse tout comme avant, texte compris', async () => {
  const s = setup({ names: ['X'], answers: [false] });
  s.store.rows.push({ row: 7, name: 'Reçu', code: 'a' });
  store.readOnly = new Set([7]);
  await s.session.open(7);
  s.type('a\nb');
  assert.equal(await s.session.save(), false);
  assert.deepEqual([s.store.calls.created.length, s.session.file.row, s.session.dirty(), s.text], [0, 7, true, 'a\nb']);
  assert.equal(s.log.named.length, 0, 'aucun nom n\'est demandé');
});

test('lecture seule : ouvrir un autre script demande d\'abord de garder le texte, et la copie le garde', async () => {
  const s = setup({ names: ['Copie'], answers: [true, true] });
  s.store.rows.push({ row: 7, name: 'Reçu', code: 'a' }, { row: 8, name: 'Autre', code: 'b' });
  store.readOnly = new Set([7]);
  await s.session.open(7);
  s.type('a\nmodifié');
  assert.equal(await s.session.open(8), true);
  assert.equal(s.store.calls.created.at(-1)[1], 'a\nmodifié', 'le texte est gardé dans une copie avant de passer à l\'autre');
  assert.equal(s.session.file.row, 8);
});
