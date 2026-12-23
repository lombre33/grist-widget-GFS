// Les commandes de fichiers de la console (lot 4, demande du porteur du 23/12 : « les commandes de Linux permettant de travailler dans des fichiers, qui
// influeront sur GFS »). Une ligne se lit (js/console/shell-parse.js), ses chemins se lisent dans l'arbre de l'explorateur (js/console/shell-paths.js), et
// chaque commande fait le MÊME geste que l'explorateur, par sa porte (js/explorer/explorer-door.js) : ce que la console écrit est ce que la souris aurait
// écrit, avec la corbeille et Ctrl+Z. Rien n'est supprimé pour de bon (`rm` met à la corbeille), rien n'est écrasé (`mv` et `cp` refusent un nom pris).
//
// Ici : la ligne, les commandes qui lisent (`pwd`, `ls`, `cd`, `help`, `clear`) et l'annulation ; celles qui écrivent (`mkdir`, `mv`, `cp`, `rm`, `rmdir`) sont
//   à js/console/shell-moves.js.
//
// session : { door, t, cwd (le dossier où la personne est), previous (celui d'avant, pour `cd -`) } ; rend { out: [{ kind: 'out' | 'ok' | 'err' | 'note',
// text }], cwd, previous, clear }.

import { parseLine, splitFlags, quoteName } from './shell-parse.js';
import { makeTree, lookup, entriesIn, countIn, showPath } from './shell-paths.js';
import { MOVES, WRITES } from './shell-moves.js';
import { FAMILY_NAMES } from '../explorer/explorer-model.js';

const nameOf = file => file.name || '';

function pwd(env) { env.out.push({ kind: 'out', text: showPath(env.cwd) }); }

// Le nom d'un élément tel qu'il s'écrit dans une ligne : un dossier finit par « / », un nom qui en a besoin est entre apostrophes.
const shown = entry => (entry.kind === 'dir' ? `${quoteName(entry.name)}/` : quoteName(entry.name));

// La famille de couleur d'un fichier (celle de l'explorateur : document bleu, grille vert, présentation orange…), ou rien : un dossier, un fichier d'un type
// sans famille et une famille inconnue restent de la couleur du texte. La couleur ne dit jamais seule le type : `ls -l` écrit le mot du type, comme
// l'explorateur.
const familyOf = entry => (entry.kind === 'file' && FAMILY_NAMES.includes(entry.file.family) ? entry.file.family : null);

// Une ligne du journal faite de morceaux, dont certains ont leur couleur : le texte entier reste dans `text` (ce qui se copie, ce que les essais lisent).
const line = runs => ({ kind: 'out', text: runs.map(run => run.text).join(''), runs });

function longLine(env, entry) {
  const { t, door } = env;
  if (entry.kind === 'dir') return line([{ text: `d  ${shown(entry)}  ·  ${t('cs.sh.lsDir', { n: countIn(env.tree, entry.path) })}` }]);
  const fam = familyOf(entry);
  return line([{ text: '-  ' }, { text: shown(entry), fam }, { text: '  ·  ' }, { text: door.typeLabel(entry.file), fam },
    { text: `  ·  ${door.appName(entry.file.app)}` }]);
}

function listDir(env, path, long) {
  const entries = entriesIn(env.tree, path);
  if (!entries.length) { env.say('out', 'cs.sh.empty'); return; }
  if (long) { for (const entry of entries) env.out.push(longLine(env, entry)); return; }
  env.out.push(line(entries.flatMap((entry, at) => [...(at ? [{ text: '  ' }] : []), { text: shown(entry), fam: familyOf(entry) }])));
}

function ls(env, { flags, args }) {
  const targets = args.length ? args.map(word => word.text) : ['.'];
  targets.forEach((text, at) => {
    const found = lookup(env.tree, env.cwd, text);
    if (found.kind === 'dir' || found.kind === 'both') {
      if (targets.length > 1) env.out.push({ kind: 'out', text: `${text}:` });
      listDir(env, found.path, flags.has('l'));
    } else if (found.kind === 'file' || found.kind === 'files') {
      for (const file of found.kind === 'file' ? [found.file] : found.files) {
        const entry = { kind: 'file', name: nameOf(file), file };
        env.out.push(flags.has('l') ? longLine(env, entry) : line([{ text: shown(entry), fam: familyOf(entry) }]));
      }
    } else {
      env.say('err', 'cs.sh.notFound', { command: 'ls', name: text });
    }
    if (targets.length > 1 && at < targets.length - 1) env.out.push({ kind: 'out', text: '' });
  });
}

