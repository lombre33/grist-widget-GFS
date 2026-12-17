// L'analyse du code que `hygiene.test.mjs` fait des seuils de l'outil d'audit (cahier 3.3, point 1) : lire un fichier, compter ses lignes de code, la longueur et la complexité
// de chaque fonction. Du code sans essai ici : les essais sont dans `hygiene.test.mjs` (js/ et transfer/, au seuil) et `hygiene-atelier.test.mjs` (le moteur de l'Atelier PDF,
// sous une liste datée qui ne peut que diminuer).
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';

export const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
export const MAX_FILE_LINES = 600;
export const MAX_FUNCTION_LINES = 80;
export const MAX_COMPLEXITY = 15;

// L'alerte de taille (17/12, décidée avec l'audit) : un fichier à 90 % du plafond (540 lignes de code) se coupe avant d'y arriver, pas le jour où `hygiene.test.mjs` échoue.
export const WATCH_LINES = Math.ceil(MAX_FILE_LINES * 0.9);

export const FUNCTION = /Function/;
const BRANCHES = new Set(['IfStatement', 'ForStatement', 'ForInStatement', 'ForOfStatement', 'WhileStatement', 'DoWhileStatement', 'ConditionalExpression', 'CatchClause', 'LogicalExpression']);

// Les fichiers sous `dir` (relatif à prototype/) dont le nom finit par `ending`, en ordre.
export function filesUnder(dir, endings) {
  const out = [];
  const scan = path => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      const full = join(path, entry.name);
      if (entry.isDirectory()) scan(full);
      else if (endings.some(ending => entry.name.endsWith(ending)) && !entry.name.endsWith('.min.js')) out.push(full);
    }
  };
  try { scan(join(ROOT, dir)); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  return out;
}

// Le fichier lu comme module, sinon comme script (`transfer/transfer.js` n'en est pas un) : { ast, codeLines }.
export function parse(source) {
  for (const sourceType of ['module', 'script']) {
    const tokens = [];
    try {
      const ast = acorn.parse(source, { ecmaVersion: 'latest', sourceType, locations: true, onToken: tokens, allowHashBang: true });
      const lines = new Set();
      for (const token of tokens) if (token.type !== acorn.tokTypes.eof) for (let line = token.loc.start.line; line <= token.loc.end.line; line++) lines.add(line); // la fin du fichier n'est pas du code
      return { ast, codeLines: lines.size };
    } catch (error) { if (sourceType === 'script') throw error; }
  }
  return null;
}

// Les nœuds enfants d'un nœud.
export function children(node) {
  const out = [];
  for (const [key, value] of Object.entries(node)) {
    if (key === 'loc') continue;
    for (const item of Array.isArray(value) ? value : [value]) if (item && typeof item.type === 'string') out.push(item);
  }
  return out;
}

// Tous les nœuds, le parent avec chacun : [node, parent].
export function nodesOf(ast) {
  const out = [];
  const visit = (node, parent) => { out.push([node, parent]); for (const child of children(node)) visit(child, node); };
  visit(ast, null);
  return out;
}

// La complexité de McCabe du corps propre d'une fonction (une fonction interne se compte à part).
export function complexity(fn) {
  let total = 1;
  const visit = (node, top) => {
    if (!top && FUNCTION.test(node.type)) return;
    if (BRANCHES.has(node.type) || (node.type === 'SwitchCase' && node.test) || (node.type === 'AssignmentExpression' && /^(&&|\|\||\?\?)=$/.test(node.operator))) total++;
    for (const child of children(node)) visit(child, false);
  };
  visit(fn, true);
  return total;
}

// Les lignes d'une fonction : de la première à la dernière ; pour une fonction appelée aussitôt, sans celles des fonctions qu'elle contient.
export function lengthOf(fn, parent) {
  const whole = fn.loc.end.line - fn.loc.start.line + 1;
  if (!parent || parent.type !== 'CallExpression' || parent.callee !== fn) return whole;
  const inner = new Set();
  const visit = node => {
    for (const child of children(node)) {
      if (FUNCTION.test(child.type)) { for (let line = child.loc.start.line; line <= child.loc.end.line; line++) inner.add(line); } else visit(child);
    }
  };
  visit(fn);
  return whole - inner.size;
}

// Ce que mesure l'analyse sous `dirs` (relatifs à prototype/) : { files: [{ name, codeLines }], functions: [{ name, file, line, fn, length, complexity }], unreadable: [name] }.
export function measure(dirs) {
  const out = { files: [], functions: [], unreadable: [] };
  for (const file of dirs.flatMap(dir => filesUnder(dir, ['.js', '.mjs']))) {
    const name = relative(ROOT, file);
    const parsed = parse(readFileSync(file, 'utf8'));
    if (!parsed) { out.unreadable.push(name); continue; }
    out.files.push({ name, codeLines: parsed.codeLines });
    for (const [node, parent] of nodesOf(parsed.ast)) {
      if (FUNCTION.test(node.type)) out.functions.push({ name, file: name, line: node.loc.start.line, fn: node.id ? node.id.name : '(sans nom)', length: lengthOf(node, parent), complexity: complexity(node) });
    }
  }
  return out;
}

// Les fichiers de `sizes` (Map ou objet : chemin → lignes de code) à `from` lignes ou plus, les plus gros d'abord : [{ name, lines }].
export function nearCeiling(sizes, from = WATCH_LINES) {
  return Object.entries(sizes instanceof Map ? Object.fromEntries(sizes) : sizes).filter(([, lines]) => lines >= from)
    .map(([name, lines]) => ({ name, lines })).sort((a, b) => b.lines - a.lines || a.name.localeCompare(b.name));
}

// Les lignes de code de chaque fichier .js / .mjs sous `dirs` (relatifs à prototype/) : { chemin relatif : lignes }.
export function codeSizes(dirs) {
  const sizes = {};
  for (const file of dirs.flatMap(dir => filesUnder(dir, ['.js', '.mjs']))) {
    const parsed = parse(readFileSync(file, 'utf8'));
    if (parsed) sizes[relative(ROOT, file)] = parsed.codeLines;
  }
  return sizes;
}
