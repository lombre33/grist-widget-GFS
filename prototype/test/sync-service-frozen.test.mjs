// Le moteur de partage (kit/js/synchro/, 5.11.0 et suivantes) gèle une table dont une colonne envoyée a été renommée ou supprimée dans Grist : elle n'envoie plus rien tant que son export n'est pas remis
// d'accord, et seule la boucle de rattrapage de la page d'un propriétaire s'en charge, si l'hôte lui donne le gestionnaire (`startAutoCatchUp(onDone, { frozen })`). GFS n'a aucun écran qui appelle
// `repairRenames` : sans ce gestionnaire, une table gelée resterait gelée pour toujours, sans un mot. Cet essai garde le branchement de js/sharing/sync-service.js ; la reprise elle-même (une colonne renommée
// suivie, une table dégelée) est mesurée par les essais du moteur (test/synchro-*) et, dans un vrai Grist, par ceux de Sync+ (`ONLY_RENAME=1`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const service = readFileSync(join(ROOT, 'js/sharing/sync-service.js'), 'utf8');
const resend = readFileSync(join(ROOT, 'kit/js/synchro/source/resend.js'), 'utf8');
const renames = readFileSync(join(ROOT, 'kit/js/synchro/source/renames.js'), 'utf8');

test('le moteur du kit sait le gestionnaire des tables gelées (si cet essai casse, le moteur a changé : relire le branchement)', () => {
  assert.match(resend, /export function startAutoCatchUp\(onDone, \{ frozen = null \} = \{\}\)/);
  assert.match(renames, /export async function repairFrozen\(ids\)/);
});

test('la boucle de rattrapage de GFS reçoit `repairFrozen` du moteur', () => {
  assert.match(service, /import\('\.\.\/\.\.\/kit\/js\/synchro\/source\/renames\.js'\)/);
  assert.match(service, /startAutoCatchUp\(\(\) => \{\}, \{ frozen: renaming\.repairFrozen \}\)/);
});
