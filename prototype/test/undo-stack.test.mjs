// La pile d'annulation (js/files/undo-stack.js) : un geste par appui, dans l'ordre inverse ; ce qu'une annulation écrit se refait (Ctrl+Y) et ce qu'un rétablissement écrit se défait ; un geste neuf vide le rétablissement ; une annulation qui échoue le dit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { UndoStack } from '../js/files/undo-stack.js';

const t = (key, params = {}) => `${key}${params.reason ? `:${params.reason}` : ''}`;
const make = () => {
  const notices = [];
  return { stack: new UndoStack({ t, notice: text => notices.push(text) }), notices };
};

test('Ctrl+Z défait le dernier geste, puis l\'avant-dernier : un par appui, dans l\'ordre inverse', async () => {
  const { stack, notices } = make();
  const order = [];
  for (const name of ['a', 'b', 'c']) stack.push({ run: async () => { order.push(name); return `défait ${name}`; } });
  assert.equal(stack.size, 3);
  assert.deepEqual([await stack.undo(), await stack.undo(), await stack.undo()], [true, true, true]);
  assert.deepEqual(order, ['c', 'b', 'a']);
  assert.deepEqual(notices, ['défait c', 'défait b', 'défait a']);
});

test('sans geste à défaire, la phrase le dit et rien ne s\'écrit', async () => {
  const { stack, notices } = make();
  assert.equal(await stack.undo(), false);
  assert.deepEqual(notices, ['undo.nothing']);
});

test('ce que l\'annulation écrit dépose de quoi la refaire, dans la pile du rétablissement (pas dans celle des annulations : pas de va-et-vient)', async () => {
  const { stack } = make();
  stack.push({ run: async () => { stack.push({ run: async () => 'refait' }); return 'défait'; } });
  await stack.undo();
  assert.deepEqual([stack.size, stack.redoSize], [0, 1]);
  stack.push({ run: async () => 'après' });
  assert.deepEqual([stack.size, stack.redoSize], [1, 0], 'un geste neuf vide le rétablissement : ce qu\'on avait défait ne se refait plus');
});

test('une annulation qui lève une erreur est dite, et le geste n\'est pas rejoué ; les suivants restent', async () => {
  const { stack, notices } = make();
  const warn = console.warn;
  console.warn = () => {};
  try {
    stack.push({ run: async () => 'premier' });
    stack.push({ run: async () => { throw new Error('Grist refuse'); } });
    await stack.undo();
  } finally { console.warn = warn; }
  assert.deepEqual(notices, ['undo.failed:Grist refuse']);
  assert.equal(stack.size, 1);
  await stack.undo();
  assert.equal(notices.at(-1), 'premier');
});

test('un refus voulu (`expected`) est dit sans bruit dans la console', async () => {
  const { stack, notices } = make();
  const calls = [];
  const warn = console.warn;
  console.warn = (...args) => calls.push(args);
  try {
    stack.push({ run: async () => { throw Object.assign(new Error('refusé'), { expected: true }); } });
    await stack.undo();
  } finally { console.warn = warn; }
  assert.deepEqual([calls.length, notices], [0, ['undo.failed:refusé']]);
});

test('un second Ctrl+Z pendant que le premier écrit est ignoré : le geste suivant n\'est pas défait en même temps', async () => {
  const { stack, notices } = make();
  let release;
  let fast = 0;
  stack.push({ run: async () => { fast += 1; } });
  stack.push({ run: () => new Promise(resolve => { release = () => resolve('fini'); }) });
  const first = stack.undo(); // le dernier déposé, qui attend Grist
  const second = await stack.undo();
  release();
  await first;
  assert.deepEqual([second, fast, stack.size, notices], [false, 0, 1, ['fini']]);
});

