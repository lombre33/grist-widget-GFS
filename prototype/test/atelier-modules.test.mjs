// Les modules de l'atelier PDF se chargent ensemble (demande du porteur du 08/12) : chaque `import { nom }` trouve son export. Le module ne se charge qu'au premier clic
// (js/shell/atelier-entry.js) : un nom d'export oublié ne se verrait qu'à ce clic, dans le navigateur (« does not provide an export named… »). Ce test le voit avant.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';

test('chaque module de js/atelier/ se charge, avec tous ses imports', async () => {
  const folder = new URL('../js/atelier/', import.meta.url);
  const names = readdirSync(folder).filter(name => name.endsWith('.js')).sort();
  assert.ok(names.length >= 10, names.join(', '));
  for (const name of names) await assert.doesNotReject(import(new URL(name, folder).href), name);
});

test('la porte du module se charge aussi, et crée le contrôle de l\'atelier', async () => {
  const { createAtelier } = await import('../js/atelier/atelier-control.js');
  assert.equal(typeof createAtelier, 'function');
  const door = await import('../js/shell/atelier-entry.js');
  assert.equal(typeof door.openAtelier, 'function');
});
