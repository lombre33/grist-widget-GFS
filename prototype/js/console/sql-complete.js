// La complétion par Tab de la requête SQL (retour du porteur du 23/12 : « de l'auto-complétion dans la console »). Tab complète le mot que le curseur touche
// avec ce que la console connaît du document : les tables après `FROM`, `JOIN`, `INTO`, `UPDATE` ; les colonnes de la table après « Table. » ; sinon les
// colonnes, les tables et les mots de SQL. Un seul choix s'écrit ; plusieurs, jusqu'où ils se ressemblent, puis la liste. Casse et accents ne comptent pas pour
// chercher ; un nom qui a besoin de guillemets s'écrit entre guillemets (js/console/console-window.js `sqlName`). Pur : le document est donné
// (js/console/console-schema.js `readSchema`).

import { normalize } from '../ui/search.js';

const KEYWORDS = ['select', 'from', 'where', 'group by', 'order by', 'having', 'limit', 'offset', 'join', 'left join', 'inner join', 'on', 'as', 'and', 'or',
  'not',
  'null', 'like', 'in', 'between', 'distinct', 'union', 'with', 'values', 'insert into', 'update', 'set', 'delete from', 'case', 'when', 'then', 'else', 'end',
    'count',
  'sum', 'avg', 'min', 'max', 'asc', 'desc', 'is'];
const TABLE_AFTER = new Set(['from', 'join', 'into', 'update', 'table']);
const PLAIN = /^[A-Za-z_][A-Za-z0-9_]*$/;
const WORD = /[\p{L}\p{N}_]/u;

// Le mot que le curseur touche : { start (où le mot, guillemet ouvrant compris, commence), prefix (ce qui est tapé du nom), quoted }, ou null quand le curseur
// ne suit ni un mot, ni un guillemet ouvert, ni un point.
function wordAt(before) {
  if ((before.split('"').length - 1) % 2 === 1) {
    const open = before.lastIndexOf('"');
    return { start: open, prefix: before.slice(open + 1), quoted: true };
  }
  let start = before.length;
  while (start > 0 && WORD.test(before[start - 1])) start--;
  if (start === before.length && before[start - 1] !== '.') return null;
  return { start, prefix: before.slice(start), quoted: false };
}

// La table que « Table. » désigne juste avant le mot, ou ''.
function qualifierOf(before, start) {
  const found = /(?:"([^"]+)"|([\p{L}\p{N}_]+))\.$/u.exec(before.slice(0, start));
  return found ? (found[1] || found[2]) : '';
}

function commonPrefix(names) {
  const chars = names.map(name => Array.from(name));
  let length = 0;
  while (length < chars[0].length && chars.every(each => length < each.length && normalize(each[length]) === normalize(chars[0][length]))) length++;
  return chars[0].slice(0, length).join('');
}

// Les noms que le mot peut devenir : [{ name, kind: 'table' | 'column' | 'keyword' }].
function pool(before, word, schema) {
  const qualifier = qualifierOf(before, word.start);
  if (qualifier) {
    const table = schema.find(each => normalize(each.name) === normalize(qualifier));
    return table ? table.columns.map(column => ({ name: column.name, kind: 'column' })) : [];
  }
  const previous = (/([A-Za-z]+)\s*$/.exec(before.slice(0, word.start)) || [])[1];
  const tables = schema.map(table => ({ name: table.name, kind: 'table' }));
  if (previous && TABLE_AFTER.has(previous.toLowerCase())) return tables;
  const seen = new Set();
  const columns = schema.flatMap(table => table.columns).filter(column => !seen.has(column.name) &&
    seen.add(column.name)).map(column => ({ name: column.name, kind: 'column' }));
  const words = word.quoted ? [] : KEYWORDS.map(name => ({ name, kind: 'keyword' }));
  return [...columns, ...tables, ...words];
}

// Ce que le mot devient quand il se complète : le nom écrit, tel que la requête le lira. Un seul choix s'écrit en entier (un mot de SQL en capitales si le mot
// tapé l'était) ; plusieurs, jusqu'où ils se ressemblent, sans guillemets sauf si ce qui est écrit en a besoin.
function writtenName(word, names, list, nameOf) {
  const unique = names.length === 1 ? list.find(entry => entry.name === names[0]) : null;
  const common = commonPrefix(names);
  if (!unique) return word.quoted || !PLAIN.test(common) ? `"${common}` : common;
  if (unique.kind === 'keyword') return word.prefix !== '' && word.prefix === word.prefix.toUpperCase() &&
    word.prefix !== word.prefix.toLowerCase() ? unique.name.toUpperCase() : unique.name;
  return word.quoted ? `"${unique.name.replace(/"/g, '""')}"` : nameOf(unique.name);
}

// Complète le mot au curseur. `schema` : [{ name, columns: [{ name }] }] ; `nameOf(nom)` : le nom prêt à être écrit (entre guillemets quand il le faut). Rend {
// text, caret, options, changed } : `options` liste les noms quand plusieurs restent et que rien de plus ne s'écrit.
export function completeSql(text, caret, schema, nameOf) {
  const before = text.slice(0, caret);
  const stay = { text, caret, options: [], changed: false };
  const word = wordAt(before);
  if (!word) return stay;
  const wanted = normalize(word.prefix);
  const list = pool(before, word, schema).filter(entry => normalize(entry.name).startsWith(wanted));
  if (!list.length) return stay;
  const names = [...new Set(list.map(entry => entry.name))];
  if (names.length > 1 && normalize(commonPrefix(names)).length <= wanted.length) return { ...stay, options: names };
  const written = writtenName(word, names, list, nameOf);
  const end = names.length === 1 && word.quoted && text[caret] === '"' ? caret + 1 : caret;
  const next = `${text.slice(0, word.start)}${written}${text.slice(end)}`;
  return { text: next, caret: word.start + written.length, options: [], changed: next !== text };
}
