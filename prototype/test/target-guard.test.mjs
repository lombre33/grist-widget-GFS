// La cible d'une ligne de partage que des propriétaires ont écrite ne change que par un propriétaire (js/sharing/hardening.js, `frozenTargetRules`, 23/12, fait 354) :
// l'administrateur d'une cible déplaçait sa ligne sur `*` et se donnait l'administration du document. Ici, ce que le plan écrit ; ce que Grist en fait (le déplacement
// refusé, les gestes de GFS qui changent une cible gardés) se mesure dans un vrai Grist : labo/run-acces-cible-gardee.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planSharing } from '../js/sharing/sharing-model.js';
import { frozenTargetRules } from '../js/sharing/hardening.js';
import { filesColumns } from '../js/files/gfs-files.js';
import { createI18n } from '../js/i18n/i18n.js';
import { base, withFormulas } from './sharing-fixtures.mjs';

const plan = existing => planSharing(existing, filesColumns());
const shares = existing => existing.tables.find(row => row.tableId === 'GFS_Shares').id;
// Un document partagé tel que GFS l'écrit aujourd'hui, et le même sans la règle de la cible (partagé avant le 23/12).
const current = () => withFormulas(base(), plan(base()).actions);
const withoutRule = existing => {
  const gone = new Set(existing.resources.filter(resource => resource.tableId === 'GFS_Shares' && resource.colIds === 'Target').map(resource => resource.id));
  return { ...existing, resources: existing.resources.filter(resource => !gone.has(resource.id)), rules: existing.rules.filter(item => !gone.has(item.resource)) };
};

test('la règle : hors propriétaire, la cible d\'une ligne posée par un propriétaire ne change pas (une seule règle, `-U`, avec sa note)', () => {
  const [one, ...others] = frozenTargetRules();
  assert.equal(others.length, 0);
  assert.deepEqual([one.formula, one.rights], ['user.Access not in [OWNER] and rec.AuthorOwner', '-U']);
  assert.match(one.memo, /^GFS : Partages · /);
});

test('activer le partage : la ressource de la colonne `Target` passe avant celle de la table entière, avec cette seule règle', () => {
  const resources = plan(base()).actions.filter(action => action[1] === '_grist_ACLResources').map(action => action[3]);
  const names = resources.map(resource => `${resource.tableId}/${resource.colIds}`);
  assert.ok(names.indexOf('GFS_Shares/Target') > names.indexOf('GFS_Shares/Author,AuthorAccess') && names.indexOf('GFS_Shares/Target') < names.indexOf('GFS_Shares/*'));
  const created = plan(base()).actions;
  const resourceId = created.find(action => action[1] === '_grist_ACLResources' && action[3].colIds === 'Target')[2];
  const rules = created.filter(action => action[1] === '_grist_ACLRules' && action[3].resource === resourceId).map(action => action[3]);
  assert.deepEqual(rules.map(one => [one.aclFormula, one.permissionsText, one.rulePos]), [['user.Access not in [OWNER] and rec.AuthorOwner', '-U', 1]]);
});

test('un document partagé avant le 23/12 : « Renforcer le partage… » pose la règle, une fois, et rien d\'autre', () => {
  const old = withoutRule(current());
  const catchUp = plan(old);
  assert.equal(catchUp.ok, true);
  assert.deepEqual(catchUp.hardening, ['target']);
  assert.equal(catchUp.onlyHardening, true);
  assert.deepEqual(catchUp.actions.map(action => [action[0], action[1], action[3] && (action[3].colIds || action[3].permissionsText)]),
    [['AddRecord', '_grist_ACLResources', 'Target'], ['AddRecord', '_grist_ACLRules', '-U']]);
  assert.equal(plan(withFormulas(old, catchUp.actions)).reason, 'already', 'un second passage ne trouve plus rien');
});

test('un document à jour, ou aux noms d\'avant l\'anglais, n\'est pas touché ; un partage dont on a retiré les règles n\'a la ressource qu\'une fois', () => {
  assert.equal(plan(current()).reason, 'already');
  const old = withoutRule(current());
  const french = { ...old, columns: old.columns.filter(column => !(column.parentId === shares(old) && column.colId === 'AuthorOwner')) };
  assert.ok(!(plan(french).hardening || []).includes('target'), 'la règle lit `AuthorOwner` : sans cette colonne, rien');
  // Les règles de la table des partages retirées (« Retirer les partages » puis « Activer le partage ») : le plan les repose toutes, la cible comprise, une fois.
  const gone = new Set(current().resources.filter(resource => resource.tableId === 'GFS_Shares').map(resource => resource.id));
  const bare = { ...current(), resources: current().resources.filter(resource => !gone.has(resource.id)), rules: current().rules.filter(item => !gone.has(item.resource)) };
  const again = plan(bare);
  assert.equal(again.ok, true);
  assert.equal(again.actions.filter(action => action[1] === '_grist_ACLResources' && action[3].tableId === 'GFS_Shares' && action[3].colIds === 'Target').length, 1);
});

test('la question dit ce qui change, en français et en anglais, sans tutoiement', () => {
  const fr = createI18n('fr').t('rights.ask.sharing.harden.target');
  assert.match(fr, /ne change plus que par un propriétaire/);
  assert.doesNotMatch(fr, /\b(tu|ton|ta|tes)\b/i);
  assert.match(createI18n('en').t('rights.ask.sharing.harden.target'), /only changes by an owner/);
});
