// La charte demande 4,5:1 en clair et en sombre : les jetons de css/gfs.css, pris par paires texte / fond comme les feuilles de style les emploient.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ratio } from './helpers.mjs';

const css = readFileSync(new URL('../css/gfs.css', import.meta.url), 'utf8');

// Les jetons d'un bloc : « --nom: valeur; ».
function tokens(block) {
  const out = {};
  for (const [, name, value] of block.matchAll(/(--[a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\b/g)) out[name] = value;
  return out;
}
// Le bloc qui suit un sélecteur, accolades comprises.
function blockAfter(selector) {
  const start = css.indexOf(selector);
  assert.notEqual(start, -1, `${selector} absent de gfs.css`);
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth += 1;
    if (css[i] === '}' && --depth === 0) return css.slice(css.indexOf('{', start) + 1, i);
  }
  return '';
}

const light = tokens(blockAfter(':root {'));
const dark = { ...light, ...tokens(blockAfter(':root[data-grist-appearance="dark"] {')) };
const darkSystem = { ...light, ...tokens(blockAfter('@media (prefers-color-scheme: dark)')) };

// [texte, fond] : ce que explorer.css, modules.css et gfs.css posent l'un sur l'autre.
const PAIRS = [
  ['--text', '--surface'], ['--text', '--bg'], ['--text', '--surface-sunken'], ['--text', '--accent-soft'],
  ['--text-muted', '--surface'], ['--text-muted', '--surface-sunken'], ['--text-muted', '--bg'], ['--text-muted', '--accent-soft'],
  ['--accent-ink', '--surface'], ['--accent-ink', '--accent-soft'], ['--on-accent', '--accent-solid'], ['--on-neutral', '--solid-neutral'],
  ['--good', '--good-soft'], ['--good', '--surface'],
  ['--warn-ink', '--warn-soft'], ['--warn-ink', '--surface'],
  ['--danger-ink', '--surface'], ['--danger-ink', '--danger-soft'],
  ['--t-doc-ink', '--t-doc-soft'], ['--t-doc-ink', '--surface'], ['--t-grid-ink', '--t-grid-soft'], ['--t-grid-ink', '--surface'],
  ['--t-slides-ink', '--t-slides-soft'], ['--t-slides-ink', '--surface'], ['--t-pdf-ink', '--t-pdf-soft'], ['--t-pdf-ink', '--surface'],
  ['--t-email-ink', '--t-email-soft'], ['--t-email-ink', '--surface'],
  ['--t-form-ink', '--t-form-soft'], ['--t-form-ink', '--surface'], ['--t-bi-ink', '--t-bi-soft'], ['--t-bi-ink', '--surface'],
  ['--t-agenda-ink', '--t-agenda-soft'], ['--t-agenda-ink', '--surface'],
];

for (const [name, set] of [['clair', light], ['sombre (réglage de Grist)', dark], ['sombre (système)', darkSystem]]) {
  test(`contraste de 4,5:1 au moins en ${name}`, () => {
    const failures = [];
    for (const [text, background] of PAIRS) {
      assert.ok(set[text] && set[background], `jeton absent : ${text} ou ${background}`);
      const value = ratio(set[text], set[background]);
      if (value < 4.5) failures.push(`${text} sur ${background} : ${value.toFixed(2)}:1`);
    }
    assert.deepEqual(failures, []);
  });
}

test('le thème sombre posé par Grist et celui du système disent la même chose', () => {
  for (const key of Object.keys(dark)) assert.equal(darkSystem[key], dark[key], `${key} diffère entre les deux thèmes sombres`);
});