test('`again` : rien n\'a pu se faire mais cela pourra (l\'app doit être ouverte) : la phrase le dit et le geste reste à défaire', async () => {
  const { stack, notices } = make();
  let open = false;
  stack.push({ run: async () => (open ? 'revenu' : { said: 'ouvre l\'app', again: true }) });
  await stack.undo();
  assert.deepEqual([notices, stack.size], [['ouvre l\'app'], 1]);
  open = true;
  await stack.undo();
  assert.deepEqual([notices.at(-1), stack.size], ['revenu', 0]);
});

test('la pile garde les 50 derniers gestes : les plus anciens s\'oublient', async () => {
  const { stack } = make();
  const ran = [];
  for (let i = 0; i < 60; i += 1) stack.push({ run: async () => { ran.push(i); } });
  assert.equal(stack.size, 50);
  while (stack.size) await stack.undo();
  assert.equal(ran.at(-1), 10, 'le plus ancien gardé');
});

test('`clear` vide les deux piles', async () => {
  const { stack } = make();
  stack.push({ run: async () => 'x' });
  stack.push({ run: async () => { stack.push({ run: async () => 'y' }); } });
  await stack.undo();
  assert.deepEqual([stack.size, stack.redoSize], [1, 1]);
  stack.clear();
  assert.deepEqual([stack.size, stack.redoSize], [0, 0]);
});

// Un geste qui se défait et se refait : ce que `run` dépose pendant qu'il joue est le contraire de ce qu'il fait.
const toggler = (log, state, name) => {
  const entry = (from, to) => ({ run: async () => { state.value = to; log.push(`${name}:${from}->${to}`); state.stack.push(entry(to, from)); return `${name} ${to}`; } });
  return entry;
};

test('Ctrl+Z puis Ctrl+Y : le geste revient puis repart, un par appui, et Ctrl+Y encore dit « Rien à rétablir »', async () => {
  const { stack, notices } = make();
  const state = { value: 'b', stack };
  const log = [];
  stack.push(toggler(log, state, 'x')('b', 'a')); // le geste a fait a -> b ; défaire remet a
  await stack.undo();
  assert.equal(state.value, 'a');
  await stack.redo();
  assert.equal(state.value, 'b');
  await stack.redo();
  assert.deepEqual([notices, stack.size, stack.redoSize], [['x a', 'x b', 'redo.nothing'], 1, 0]);
  await stack.undo();
  assert.equal(state.value, 'a', 'et défaire de nouveau remet a : les deux piles tournent sans fin, un cran par appui');
});

test('plusieurs gestes : Ctrl+Z trois fois puis Ctrl+Y trois fois, chacun dans son ordre', async () => {
  const { stack } = make();
  const log = [];
  const state = { stack };
  for (const name of ['1', '2', '3']) stack.push(toggler(log, state, name)('b', 'a'));
  for (let i = 0; i < 3; i += 1) await stack.undo();
  for (let i = 0; i < 3; i += 1) await stack.redo();
  assert.deepEqual(log.map(line => line.split(':')[0]), ['3', '2', '1', '1', '2', '3']);
});

test('un geste neuf entre Ctrl+Z et Ctrl+Y vide le rétablissement : Ctrl+Y dit « Rien à rétablir »', async () => {
  const { stack, notices } = make();
  const state = { stack };
  stack.push(toggler([], state, 'x')('b', 'a'));
  await stack.undo();
  stack.push({ run: async () => 'neuf' });
  await stack.redo();
  assert.equal(notices.at(-1), 'redo.nothing');
});

test('un rétablissement qui lève une erreur est dit (la phrase du rétablissement) et ne se rejoue pas ; un second Ctrl+Y pendant l\'écriture est ignoré', async () => {
  const { stack, notices } = make();
  const warn = console.warn;
  console.warn = () => {};
  try {
    stack.push({ run: async () => { stack.push({ run: async () => { throw new Error('Grist refuse'); } }); } });
    await stack.undo();
    await stack.redo();
  } finally { console.warn = warn; }
  assert.deepEqual([notices, stack.redoSize], [['redo.failed:Grist refuse'], 0]);
  let release;
  stack.push({ run: async () => { stack.push({ run: () => new Promise(resolve => { release = () => resolve('fini'); }) }); } });
  await stack.undo();
  const first = stack.redo();
  const second = await stack.redo();
  release();
  await first;
  assert.deepEqual([second, notices.at(-1)], [false, 'fini']);
});

