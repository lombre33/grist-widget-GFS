// La ligne de commande de la console de fichiers (lot 4, demande du porteur du 23/12 : « les commandes de Linux permettant de travailler dans des fichiers »).
// Ce module ne fait que lire une ligne : il la coupe en mots (entre apostrophes ou guillemets, un mot garde ses espaces ; une barre oblique inverse protège le
// caractère suivant) et sépare les options (`-l`, `-rf`, `--`) des arguments. Il n'exécute rien et ne sait rien des fichiers (js/console/shell-commands.js).
//
// Un mot entre guillemets ou protégé est « littéral » (`quoted`) : un `*` n'y est pas un joker, comme dans un terminal. Les caractères d'un terminal que cette
// console ne fait pas (`|`, `;`, `&&`, `>`, `<`) ne sont pas lus de travers : ils sont refusés tant qu'ils ne sont pas entre guillemets.

const OPERATORS = new Set(['|', ';', '>', '<']);

const open = (state, quoted) => {
  state.word = state.word || { text: '', quoted: false };
  if (quoted) state.word.quoted = true;
};

const add = (state, char, literal) => {
  open(state, literal);
  state.word.text += char;
};

// Un caractère entre guillemets : le guillemet qui ferme le referme ; entre guillemets doubles, la barre oblique inverse protège un guillemet ou une autre
// barre ; entre apostrophes, rien ne se protège. Rend combien de caractères de plus ont été lus (0 ou 1).
function inQuote(text, at, state) {
  const char = text[at];
  if (char === state.quote) { state.quote = null; return 0; }
  if (state.quote === '"' && char === '\\' && (text[at + 1] === '"' || text[at + 1] === '\\')) { add(state, text[at + 1], true); return 1; }
  add(state, char, true);
  return 0;
}

// Un caractère hors guillemets : une espace finit le mot, un guillemet en ouvre un, la barre oblique inverse protège le suivant.
function outside(text, at, state, words) {
  const char = text[at];
  if (char === '\'' || char === '"') { state.quote = char; open(state, true); return 0; }
  if (char === '\\' && at + 1 < text.length) { add(state, text[at + 1], true); return 1; }
  if (/\s/.test(char)) {
    if (state.word) { words.push(state.word); state.word = null; }
    return 0;
  }
  if (OPERATORS.has(char) || (char === '&' && text[at + 1] === '&')) { state.problem = { problem: 'operator', detail: char === '&' ? '&&' : char }; return 0; }
  add(state, char, false);
  return 0;
}

// Coupe `text` en mots : [{ text, quoted }]. Rend `{ words }` ou `{ problem, detail }` : 'quote' (un guillemet n'est pas refermé) ou 'operator' (un caractère
// de terminal que la console ne fait pas, `detail`).
export function parseLine(text) {
  const words = [];
  const state = { word: null, quote: null, problem: null };
  for (let at = 0; at < text.length && !state.problem; at++) at += state.quote ? inQuote(text, at, state) : outside(text, at, state, words);
  if (state.problem) return state.problem;
  if (state.quote) return { problem: 'quote', detail: state.quote };
  if (state.word) words.push(state.word);
  return { words };
}

const isShort = word => !word.quoted && /^-[^-]/.test(word.text);
const isLong = word => !word.quoted && /^--\w/.test(word.text);

// Sépare les options des arguments : { flags: Set de lettres ou de mots longs, args: [mot], bad: la première option inconnue ou null }. Une option est un mot
// non protégé qui commence par « - » (« - » seul est un argument, `--` finit les options). `allowed` : les options que la commande connaît (lettres, ou mots
// longs écrits `--mot`).
export function splitFlags(words, allowed) {
  const flags = new Set();
  const args = [];
  let bad = null;
  let options = true;
  const take = name => {
    if (allowed.includes(name)) flags.add(name); else bad = bad || (name.length === 1 ? `-${name}` : name);
  };
  for (const word of words) {
    if (options && !word.quoted && word.text === '--') options = false;
    else if (options && isShort(word)) [...word.text.slice(1)].forEach(take);
    else if (options && isLong(word)) take(word.text);
    else args.push(word);
  }
  return { flags, args, bad };
}

// Un nom prêt à être écrit dans une ligne de commande : nu quand rien ne le gênerait, sinon entre apostrophes (une apostrophe du nom devient `'\''` : le
// terminal la lit comme le mot d'origine).
export function quoteName(name) {
  if (/^[\w.,:+=@%^~-]+$/u.test(name) || /^[\p{L}\p{N}_.,:+=@%^~-]+$/u.test(name)) return name;
  return `'${name.replace(/'/g, '\'\\\'\'')}'`;
}
