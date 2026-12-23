// Lire un `INSERT`, un `UPDATE` ou un `DELETE` tapé dans la console (contrats 6.4 point 46). Grist ne rend `/sql` qu'à qui lit (`SELECT`, `WITH`) : une
// modification ne part jamais telle quelle. La console la découpe ici en ses morceaux (la table, les colonnes, les valeurs ou les expressions, la condition),
// et js/console/console-write-plan.js fait de ces morceaux une lecture que SQLite sait faire, d'où viennent les lignes concernées. Rien n'est évalué ici : les
// expressions (`n + 1`, `upper(Nom)`, `(SELECT …)`) restent du texte que SQLite, côté Grist, calcule ; ce découpage ne fait que les situer, avec le même
// découpage en mots que la garde (js/console/console-guard.js : guillemets, crochets et commentaires reconnus), et ne regarde que le niveau des parenthèses.
//
// Ce qui se lit : `INSERT INTO t (a, b) VALUES (…), (…)`, `INSERT INTO t (a, b) SELECT …`, `UPDATE t SET a = …, b = … [WHERE …]`, `DELETE FROM t [WHERE …]`.
// Le reste d'SQLite (`INSERT OR REPLACE`, `ON CONFLICT`, `RETURNING`, `UPDATE … FROM`, `ORDER BY`, `LIMIT`, une table précédée d'un schéma) se dit « pas
// géré » avec le mot en cause : rien de ce qui n'est pas compris n'est deviné.

import { inspect, skip, token } from './console-guard.js';

// Les mots et signes de la requête, dans l'ordre : { kind, value, start, end, depth } (`depth` : le nombre de parenthèses ouvertes autour). Rend `null` quand
// une parenthèse ne se ferme pas ou se ferme de trop, ou qu'un guillemet ne se ferme pas. Le « ; » final finit la liste.
export function tokens(text) {
  const list = [];
  let depth = 0;
  let at = skip(text, 0);
  while (at >= 0 && at < text.length) {
    const found = token(text, at);
    if (!found) return null;
    if (found.kind === 'sign' && found.value === ';') break;
    if (found.kind === 'sign' && found.value === ')') depth -= 1;
    if (depth < 0) return null;
    list.push({ ...found, start: at, depth });
    if (found.kind === 'sign' && found.value === '(') depth += 1;
    at = skip(text, found.end);
  }
  return at < 0 || depth !== 0 ? null : list;
}

const word = (tok, name) => Boolean(tok) && tok.kind === 'word' && tok.value.toLowerCase() === name;
const sign = (tok, ch) => Boolean(tok) && tok.kind === 'sign' && tok.value === ch;
const isName = tok => Boolean(tok) && (tok.kind === 'word' || tok.kind === 'name');
const syntax = detail => ({ problem: 'syntax', detail });
const unsupported = detail => ({ problem: 'unsupported', detail });

// Le texte des jetons [from, to) tel que la personne l'a tapé.
const sliceOf = (text, list, from, to) => text.slice(list[from].start, list[to - 1].end);

// Les morceaux [from, to) séparés par une virgule qui se trouve à la profondeur `depth` : [[a, b), …].
function splitAt(list, from, to, depth) {
  const parts = [];
  let begin = from;
  for (let i = from; i < to; i += 1) {
    if (sign(list[i], ',') && list[i].depth === depth) { parts.push([begin, i]); begin = i + 1; }
  }
  parts.push([begin, to]);
  return parts;
}

// L'indice du premier mot `name` au niveau le plus haut dans [from, to), ou -1.
const findWord = (list, from, to, name) => {
  for (let i = from; i < to; i += 1) if (list[i].depth === 0 && word(list[i], name)) return i;
  return -1;
};

// La table qui commence au jeton `at` : { table, next }, ou un refus (un nom précédé d'un schéma, `main.t`, n'est pas géré).
function tableAt(list, at) {
  if (!isName(list[at])) return syntax('table');
  if (sign(list[at + 1], '.')) return unsupported(`${list[at].value}.`);
  return { table: list[at].value, next: at + 1 };
}

// Un mot qui n'a pas de sens ici : `UPDATE … FROM`, `RETURNING`, `ORDER BY`, `LIMIT` au niveau le plus haut dans [from, to) ; rend le mot, ou ''.
function strayWord(list, from, to) {
  for (let i = from; i < to; i += 1) {
    const tok = list[i];
    if (tok.depth === 0 && tok.kind === 'word' && ['from', 'returning', 'order', 'limit'].includes(tok.value.toLowerCase())) return tok.value.toLowerCase();
  }
  return '';
}