test('`again` au rétablissement : le geste reste à refaire', async () => {
  const { stack, notices } = make();
  let open = false;
  stack.push({ run: async () => { stack.push({ run: async () => (open ? 'refait' : { said: 'ouvre l\'app', again: true }) }); } });
  await stack.undo();
  await stack.redo();
  assert.deepEqual([notices.at(-1), stack.redoSize], ['ouvre l\'app', 1]);
  open = true;
  await stack.redo();
  assert.deepEqual([notices.at(-1), stack.redoSize], ['refait', 0]);
});

test('un geste qui dépose plus tard (écrit en différé) dépose dans la pile qu\'il visait, même si la pile a changé de mode entre-temps', async () => {
  const { stack } = make();
  let deposit;
  stack.push({
    run: async () => {
      deposit = stack.later(); // le geste de l'annulation s'écrit en différé : il aboutira quand l'annulation est déjà finie
      return 'défait';
    },
  });
  await stack.undo();
  deposit({ run: async () => 'refait' });
  assert.deepEqual([stack.size, stack.redoSize], [0, 1], 'de quoi refaire, comme si le geste avait déposé pendant l\'annulation');
  const fresh = stack.later();
  fresh({ run: async () => 'neuf' });
  assert.deepEqual([stack.size, stack.redoSize], [1, 0], 'un geste neuf, même en différé, vide le rétablissement');
});

test('Ctrl+Z attend les écritures en route : le geste qu\'elles déposent est celui qui se défait', async () => {
  const notices = [];
  let finish;
  const writing = new Promise(resolve => { finish = resolve; });
  const stack = new UndoStack({ t, notice: text => notices.push(text), settle: () => writing });
  const late = stack.later();
  const undone = stack.undo(); // le geste n'a encore rien déposé : l'écriture est en route
  assert.equal(await stack.undo(), false, 'un second appui pendant l\'attente est ignoré');
  late({ run: async () => 'défait le dernier' });
  finish();
  assert.equal(await undone, true);
  assert.deepEqual(notices, ['défait le dernier']);
});

test('sans écriture en route, Ctrl+Z ne dit pas « rien à défaire » avant d\'avoir attendu : la pile est lue après l\'attente', async () => {
  let finish;
  const stack = new UndoStack({ t, notice: () => {}, settle: () => new Promise(resolve => { finish = resolve; }) });
  const undone = stack.undo();
  stack.push({ run: async () => 'ok' });
  finish();
  assert.equal(await undone, true);
});

// ---------- un geste sur plusieurs fichiers (demande du porteur, 08/12 : choisir plusieurs fichiers) ----------

test('un geste sur plusieurs fichiers se défait d\'un seul Ctrl+Z et se refait d\'un seul Ctrl+Y', async () => {
  const { stack, notices } = make();
  const order = [];
  // chaque fichier dépose de quoi se défaire ; défaire un fichier dépose de quoi le refaire, et le refaire de quoi le défaire de nouveau
  const part = name => ({ run: async () => {
    order.push(`défait ${name}`);
    stack.push({ run: async () => { order.push(`refait ${name}`); stack.push(part(name)); return undefined; } });
    return undefined;
  } });
  await stack.grouped(async () => { for (const name of ['a', 'b', 'c']) stack.push(part(name)); });
  assert.equal(stack.size, 1, 'trois fichiers, une seule entrée');
  await stack.undo();
  assert.deepEqual(order, ['défait a', 'défait b', 'défait c']);
  assert.deepEqual([stack.size, stack.redoSize], [0, 1], 'le rétablissement est lui aussi une seule entrée');
  await stack.redo();
  assert.deepEqual(order.slice(3), ['refait a', 'refait b', 'refait c']);
  assert.deepEqual([stack.size, stack.redoSize], [1, 0]);
  assert.deepEqual(notices, []);
});

