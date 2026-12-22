// La règle de création du verrou (22/12, « Poste et garde ») : Grist ne protège une colonne qu'en MODIFICATION, un éditeur qui crée une fiche à son adresse, avec le
// poste ou le niveau qu'il veut, entre dans un groupe (mesuré dans un vrai Grist : labo/run-groupes-poste.mjs, faits vérifiés 344). Du code pur : ce que le verrou
// veut garder, les règles qu'il écrit, et ce que « le verrou réel est posé » veut dire quand seule cette règle est sur la table entière.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readConfig } from '../js/annuaire/annuaire-config.js';
import { lockSpec, lockResources, planLock, planUnlock, fullLockPosed, isLockNote } from '../js/annuaire/annuaire-lock.js';

const col = (id, type, extra = {}) => ({ id, type, genre: type.startsWith('Ref:') ? 'ref' : type === 'Bool' ? 'bool' : 'text', ref: type.startsWith('Ref:') ? type.slice(4) : '',
  visible: '', formula: false, ...extra });
const SCHEMA = {
  People: { columns: [col('Name', 'Text'), col('Email', 'Text'), col('Poste', 'Ref:Postes', { visible: 'Name' }), col('Service', 'Text'), col('Role', 'Bool'),
    col('Calc', 'Text', { formula: true })] },
  Postes: { columns: [col('Name', 'Text')] },
};
const say = key => `note ${key}`;
const config = (edit = {}, extra = {}) => readConfig({ name: 'Name', email: 'Email', edit, ...extra });
const rights = groups => groups.map(group => [group.colIds, group.rules.map(rule => `${rule.formula || '(reste)'} → ${rule.rights}`)]);

test('un groupe d\'un poste protège la colonne du poste et refuse sa création : modification et création, deux règles', () => {
  const spec = lockSpec({ table: 'People', config: config(), schema: SCHEMA, groups: false, partial: true, posts: ['Poste'] });
  assert.equal(spec.ok, true);
  assert.equal(spec.partial, true, 'seule la protection est voulue : pas de verrou réel');
  assert.deepEqual(spec.helpers, [], 'le poste se lit dans la colonne elle-même : aucune colonne d\'aide');
  assert.deepEqual(spec.protect, ['Email', 'Poste']);
  assert.deepEqual(spec.guard, ['Poste'], 'l\'adresse seule ne range personne');
  assert.deepEqual(rights(lockResources(spec, say)), [
    ['Email,Poste', ['user.Access in [OWNER] → +U', '(reste) → -U']],
    ['*', ['user.Access not in [OWNER] and (newRec.Poste) → -C']]]);
});

test('sans groupe ni poste, aucune règle de création : rien ne change pour un annuaire qui n\'en demande pas', () => {
  const spec = lockSpec({ table: 'People', config: config({ self: true }), schema: SCHEMA });
  assert.deepEqual(spec.guard, []);
  assert.ok(!lockResources(spec, say).some(group => group.rules.some(rule => rule.rights === '-C')));
});

test('le rôle désigné est gardé aussi : une fiche créée avec le rôle ferait de son adresse un éditeur de toutes les fiches', () => {
  const spec = lockSpec({ table: 'People', config: config({ role: 'Role' }), schema: SCHEMA });
  assert.deepEqual(spec.guard, ['Role']);
  const table = lockResources(spec, say).find(group => group.colIds === '*');
  assert.deepEqual(table.rules.map(rule => rule.key), ['owners', 'create.guard', 'editors', 'others'], 'après les propriétaires, avant « -U » des autres');
  assert.equal(table.rules[1].formula, 'user.Access not in [OWNER] and (newRec.Role)');
});

test('une colonne calculée ne se garde pas : elle ne se remplit pas à la création', () => {
  const lvl = [{ label: 'Calc', path: ['Calc'] }];
  const spec = lockSpec({ table: 'People', config: config({}, { levels: lvl }), schema: SCHEMA, groups: true, partial: true, posts: ['Poste'] });
  assert.deepEqual(spec.protect, ['Email', 'Calc', 'Poste']);
  assert.deepEqual(spec.guard, ['Poste']);
});

test('un poste dont la colonne n\'existe plus est ignoré : une règle sur une colonne absente ferait refuser tout le lot', () => {
  const spec = lockSpec({ table: 'People', config: config(), schema: SCHEMA, groups: false, partial: true, posts: ['Disparue', 'Poste'] });
  assert.deepEqual(spec.posts, ['Poste']);
  assert.deepEqual(lockSpec({ table: 'People', config: config(), schema: SCHEMA, partial: true, posts: ['Disparue'] }).protect, []);
});

test('seule sur la table entière, la règle de création n\'est pas le verrou réel ; le verrou posé, il la contient', () => {
  const wanted = lockResources(lockSpec({ table: 'People', config: config(), schema: SCHEMA, partial: true, posts: ['Poste'] }), say);
  const raw = resources => {
    let id = 1;
    const rows = [{ id: 1, tableId: '', colIds: '' }];
    const rules = [{ id: 1, resource: 1, aclFormula: '', permissionsText: 'all', permissions: 63, rulePos: 1 }];
    for (const group of resources) {
      rows.push({ id: (id += 1), tableId: 'People', colIds: group.colIds });
      group.rules.forEach((rule, at) => rules.push({ id: rules.length + 1, resource: id, aclFormula: rule.formula, permissionsText: rule.rights, rulePos: at + 1, memo: rule.memo }));
    }
    return { tables: [{ id: 7, tableId: 'People' }], columns: [], rules, resources: rows };
  };
  assert.equal(fullLockPosed(raw(wanted), 'People'), false);
  const full = lockResources(lockSpec({ table: 'People', config: config({ self: true }), schema: SCHEMA, posts: ['Poste'] }), say);
  assert.equal(fullLockPosed(raw(full), 'People'), true);
  assert.ok(wanted.every(group => group.rules.every(rule => isLockNote(rule.memo))));
});

test('retirer le verrou en gardant la protection d\'un poste : la règle de création reste, avec celle des colonnes', () => {
  const keep = lockSpec({ table: 'People', config: config({ self: true }), schema: SCHEMA, partial: true, posts: ['Poste'] });
  const full = lockSpec({ table: 'People', config: config({ self: true }), schema: SCHEMA, posts: ['Poste'] });
  const wanted = lockResources(full, say);
  const resources = [{ id: 1, tableId: '', colIds: '' }, ...wanted.map((group, i) => ({ id: 10 + i, tableId: 'People', colIds: group.colIds }))];
  let n = 1;
  const rules = [{ id: 1, resource: 1, aclFormula: '', permissionsText: 'all', permissions: 63, rulePos: 1 },
    ...wanted.flatMap((group, i) => group.rules.map((rule, at) => ({ id: (n += 1), resource: 10 + i, aclFormula: rule.formula, permissionsText: rule.rights, rulePos: at + 1,
      memo: rule.memo })))];
  const existing = { tables: [{ id: 7, tableId: 'People' }], columns: [{ id: 71, parentId: 7, colId: 'GFS_Editors' }], rules, resources };
  const plan = planUnlock(existing, 'People', { keep, say });
  assert.equal(plan.ok, true);
  const written = plan.actions.filter(action => action[1] === '_grist_ACLRules' && action[0] === 'AddRecord').map(action => action[3].permissionsText);
  assert.deepEqual(written, ['+U', '-U', '-C']);
  assert.equal(planLock(existing, keep, say).ok, true);
});
