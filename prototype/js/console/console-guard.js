// La garde de la console SQL (contrats 6.4 point 45) : ce que GFS laisse partir vers `GET /sql` quand la personne tape une requête. Grist ne rend `/sql` qu'à
// qui peut tout copier du document et n'y accepte que `SELECT` et `WITH … SELECT`, une instruction à la fois (mesuré le 23/12, faits vérifiés 365). GFS le
// vérifie avant d'envoyer quoi que ce soit, pour trois raisons : le jeton qui peut écrire (celui des documents à règles d'accès, js/broker/sql-gate.js) ne part
// jamais avec une instruction qui n'est pas une lecture, même si le serveur la refuserait ; une requête trop longue pour une adresse est dite avant d'échouer
// en silence ; et deux tables que le courtier ne laisse jamais lire à une app (`_grist_Shares`, `_grist_Triggers`, js/broker/filter.js) comme les tables
// système de Grist
// (`_gristsys_*` : les octets des pièces jointes) ne se lisent pas non plus d'ici.
//
// Rien ici n'interprète le SQL : le texte est découpé en mots, textes entre guillemets et identifiants entre guillemets, comme le fait SQLite (les commentaires
// `--` et `/* */` sont sautés), et chaque nom est jugé tel qu'il est écrit. SQLite ne construit jamais un nom de table à l'exécution : une table ne peut être
// lue qu'en l'écrivant, nue ou entre guillemets. Les textes (`'…'`) sont jugés aussi, pour `pragma_table_info('…')` et ses semblables : un texte qui porte le
// nom d'une table interdite est refusé même quand il ne la lit pas (un refus de trop, jamais un de moins).

// Au-delà, la requête ne tient plus dans une adresse (`GET /sql?q=…`) : de nombreux serveurs et pare-feu coupent à 8 ko.
export const STATEMENT_MAX = 6000;

const FIRST_WORDS = new Set(['select', 'with', 'values']);
const WRITE_WORDS = new Set(['insert', 'update', 'delete']);
const FORBIDDEN = [/^_grist_shares$/i, /^_grist_triggers$/i, /^_gristsys_/i];
const WORD = /[\p{L}\p{N}_$]/u;

// Un texte entre guillemets (`'` ou `"` ou `` ` ``) : le guillemet doublé est un guillemet. Rend { value, end } (la position qui suit le guillemet de fin), ou
// null quand il ne se ferme pas.
function quoted(text, start, mark) {
  let value = '';
  for (let i = start + 1; i < text.length; i += 1) {
    if (text[i] !== mark) { value += text[i]; continue; }
    if (text[i + 1] !== mark) return { value, end: i + 1 };
    value += mark;
    i += 1;
  }
  return null;
}

// Saute les blancs et les commentaires (`--` jusqu'à la fin de la ligne, `/* … */`) depuis `from`. Rend la position qui suit, ou -1 quand un commentaire ne se
// ferme pas.
export function skip(text, from) {
  let at = from;
  for (;;) {
    while (at < text.length && /\s/.test(text[at])) at += 1;
    if (text.startsWith('--', at)) {
      const end = text.indexOf('\n', at);
      at = end < 0 ? text.length : end + 1;
    } else if (text.startsWith('/*', at)) {
      const end = text.indexOf('*/', at + 2);
      if (end < 0) return -1;
      at = end + 2;
    } else return at;
  }
}

// Le mot, le nom entre guillemets, le texte ou le signe qui commence à `at` : { kind: 'word' | 'name' | 'string' | 'sign', value, end, mark }, ou null quand un
// guillemet ne se ferme pas. `mark` : le guillemet ouvrant (`'`, `"`, `` ` `` ou `[`), s'il y en a un.
export function token(text, at) {
  const ch = text[at];
  if (ch === "'" || ch === '"' || ch === '`') {
    const read = quoted(text, at, ch);
    return read && { kind: ch === "'" ? 'string' : 'name', value: read.value, end: read.end, mark: ch };
  }
  if (ch === '[') {
    const end = text.indexOf(']', at + 1);
    return end < 0 ? null : { kind: 'name', value: text.slice(at + 1, end), end: end + 1, mark: ch };
  }
  if (!WORD.test(ch)) return { kind: 'sign', value: ch, end: at + 1, mark: null };
  let end = at + 1;
  while (end < text.length && WORD.test(text[end])) end += 1;
  return { kind: 'word', value: text.slice(at, end), end, mark: null };
}

// Le texte découpé : { first (le premier mot, en minuscules, ou le premier signe), names (mots et identifiants entre guillemets), strings (textes entre
// apostrophes) } ; ou { problem } : `unterminated` (un guillemet ou un commentaire qui ne se ferme pas), `several` (une seconde instruction après un « ; »).
export function inspect(text) {
  const names = [];
  const strings = [];
  let first = null;
  let ended = false; // un « ; » a fini l'instruction : ne reste que des blancs et des commentaires
  let at = skip(text, 0);
  while (at >= 0 && at < text.length) {
    if (text[at] === ';') { ended = true; at = skip(text, at + 1); continue; }
    if (ended) return { problem: 'several' };
    const found = token(text, at);
    if (!found) return { problem: 'unterminated' };
    if (found.kind === 'string') strings.push(found.value);
    else if (found.kind !== 'sign') names.push(found.value);
    first ??= found.kind === 'word' ? found.value.toLowerCase() : (found.mark || found.value);
    at = skip(text, found.end);
  }
  return at < 0 ? { problem: 'unterminated' } : { first, names, strings };
}

// Le verdict sur une requête : { problem: null } quand elle peut partir, sinon { problem, table? } avec `problem` : `empty`, `long`, `unterminated`, `several`,
// `kind` (autre chose qu'une lecture) ou `table` (une table interdite, nommée dans `table`).
export function check(text) {
  if (typeof text !== 'string' || text.trim() === '') return { problem: 'empty' };
  if (text.length > STATEMENT_MAX) return { problem: 'long' };
  const seen = inspect(text);
  if (seen.problem) return { problem: seen.problem };
  if (!FIRST_WORDS.has(seen.first)) return { problem: 'kind' };
  const hit = [...seen.names, ...seen.strings].map(name => name.trim()).find(name => FORBIDDEN.some(rule => rule.test(name)));
  return hit ? { problem: 'table', table: hit } : { problem: null };
}

// Vrai quand la requête commence par `INSERT`, `UPDATE` ou `DELETE` : elle ne part pas telle quelle (`GET /sql` ne lit que), la console en fait un aperçu
// (js/console/console-write.js, contrats 6.4 point 46).
export function isWrite(text) {
  if (typeof text !== 'string') return false;
  const seen = inspect(text);
  return !seen.problem && WRITE_WORDS.has(seen.first);
}
