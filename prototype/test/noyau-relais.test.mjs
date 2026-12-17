// Le noyau du relais : le courtier (`js/broker/broker.js`) et la session d'une app (`js/broker/session.js`), avec tout ce qu'ils importent (leur fermeture). CLAUDE.md : « le courtier reste
// petit, sans bibliothèque, avec ses propres tests » ; il filtre tout ce qu'une app lit et écrit dans le document, donc chaque fichier qui s'y ajoute est du code qu'une relecture de sécurité
// doit lire. Cet essai calcule la fermeture (audit du 15/12, suite du défaut n° 22) et échoue si un fichier s'y ajoute ou en part sans être listé : la liste se change dans le même commit
// que le fichier, après relecture, jamais par hasard (un `import` de plus dans `manifest.js` suffit à y amener un module).
// Les imports statiques et les `export … from` sont suivis ; un `import()` n'y est permis qu'à l'adresse écrite en toutes lettres (jamais calculée : le courtier ne charge pas de code
// d'une adresse lue ailleurs) ; aucun import d'une bibliothèque ni d'une adresse réseau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { ROOT, nodesOf, parse } from './hygiene-mesure.mjs';

const ENTRIES = ['js/broker/broker.js', 'js/broker/session.js'];
// Les fichiers du noyau au 17/12 (main `a738344`) : 20 fichiers qu'on atteint par les imports, 1 965 lignes de code, plus le routeur : 21 fichiers, 1 994 lignes.
const CORE = [
  'js/apps/manifest-carried.js', 'js/apps/manifest-fabrication.js', 'js/apps/manifest-names.js', 'js/apps/manifest-places.js', 'js/apps/manifest-security.js', 'js/apps/manifest.js',
  'js/apps/security-policy.js', 'js/broker/broker.js', 'js/broker/envelope.js', 'js/broker/filter.js', 'js/broker/frames.js', 'js/broker/options-slice.js', 'js/broker/player-sites.js',
  'js/broker/publication.js', 'js/broker/rpc.js', 'js/broker/session.js', 'js/broker/sharing-rules.js', 'js/broker/sharing.js', 'js/broker/startup-reads.js', 'js/broker/table-names.js',
];
// Le routeur n'est importé par personne : script classique, premier de `index.html` (contrats 1.2 ; `boot-guard.test.mjs` garde sa place). Il décide quel cadre est écouté, donc il est du noyau,
// compté dans le total mais à part de la fermeture : `scripts classiques du noyau`.
const CLASSIC_SCRIPTS = ['js/broker/router.js'];
// 1 994 lignes aujourd'hui ; 2 100 laissent un peu de marge sans qu'une première correction de sécurité fasse sauter le plafond (et qu'on prenne l'habitude de le relever).
const MAX_CORE_LINES = 2100;

// Les adresses qu'un fichier importe : [{ kind: 'static' | 'dynamic', specifier: texte | null (calculée) }].
function importsOf(ast) {
  const found = [];
  for (const [node] of nodesOf(ast)) {
    if ((node.type === 'ImportDeclaration' || node.type === 'ExportAllDeclaration' || node.type === 'ExportNamedDeclaration') && node.source) found.push({ kind: 'static', specifier: node.source.value });
    if (node.type === 'ImportExpression') found.push({ kind: 'dynamic', specifier: node.source.type === 'Literal' ? node.source.value : null });
  }
  return found;
}

// La fermeture de `entries` : { files: Map(chemin relatif → lignes de code), faults: [phrases] }. `read(chemin complet)` rend le texte d'un fichier.
function closureOf(entries, read = path => readFileSync(path, 'utf8')) {
  const files = new Map();
  const faults = [];
  const visit = full => {
    const name = relative(ROOT, full);
    if (files.has(name)) return;
    const parsed = parse(read(full));
    if (!parsed) { faults.push(`${name} : illisible pour l'analyse`); return; }
    files.set(name, parsed.codeLines);
    for (const { kind, specifier } of importsOf(parsed.ast)) {
      if (specifier === null) { faults.push(`${name} : un import() à l'adresse calculée (le courtier ne charge pas de code d'une adresse lue ailleurs)`); continue; }
      if (!specifier.startsWith('.')) { faults.push(`${name} : importe « ${specifier} » (le courtier n'a ni bibliothèque ni adresse réseau)`); continue; }
      visit(resolve(dirname(full), specifier));
    }
  };
  for (const entry of entries) visit(join(ROOT, entry));
  return { files, faults };
}

test('le noyau du relais (broker.js, session.js et ce qu\'ils importent) : aucun fichier n\'y entre ni n\'en sort sans que la liste le dise, aucune bibliothèque, aucun import calculé', () => {
  const { files, faults } = closureOf(ENTRIES);
  assert.deepEqual(faults, []);
  const names = [...files.keys()].sort();
  assert.deepEqual(names.filter(name => !CORE.includes(name)), [], 'ce fichier entre dans le noyau du relais : le lire d\'abord (il filtre ce que les apps lisent et écrivent), puis le noter dans CORE (noyau-relais.test.mjs)');
  assert.deepEqual(CORE.filter(name => !files.has(name)), [], 'ce fichier n\'est plus dans le noyau du relais : le retirer de CORE');
  const classic = CLASSIC_SCRIPTS.map(name => {
    const parsed = parse(readFileSync(join(ROOT, name), 'utf8'));
    assert.ok(parsed, `${name} : illisible pour l'analyse`);
    return parsed.codeLines;
  });
  const total = [...files.values(), ...classic].reduce((sum, lines) => sum + lines, 0);
  assert.ok(total <= MAX_CORE_LINES, `le noyau compte ${total} lignes de code (${MAX_CORE_LINES} au plus) : le plafond ne se relève qu'après relecture de sécurité, dans le même commit, avec sa raison écrite ici`);
});

test('la fermeture suit les imports statiques et les re-exports, et refuse une bibliothèque, une adresse réseau et un import() calculé', () => {
  const sources = {
    'a.js': "import { b } from './b.js'; export * from './c.js'; export { d } from './d.js'; import('./e.js'); export const a = 1;",
    'b.js': "import fs from 'node:fs'; import lib from 'https://cdn.example/x.js'; const where = './z.js'; import(where);",
    'c.js': 'export const c = 1;', 'd.js': 'export const d = 1;', 'e.js': 'export const e = 1;',
  };
  const read = path => sources[relative(ROOT, path)] ?? (() => { throw new Error(`fichier inattendu : ${path}`); })();
  const { files, faults } = closureOf(['a.js'], read);
  assert.deepEqual([...files.keys()].sort(), ['a.js', 'b.js', 'c.js', 'd.js', 'e.js']);
  assert.equal(faults.length, 3, JSON.stringify(faults));
  assert.ok(faults.some(fault => /node:fs/.test(fault)) && faults.some(fault => /cdn\.example/.test(fault)) && faults.some(fault => /calculée/.test(fault)));
});