// Les colonnes `(a, b)` qui commencent au jeton `at` : { columns, next } (columns : null quand il n'y a pas de parenthèse), ou un refus.
function columnList(list, at) {
  if (!sign(list[at], '(')) return { columns: null, next: at };
  const close = list.findIndex((tok, i) => i > at && sign(tok, ')') && tok.depth === 0);
  const parts = splitAt(list, at + 1, close, 1);
  if (parts.some(([a, b]) => b - a !== 1 || !isName(list[a]))) return syntax('columns');
  return { columns: parts.map(([a]) => list[a].value), next: close + 1 };
}

// Les groupes `(…), (…)` d'un `VALUES` depuis le jeton `at` : [[expressions], …], ou un refus (`ON CONFLICT`, `RETURNING` après les valeurs, un groupe vide).
function valueGroups(text, list, at) {
  const rows = [];
  let k = at;
  for (;;) {
    if (!sign(list[k], '(')) return syntax('values');
    const close = list.findIndex((tok, i) => i > k && sign(tok, ')') && tok.depth === 0);
    const items = splitAt(list, k + 1, close, 1);
    if (items.some(([a, b]) => b <= a)) return syntax('values');
    rows.push(items.map(([a, b]) => sliceOf(text, list, a, b)));
    k = close + 1;
    if (k >= list.length) return rows;
    if (!sign(list[k], ',')) return unsupported(list[k].value);
    k += 1;
  }
}

function parseInsert(text, list) {
  if (word(list[1], 'or')) return unsupported('or');
  if (!word(list[1], 'into')) return syntax('into');
  const found = tableAt(list, 2);
  if (found.problem) return found;
  const cols = columnList(list, found.next);
  if (cols.problem) return cols;
  const head = list[cols.next];
  if (word(head, 'default')) return unsupported('default values');
  if (word(head, 'select') || word(head, 'with')) return { kind: 'insert', table: found.table, columns: cols.columns, values: null,
    select: sliceOf(text, list, cols.next, list.length) };
  if (!word(head, 'values')) return syntax('values');
  const rows = valueGroups(text, list, cols.next + 1);
  return rows.problem ? rows : { kind: 'insert', table: found.table, columns: cols.columns, values: rows, select: null };
}

// `SET a = expr, b = expr` : [{ column, expr }], ou un refus.
function setList(text, list, from, to) {
  const sets = [];
  for (const [a, b] of splitAt(list, from, to, 0)) {
    if (b - a < 3 || !isName(list[a]) || !sign(list[a + 1], '=')) return syntax('set');
    sets.push({ column: list[a].value, expr: sliceOf(text, list, a + 2, b) });
  }
  return sets;
}

// La condition qui suit le mot WHERE à l'indice `at` (-1 : pas de condition) : texte, '' ou un refus.
function whereOf(text, list, at) {
  if (at < 0) return '';
  return at + 1 >= list.length ? syntax('where') : sliceOf(text, list, at + 1, list.length);
}

function parseUpdate(text, list) {
  if (word(list[1], 'or')) return unsupported('or');
  const found = tableAt(list, 1);
  if (found.problem) return found;
  if (!word(list[found.next], 'set')) return syntax('set');
  const stray = strayWord(list, found.next + 1, list.length);
  if (stray) return unsupported(stray);
  const at = findWord(list, found.next + 1, list.length, 'where');
  const sets = setList(text, list, found.next + 1, at < 0 ? list.length : at);
  if (sets.problem) return sets;
  const where = whereOf(text, list, at);
  return where.problem ? where : { kind: 'update', table: found.table, sets, where };
}

function parseDelete(text, list) {
  if (!word(list[1], 'from')) return syntax('from');
  const found = tableAt(list, 2);
  if (found.problem) return found;
  const stray = strayWord(list, found.next, list.length);
  if (stray) return unsupported(stray);
  if (found.next >= list.length) return { kind: 'delete', table: found.table, where: '' };
  if (!word(list[found.next], 'where')) return syntax('where');
  const where = whereOf(text, list, found.next);
  return where.problem ? where : { kind: 'delete', table: found.table, where };
}

// Rend { kind: 'insert' | 'update' | 'delete', table, … } ou { problem: 'syntax' | 'unsupported' | 'kind', detail }. `insert` : { columns (ou null), values
// (les expressions de chaque ligne) ou select (le texte de la lecture) } ; `update` : { sets: [{ column, expr }], where } ; `delete` : { where } (`where` : ''
// sans condition).
export function parseWrite(text) {
  const seen = inspect(text);
  if (seen.problem) return { problem: seen.problem, detail: '' };
  const list = tokens(text);
  if (!list || !list.length) return syntax('');
  if (word(list[0], 'insert')) return parseInsert(text, list);
  if (word(list[0], 'update')) return parseUpdate(text, list);
  if (word(list[0], 'delete')) return parseDelete(text, list);
  return { problem: 'kind', detail: '' };
}
