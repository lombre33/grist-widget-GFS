// La complétion par Tab de la console de fichiers (retour du porteur du 23/12 : « auto-complétion des noms de fichiers et de dossiers »). Comme dans un
// terminal : Tab écrit la suite d'un nom quand elle est sûre, complète jusqu'où les noms se ressemblent, et quand plus rien ne s'écrit il liste ce qui reste.
// Au premier mot ce sont les commandes ; ensuite les noms de fichiers et de dossiers du dossier que le mot désigne (`Fact` → `Factures/`, `Factures/20` →
// `Factures/2024/`), sans tenir compte de la casse ni des accents (comme la recherche de l'explorateur) mais en écrivant le nom tel qu'il est. Un nom qui a
// besoin de guillemets est écrit entre apostrophes (ce que la ligne relira comme le même mot). Pur : l'arbre est donné (js/console/shell-paths.js), rien n'est
// lu ni écrit ici.

import { fold, lookup, entriesIn } from './shell-paths.js';
import { COMMAND_NAMES } from './shell-commands.js';

// Ce que chaque commande attend après elle : des dossiers (`dir`), des noms de commandes (`command`), des fichiers et des dossiers (`any`) ; les autres, rien.
const ARGUMENTS = { cd: 'dir', rmdir: 'dir', mkdir: 'dir', help: 'command', ls: 'any', mv: 'any', cp: 'any', rm: 'any' };

// Lit le début de la ligne (jusqu'au curseur) sans la juger : les mots finis (leur nombre et le premier) et le mot en cours (où il commence, ce qu'il dit une
// fois ses guillemets et ses protections lus, le guillemet resté ouvert). Même lecture que js/console/shell-parse.js, mais indulgente : un guillemet ouvert est
// normal ici.
function scan(before) {
  const state = { finished: [], text: '', start: -1, quote: null };
  for (let at = 0; at < before.length; at++) at = (state.quote ? readQuoted : readOpen)(state, before, at);
  return { finished: state.finished, current: { start: state.start < 0 ? before.length : state.start, text: state.text, quote: state.quote } };
}

// Un caractère entre guillemets ; rend la position lue (un caractère protégé en prend deux).
function readQuoted(state, before, at) {
  const char = before[at];
  if (char === state.quote) state.quote = null;
  else if (state.quote === '"' && char === '\\' && (before[at + 1] === '"' || before[at + 1] === '\\')) { state.text += before[at + 1]; return at + 1; }
  else state.text += char;
  return at;
}

// Un caractère hors guillemets : une espace finit le mot, un guillemet en ouvre un, une barre inverse protège le suivant.
function readOpen(state, before, at) {
  const char = before[at];
  if (/\s/.test(char)) {
    if (state.start >= 0) { state.finished.push(state.text); state.start = -1; state.text = ''; }
    return at;
  }
  if (state.start < 0) state.start = at;
  if (char === '\'' || char === '"') state.quote = char;
  else if (char === '\\' && at + 1 < before.length) { state.text += before[at + 1]; return at + 1; }
  else state.text += char;
  return at;
}

// Les caractères de `names` que tous partagent en tête (sans casse ni accents), écrits comme le premier les écrit.
function commonPrefix(names) {
  const chars = names.map(name => Array.from(name));
  const first = chars[0];
  let length = 0;
  while (length < first.length && chars.every(each => length < each.length && fold(each[length]) === fold(first[length]))) length++;
  return first.slice(0, length).join('');
}

// Le mot tel qu'il s'écrit dans la ligne : nu quand rien ne le gêne, sinon entre apostrophes (ou entre le guillemet que la personne avait ouvert). `open` : le
// guillemet reste ouvert, pour qu'on continue d'écrire dans le dossier.
const PLAIN = /^[\p{L}\p{N}_.,:+=@%^~/-]+$/u;

function render(logical, quote, open) {
  if (!quote && PLAIN.test(logical)) return logical;
  const mark = quote || '\'';
  const inner = mark === '"' ? logical.replace(/["\\]/g, '\\$&') : logical.replace(/'/g, '\'\\\'\'');
  return open ? `${mark}${inner}` : `${mark}${inner}${mark}`;
}

// Les noms que le mot en cours peut devenir, d'après la commande : [{ name, dir }] et le début du mot qu'ils prolongent (`place` : ce qui précède le dernier
// nom, `stem` : ce qui est déjà tapé du dernier nom).
function candidates(tree, cwd, kind, text) {
  const at = text.lastIndexOf('/');
  const place = at < 0 ? '' : text.slice(0, at + 1);
  const stem = at < 0 ? text : text.slice(at + 1);
  const found = place ? lookup(tree, cwd, place) : { kind: 'dir', path: cwd };
  if (found.kind !== 'dir' && found.kind !== 'both') return { place, stem, list: [] };
  const entries = entriesIn(tree, found.path).filter(entry => (kind === 'dir' ? entry.kind === 'dir' : true));
  const wanted = fold(stem);
  return { place, stem, list: entries.filter(entry => fold(entry.name).startsWith(wanted)).map(entry => ({ name: entry.name, dir: entry.kind === 'dir' })) };
}

const commandsFor = stem => COMMAND_NAMES.filter(name => fold(name).startsWith(fold(stem))).map(name => ({ name, dir: false, command: true }));

// Ce que le mot en cours peut devenir d'après les mots finis : { place, stem, list }, ou null quand il n'y a rien à compléter (une commande sans nom, une
// option, un mot à joker).
function choices(finished, current, ctx) {
  if (!finished.length) return { place: '', stem: current.text, list: commandsFor(current.text) };
  const kind = Object.hasOwn(ARGUMENTS, finished[0]) ? ARGUMENTS[finished[0]] : null;
  if (!kind || (!current.quote && /^-/.test(current.text)) || /[*?]/.test(current.text)) return null;
  if (kind === 'command') return { place: '', stem: current.text, list: commandsFor(current.text) };
  return candidates(ctx.tree, ctx.cwd, kind, current.text);
}

// Complète le mot qui finit au curseur. `line` : la ligne tapée ; `caret` : où est le curseur ; `ctx` : { tree (js/console/shell-paths.js `makeTree`), cwd }.
// Rend { line, caret, options, changed } : la ligne et le curseur après Tab, les noms à lister quand plusieurs restent et que rien de plus ne s'écrit,
// `changed` vrai quand la ligne a bougé. Rien à compléter (une option, un mot à joker, une commande sans nom) : la ligne reste telle quelle.
export function complete(line, caret, ctx) {
  const after = line.slice(caret);
  const { finished, current } = scan(line.slice(0, caret));
  const stay = { line, caret, options: [], changed: false };
  const found = choices(finished, current, ctx);
  if (!found || !found.list.length) return stay;
  const { place, stem, list } = found;
  const common = commonPrefix(list.map(entry => entry.name));
  const unique = list.length === 1 ? list[0] : null;
  const advance = unique !== null || fold(common).length > fold(stem).length;
  if (!advance && common === stem) return { ...stay, options: list.map(entry => (entry.dir ? `${entry.name}/` : entry.name)) };
  const logical = place + (unique ? unique.name : common) + (unique && unique.dir ? '/' : '');
  const written = render(logical, current.quote, unique ? Boolean(unique.dir) : true);
  const tail = unique && !unique.dir ? ' ' : '';
  const head = line.slice(0, current.start);
  const next = `${head}${written}${tail}${after}`;
  return { line: next, caret: head.length + written.length + tail.length, options: [], changed: next !== line };
}
