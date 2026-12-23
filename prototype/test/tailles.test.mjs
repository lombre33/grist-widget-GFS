// Les tailles et les formes communes (23/12, changement 7 de l'audit de l'interface du 22/12, contrats 6.4 « Les tailles ») : un bouton, un groupe de boutons, un onglet et un titre de section s'écrivent une
// fois, dans css/controls.css, avec les valeurs du kit. Ici, ce que les feuilles et le code disent ; ce qui est peint, écran par écran, se mesure dans le vrai Grist (labo/run-tailles.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';

const read = path => readFileSync(join(ROOT, path), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rulesOf = css => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => [selector.trim().replace(/\s+/g, ' '), body.trim()]);
const declarations = body => Object.fromEntries(body.split(';').map(line => { const at = line.indexOf(':'); return [line.slice(0, at).trim(), line.slice(at + 1).trim()]; }).filter(([name]) => name));
const own = rulesOf(read('css/controls.css'));
const kit = rulesOf(read('kit/css/composants.css'));
const rule = (rules, start) => { const found = rules.find(([selector]) => selector === start || selector.startsWith(`${start},`)); assert.ok(found, start); return declarations(found[1]); };
// `max(13px, var(--fs-min))` : la taille d'origine, que l'accessibilité renforcée peut monter.
const size = value => value.replace(/^max\((\d+px), var\(--fs-min\)\)$/, '$1');
const others = readdirSync(join(ROOT, 'css')).filter(name => name.endsWith('.css') && name !== 'controls.css').map(name => [name, rulesOf(read(`css/${name}`))]);
const strays = pick => others.flatMap(([name, rules]) => rules.filter(([selector, body]) => pick(selector, declarations(body), name)).map(([selector]) => `${name} : ${selector}`));

test('trois hauteurs de bouton, celles du kit : 30 px dans une fenêtre, 26 px dans une barre, 24 px dans une ligne', () => {
  const tokens = rule(own, ':root');
  assert.deepEqual(tokens, { '--h-line': '24px', '--h-bar': '26px', '--h-win': '30px' });
  const heights = [[rule(own, '.btn'), rule(kit, '.gf-btn-lg'), 'var(--h-win)'], [rule(own, '.btn.sm'), rule(kit, '.gf-btn'), 'var(--h-bar)'], [rule(own, '.btn.xs'), rule(kit, '.gf-btn-sm'), 'var(--h-line)']];
  for (const [mine, wanted, token] of heights) {
    assert.equal(mine['--btn-h'], token);
    assert.equal(tokens[token.slice(4, -1)], wanted['--gf-btn-h'], token);
    assert.equal(mine.padding, wanted.padding, `${token} : le même écart de côté`);
  }
  assert.equal(size(rule(own, '.btn.xs')['font-size']), rule(kit, '.gf-btn-sm')['font-size']);
  assert.equal(rule(own, '.btn')['font-weight'], '600');
});

test('l\'onglet et le titre de section ont les valeurs du kit', () => {
  const tab = rule(own, '.mg-tab'), kitTab = rule(kit, '.gf-tab');
  assert.equal(tab.height, 'var(--h-win)');
  assert.equal(kitTab.height, '30px');
  for (const name of ['padding', 'color', 'border-bottom']) assert.equal(tab[name], kitTab[name], `onglet : ${name}`);
  const title = declarations(own.find(([selector]) => selector.startsWith(':is(') && selector.includes('.sc-h'))[1]), kitTitle = rule(kit, '.gf-section-title');
  for (const name of ['font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-transform', 'color']) assert.equal(size(title[name]), kitTitle[name], `titre de section : ${name}`);
});

test('aucune autre feuille ne donne de hauteur ni d\'écriture à un bouton : la taille se choisit par la classe (`sm`, `xs`)', () => {
  const isButton = selector => selector.split(/,(?![^(]*\))/).some(part => /\.btn(?:\.[\w-]+)*(?::[\w-]+)?$/.test(part.trim()));
  assert.deepEqual(strays((selector, body, name) => name !== 'greyed.css' && isButton(selector) && ['height', 'min-height', 'font-size', 'font-weight', '--btn-h'].some(key => key in body)), []);
  assert.doesNotMatch(others.map(([, rules]) => rules.map(([selector]) => selector).join('\n')).join('\n'), /\.btn\.lg/, 'il n\'y a pas de quatrième taille');
});

test('aucune autre feuille n\'écrit un groupe de boutons collés, un onglet ni un titre de section', () => {
  const list = start => own.find(([selector]) => selector.startsWith(start))[0].replace(/^:is\(|\)$/g, '').split(', ').map(part => part.trim());
  const pieces = [...list('.an-seg'), ...list('.mg-tabs'), ...list('.mg-tab,')];
  const forms = ['height', 'min-height', 'font-size', 'font-weight', 'border-bottom'];
  assert.deepEqual(strays((selector, body, name) => name !== 'acces.css' && selector.split(', ').some(part => pieces.includes(part.trim())) && forms.some(key => key in body)), []);
  const titles = list(':is(.an-lab');
  assert.deepEqual(strays((selector, body) => selector.split(', ').some(part => titles.includes(part.trim())) && ['font-size', 'font-weight', 'text-transform', 'letter-spacing', 'color'].some(key => key in body)), []);
});

test('l\'accessibilité renforcée monte les trois hauteurs à 36 px par les jetons', () => {
  const acces = rulesOf(read('css/acces.css')).find(([selector]) => selector === ':root[data-ambiance="renforcee"]');
  const tokens = declarations(acces[1]);
  assert.equal(tokens['--target'], '36px');
  for (const name of ['--h-line', '--h-bar', '--h-win']) assert.equal(tokens[name], 'var(--target)', name);
});

test('le code ne pose que les trois tailles : `btn`, `btn sm`, `btn xs`', () => {
  const files = dir => readdirSync(join(ROOT, dir)).flatMap(name => (statSync(join(ROOT, dir, name)).isDirectory() ? files(join(dir, name)) : /\.js$/.test(name) ? [join(dir, name)] : []));
  const wrong = files('js').flatMap(file => [...readFileSync(join(ROOT, file), 'utf8').matchAll(/['"`]btn (?:[\w-]+ )*(lg|md|xl|big|small)\b/g)].map(([found]) => `${file} : ${found}`));
  assert.deepEqual(wrong, []);
});
