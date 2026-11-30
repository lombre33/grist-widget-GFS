// « null » dans les fenêtres du guide (retour du porteur, 30/11 : des « null » entre les champs de « Modifier la démarche ») : `replaceChildren(null)` écrit le mot
// dans la page. Les corps de fenêtre du guide se remplissent par `fill` (js/guide/guide-fill.js), qui écarte ce qui n'existe pas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fill } from '../js/guide/guide-fill.js';

test('fill écarte null, undefined et false, aplatit les listes', () => {
  let got = null;
  fill({ replaceChildren: (...kids) => { got = kids; } }, 'a', null, undefined, false, ['b', null], 'c');
  assert.deepEqual(got, ['a', 'b', 'c']);
});

test('aucun corps de fenêtre du guide ne se remplit sans passer par fill', () => {
  for (const file of ['guide-edit-window', 'guide-setup', 'guide-types-window', 'guide-window']) {
    const source = readFileSync(new URL(`../js/guide/${file}.js`, import.meta.url), 'utf8');
    assert.ok(!/(body|refs\.body)\.replaceChildren\(/.test(source), `${file} : le corps se remplit par fill`);
  }
});