function cd(env, { args }) {
  if (args.length > 1) { env.say('err', 'cs.sh.tooMany', { command: 'cd' }); return; }
  const text = args.length ? args[0].text : '/';
  const found = text === '-' ? { kind: 'dir', path: env.previous } : lookup(env.tree, env.cwd, text);
  if (found.kind === 'both') {
    env.say('err', 'cs.sh.both', { command: 'cd', name: text });
  } else if (found.kind === 'dir') {
    env.next = { cwd: found.path, previous: env.cwd };
    env.door.goTo(found.path);
    if (text === '-') env.out.push({ kind: 'out', text: showPath(found.path) });
  } else if (found.kind === 'file' || found.kind === 'files') {
    env.say('err', 'cs.sh.notDir', { command: 'cd', name: text });
  } else {
    env.say('err', 'cs.sh.notFound', { command: 'cd', name: text });
  }
}

// `undo` et `redo` : le Ctrl+Z et le Ctrl+Y de l'explorateur, une même pile (ce que la console a écrit s'y défait comme ce que la souris a écrit). La pile dit
// ce qu'elle fait ; sans phrase, la commande dit seulement que c'est fait (`says`).
const history = kind => env => env.door[kind]();

export const COMMAND_NAMES = ['pwd', 'ls', 'cd', 'mkdir', 'mv', 'cp', 'rm', 'rmdir', 'undo', 'redo', 'clear', 'help'];

function help(env, { args }) {
  const asked = args.length ? args[0].text : '';
  if (asked && !COMMAND_NAMES.includes(asked)) { env.say('err', 'cs.sh.unknown', { name: asked }); return; }
  if (asked) { env.say('out', `cs.sh.help.${asked}`); return; }
  env.say('out', 'cs.sh.help.intro');
  for (const name of COMMAND_NAMES) env.say('out', `cs.sh.help.${name}`);
  env.say('out', 'cs.sh.help.outro');
}

// Les commandes qui lisent : { run(env, { flags, args }), flags (les options qu'elles connaissent) }.
const READS = {
  pwd: { run: pwd, flags: '' }, ls: { run: ls, flags: 'l' }, cd: { run: cd, flags: '' }, help: { run: help, flags: '' },
  undo: { run: history('undo'), flags: '', writes: true, says: 'cs.sh.undone' }, redo: { run: history('redo'), flags: '', writes: true, says: 'cs.sh.redone' },
};

const COMMANDS = { ...READS, ...MOVES };

// Lit puis exécute une ligne. Une ligne vide ne fait rien ; `clear` vide le journal.
export async function runLine(line, session) {
  const out = [];
  const result = { out, cwd: session.cwd, previous: session.previous, clear: false };
  const parsed = parseLine(line);
  if (parsed.problem) { out.push({ kind: 'err', text: session.t(`cs.sh.${parsed.problem}`, { quote: parsed.detail, op: parsed.detail }) }); return result; }
  if (!parsed.words.length) return result;
  const [first, ...rest] = parsed.words;
  const name = first.text;
  if (name === 'clear') return { ...result, clear: true };
  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : null;
  if (!command) { out.push({ kind: 'err', text: session.t('cs.sh.unknown', { name }) }); return result; }
  const split = splitFlags(rest, command.flags);
  if (split.bad) { out.push({ kind: 'err', text: session.t('cs.sh.badFlag', { command: name, flag: split.bad }) }); return result; }
  const { door, t } = session;
  if (WRITES.has(name) || command.writes) {
    const lock = door.writeLock();
    if (lock) { out.push({ kind: 'err', text: lock.text }); return result; }
  }
  await door.fresh({ always: Boolean(WRITES.has(name) || command.writes) });
  const env = { ...session, out, tree: makeTree(door.files(), door.folders(), door.locale()), next: null,
    say: (kind, key, vars) => out.push({ kind, text: t(key, vars) }) };
  // les phrases de l'explorateur entrent dans le journal quand elles sont dites : une raison se lit avant la ligne qui dit que rien n'a été écrit
  let said = 0;
  await door.collect(() => command.run(env, split), text => { said++; out.push({ kind: 'note', text }); });
  if (command.says && !said) env.say('ok', command.says);
  if (env.next) { result.cwd = env.next.cwd; result.previous = env.next.previous; }
  return result;
}
