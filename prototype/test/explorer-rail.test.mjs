// La barre de l'explorateur couchée quand la console fixée en bas ne laisse à la scène que moins de 320 px (23/12, vu à 700 × 400 : ses sept boutons passaient sur le panneau).
// La règle de hauteur de css/explorer.css ne lit que la fenêtre ; le panneau pose `data-cs-short` (js/console/console-dock.js) et la feuille redit les mêmes règles
// derrière lui. Ce qui est redit doit rester le même : un essai le garde.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const css = readFileSync(fileURLToPath(new URL('../css/explorer.css', import.meta.url)), 'utf8');
const media = css.match(/@media \(max-width: 519px\), \(max-height: 319px\) \{\n([\s\S]*?)\n\}\n/);
const squash = text => text.replace(/\s+/g, ' ').trim();

test('les règles de la barre couchée par la hauteur de la fenêtre et celles du panneau bas sont les mêmes', () => {
  assert.ok(media, 'le bloc de la barre couchée (sous 520 px de large ou 320 px de haut) existe');
  const rules = media[1].split('\n').map(line => line.trim()).filter(Boolean);
  const redit = css.split('\n').filter(line => line.startsWith('body[data-cs-short] ')).map(line => line.replace('body[data-cs-short] ', '').trim());
  assert.deepEqual(redit.map(squash), rules.map(squash), 'la liste derrière `body[data-cs-short]` doit redire, règle pour règle, celle du bloc @media');
});

test('le panneau pose et retire data-cs-short', () => {
  const dock = readFileSync(fileURLToPath(new URL('../js/console/console-dock.js', import.meta.url)), 'utf8');
  assert.match(dock, /body\.dataset\.csShort = ''/);
  assert.match(dock, /delete body\.dataset\.csShort/);
  assert.match(dock, /delete stage\.ownerDocument\.body\.dataset\.csShort/);
});
