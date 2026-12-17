// Le moteur de l'Atelier PDF (`prototype/atelier/`, le cadre isolé où tournent pdf-lib, pdf.js et docx) sous le même garde-fou de taille que `js/` et `transfer/` (audit du 15/12,
// défaut n° 22 : « hors du garde-fou » ; les seuils sont ceux de `hygiene.test.mjs` : 600 lignes de code par fichier, 80 lignes par fonction, complexité 15).
//
// Le moteur a de la dette que `js/` n'a pas : onze fonctions dépassent un seuil (relevé du 17/12, main `a738344`, la règle de `hygiene.test.mjs` : une fonction appelée aussitôt
// ne compte que ses propres lignes). Elle est écrite ci-dessous, avec ce qu'elle vaut AUJOURD'HUI, et ne peut que diminuer :
//   - une fonction qui dépasse un seuil sans être dans la liste fait échouer l'essai (on n'ajoute pas de dette) ;
//   - une fonction de la liste qui GRANDIT (plus de lignes, plus de complexité) fait échouer l'essai ;
//   - une fonction de la liste qui rapetisse, tout en restant au-dessus du seuil, fait échouer l'essai jusqu'à ce que son chiffre baisse dans la liste (la marche ne se perd pas) ;
//   - une fonction de la liste qui passe sous les seuils (ou qui n'existe plus sous ce nom) fait échouer l'essai jusqu'à ce que sa ligne soit retirée.
// Aucun fichier du moteur ne dépasse 600 lignes de code (le plus gros, `moteur.js`, en a 471) : pas de dette de ce côté.
// Le chiffre d'une mesure n'est écrit que s'il dépasse son seuil ; l'autre se tient au seuil ordinaire.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_COMPLEXITY, MAX_FILE_LINES, MAX_FUNCTION_LINES, measure } from './hygiene-mesure.mjs';

// « fichier fonction » → ce qui dépasse. Plusieurs fonctions de même nom dans un fichier se jugent ensemble (la plus grande de chaque mesure).
const DEBT = Object.freeze({
  'atelier/compress.js describe': { complexity: 26 },
  'atelier/edits.js (sans nom)': { complexity: 21 },
  'atelier/edits.js cleanOne': { complexity: 36 },
  'atelier/forms.js describe': { complexity: 24 },
  'atelier/forms.js put': { complexity: 24 },
  'atelier/moteur.js (sans nom)': { length: 106 },
  'atelier/moteur.js makePdf': { complexity: 22 },
  'atelier/moteur.js marksOf': { complexity: 25 },
  'atelier/moteur.js pagesOf': { complexity: 20 },
  'atelier/moteur.js receive': { complexity: 30 },
  'atelier/retext-write.js clean': { complexity: 16 },
});

// Ce que l'analyse trouve, par « fichier fonction » : la plus grande longueur et la plus grande complexité.
function worstByName(functions) {
  const worst = new Map();
  for (const fn of functions) {
    const key = `${fn.file} ${fn.fn}`;
    const seen = worst.get(key) || { length: 0, complexity: 0, line: fn.line };
    worst.set(key, { length: Math.max(seen.length, fn.length), complexity: Math.max(seen.complexity, fn.complexity), line: Math.min(seen.line, fn.line) });
  }
  return worst;
}

// Les défauts du moteur au regard de la liste : une phrase chacun.
function faults(measured, debt = DEBT) {
  const found = [];
  for (const name of measured.unreadable) found.push(`${name} : illisible pour l'analyse`);
  for (const file of measured.files) if (file.codeLines > MAX_FILE_LINES) found.push(`${file.name} : ${file.codeLines} lignes de code (${MAX_FILE_LINES} au plus)`);
  const worst = worstByName(measured.functions);
  for (const [key, now] of worst) {
    const allowed = debt[key] || {};
    const where = `${key.split(' ')[0]}:${now.line} ${key.slice(key.indexOf(' ') + 1)}`;
    const limits = [['length', 'lignes', MAX_FUNCTION_LINES], ['complexity', 'complexité', MAX_COMPLEXITY]];
    for (const [metric, word, threshold] of limits) {
      const ceiling = Math.max(allowed[metric] || 0, threshold);
      if (now[metric] > ceiling) found.push(`${where} : ${word} ${now[metric]}, ${allowed[metric] ? `la liste en tolère ${allowed[metric]}` : `${threshold} au plus`} (on découpe, on n'ajoute pas de dette)`);
      else if (allowed[metric] && now[metric] > threshold && now[metric] < allowed[metric]) found.push(`${where} : ${word} ${now[metric]} (la liste dit ${allowed[metric]}) : baissez le chiffre de la liste à ${now[metric]}`);
    }
  }
  for (const [key, allowed] of Object.entries(debt)) {
    const now = worst.get(key);
    const stillOver = now && ((allowed.length && now.length > MAX_FUNCTION_LINES) || (allowed.complexity && now.complexity > MAX_COMPLEXITY));
    if (!now) found.push(`« ${key} » n'existe plus sous ce nom : retirez sa ligne de la liste`);
    else if (!stillOver) found.push(`« ${key} » est passée sous les seuils : retirez sa ligne de la liste`);
  }
  return found;
}

test('le moteur de l\'Atelier PDF : aucun fichier au-dessus de 600 lignes, et sa dette de taille (onze fonctions) ne peut que diminuer', () => {
  assert.deepEqual(faults(measure(['atelier'])), [], 'on découpe, on ne relève pas le seuil ; ce qui baisse se note dans la liste de hygiene-atelier.test.mjs');
});

test('le garde voit une dette nouvelle, une dette qui grandit, une dette qui baisse sans être notée, une dette payée et une fonction disparue', () => {
  const file = name => ({ name, codeLines: 100 });
  const fn = (name, length, complexity, line = 1) => ({ name: 'atelier/x.js', file: 'atelier/x.js', fn: name, line, length, complexity });
  const measured = fns => ({ files: [file('atelier/x.js')], functions: fns, unreadable: [] });
  const debt = { 'atelier/x.js big': { length: 100 }, 'atelier/x.js twisted': { complexity: 30 } };
  assert.deepEqual(faults(measured([fn('big', 100, 1), fn('twisted', 10, 30)]), debt), [], 'tel quel : rien à dire');
  assert.equal(faults(measured([fn('big', 100, 1), fn('twisted', 10, 30), fn('fresh', 81, 1)]), debt).length, 1, 'une fonction nouvelle au-dessus du seuil');
  assert.equal(faults(measured([fn('big', 101, 1), fn('twisted', 10, 30)]), debt).length, 1, 'une dette qui grandit');
  assert.equal(faults(measured([fn('big', 90, 1), fn('twisted', 10, 30)]), debt).length, 1, 'une dette qui baisse sans que la liste le dise');
  assert.equal(faults(measured([fn('big', 80, 1), fn('twisted', 10, 30)]), debt).length, 1, 'une dette payée : sa ligne se retire');
  assert.equal(faults(measured([fn('twisted', 10, 30)]), debt).length, 1, 'une fonction de la liste qui n\'existe plus');
  assert.equal(faults(measured([fn('big', 100, 16), fn('twisted', 10, 30)]), debt).length, 1, 'la complexité d\'une fonction listée pour sa longueur reste tenue au seuil ordinaire');
  assert.equal(faults({ files: [{ name: 'atelier/y.js', codeLines: 601 }], functions: [], unreadable: [] }, {}).length, 1, 'un fichier au-dessus de 600 lignes');
});