test('les dépôts d\'un geste affiché d\'avance arrivent avant la fin des écritures : l\'entrée les attend', async () => {
  let release;
  const writes = new Promise(resolve => { release = resolve; });
  const stack = new UndoStack({ t, notice: () => {}, settle: () => writes });
  const deposit = stack.later();
  const done = stack.grouped(async () => {
    setTimeout(() => { deposit({ run: async () => 'a' }); deposit({ run: async () => 'b' }); release(); }, 5);
  });
  await done;
  assert.equal(stack.size, 1);
  assert.equal(await stack.undo(), true);
});

test('un seul fichier déposé : l\'entrée est la sienne, sans enveloppe ; aucun : la pile ne bouge pas', async () => {
  const { stack, notices } = make();
  await stack.grouped(async () => { stack.push({ run: async () => 'seul' }); });
  assert.equal(stack.size, 1);
  await stack.undo();
  assert.deepEqual(notices, ['seul']);
  await stack.grouped(async () => {});
  assert.equal(stack.size, 0);
});

test('un geste groupé qui doit attendre l\'app reste à défaire pour les seules parties en attente', async () => {
  const { stack, notices } = make();
  let appOpen = false;
  const ran = [];
  await stack.grouped(async () => {
    stack.push({ run: async () => { ran.push('libre'); return 'libre défait.'; } });
    stack.push({ run: async () => { if (!appOpen) return { said: 'ouvrez l\'app', again: true }; ran.push('app'); return 'app défaite.'; } });
  });
  await stack.undo();
  assert.deepEqual(ran, ['libre']);
  assert.equal(stack.size, 1, 'le geste reste sur la pile pour la partie qui attend');
  appOpen = true;
  await stack.undo();
  assert.deepEqual(ran, ['libre', 'app'], 'la partie déjà défaite n\'est pas rejouée');
  assert.equal(stack.size, 0);
  assert.deepEqual(notices, ['libre défait. ouvrez l\'app', 'app défaite.']);
});

test('une partie qui échoue n\'arrête pas les autres : l\'échec est dit, les autres sont défaites', async () => {
  const { stack, notices } = make();
  const ran = [];
  const warn = console.warn;
  console.warn = () => {};
  try {
    await stack.grouped(async () => {
      stack.push({ run: async () => { ran.push('a'); } });
      stack.push({ run: async () => { throw new Error('Grist refuse'); } });
      stack.push({ run: async () => { ran.push('c'); } });
    });
    await stack.undo();
  } finally { console.warn = warn; }
  assert.deepEqual(ran, ['a', 'c']);
  assert.deepEqual(notices, ['undo.failed:Grist refuse']);
});

test('défaire ou refaire un geste groupé dont les parties déposent après coup (la corbeille affichée d\'avance) : ce qu\'elles déposent reste UNE entrée (UN Ctrl+Z, UN Ctrl+Y)', async () => {
  let writing = Promise.resolve();
  const stack = new UndoStack({ t, notice: () => {}, settle: () => writing });
  const part = name => ({ run: async () => {
    const deposit = stack.later();
    writing = Promise.all([writing, new Promise(resolve => setTimeout(() => { deposit(part(name)); resolve(); }, 5))]);
  } });
  await stack.grouped(async () => { stack.push(part('a')); stack.push(part('b')); });
  assert.deepEqual([stack.size, stack.redoSize], [1, 0]);
  await stack.undo();
  assert.deepEqual([stack.size, stack.redoSize], [0, 1], 'ce que l\'annulation dépose pour se refaire est UNE entrée, pas une par fichier');
  await stack.redo();
  assert.deepEqual([stack.size, stack.redoSize], [1, 0], 'et le rétablissement dépose UNE entrée à défaire');
});
