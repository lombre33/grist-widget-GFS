// Le grisé (23/12, changement 5 de l'audit de l'interface du 22/12, contrats 6.4 point 53) : un seul rendu, écrit une fois (css/greyed.css), avec les valeurs du kit. Ici, ce que les
// feuilles disent ; le contraste de ce qui est grisé, écran par écran, se mesure dans le vrai Grist (labo/run-grise.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';

const read = path => readFileSync(join(ROOT, path), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
// Les règles d'une feuille : [sélecteur, déclarations], une règle dans un `@media` ou un `@container` comprise.
const rulesOf = css => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => [selector.trim().replace(/\s+/g, ' '), body.trim()]);
const declarations = body => Object.fromEntries(body.split(';').map(line => line.split(':').map(part => part.trim())).filter(pair => pair.length === 2));
const greyed = rulesOf(read('css/greyed.css'));
const kit = rulesOf(read('kit/css/composants.css'));

test('le grisé de GFS a les valeurs de celui du kit, une à une', () => {
  const [, wanted] = kit.find(([selector]) => selector.startsWith('.gf-greyed, .gf-greyed:hover'));
  const [, own] = greyed[0];
  assert.deepEqual(declarations(own), declarations(wanted), 'css/greyed.css et kit/css/composants.css (`.gf-greyed`) disent la même chose');
  const [, part] = greyed[1];
  for (const [name, value] of Object.entries(declarations(part))) assert.equal(value, declarations(wanted)[name], `une ligne ou un segment : ${name}`);
});

test('les morceaux d\'un ensemble (lignes, segments, icônes seules) sont les mêmes des deux côtés : écartés de la première règle, pris par la seconde', () => {
  const left = greyed[0][0].match(/:not\(#_, \.an-ot, ([^)]*)\)/)[1];
  const right = greyed[1][0].match(/:is\(([^)]*)\)/)[1];
  assert.equal(left, right);
});

test('aucune autre feuille n\'écrit un grisé : ni `aria-disabled`, ni `:disabled`, ni pointeur « interdit »', () => {
  const allowed = new Set(['.fp-nav:disabled']); // la flèche d'un carrousel, au bout de sa course : cachée, elle ne dit rien d'indisponible
  const strays = [];
  for (const file of readdirSync(join(ROOT, 'css')).filter(name => name.endsWith('.css') && name !== 'greyed.css')) {
    for (const [selector, body] of rulesOf(read(`css/${file}`))) {
      if (allowed.has(selector)) continue;
      if (/\[aria-disabled="true"\]|:disabled\b/.test(selector) || /cursor:\s*not-allowed/.test(body)) strays.push(`${file} : ${selector}`);
    }
  }
  assert.deepEqual(strays, [], 'le rendu du grisé vit dans css/greyed.css');
});

test('jamais d\'opacité sur un texte grisé : seulement sur une vignette ou une pastille de couleur', () => {
  const faded = greyed.filter(([, body]) => /opacity:\s*0?\.\d/.test(body)).map(([selector]) => selector);
  assert.deepEqual(faded, ['.an-ot[aria-disabled="true"]', '.tp-card[aria-disabled="true"] .tp-img, .ap-card.is-locked .ap-shot']);
});

test('la feuille du grisé vient après celles des fenêtres, avant « Accessibilité renforcée »', () => {
  const sheets = [...readFileSync(join(ROOT, 'index.html'), 'utf8').matchAll(/<link rel="stylesheet" href="([^"?]+)/g)].map(found => found[1]);
  assert.deepEqual(sheets.slice(-2), ['css/greyed.css', 'css/acces.css']);
});
