// La colonne d'aide du regroupement (module Annuaire, 22/12, « regrouper les établissements ») : le plan qui la pose (`planGroupBy`), sa formule, et l'aperçu qu'un
// propriétaire voit avant qu'elle existe (`previewRead`). Sans Grist : ce que Grist en fait (lecture par un éditeur, recalcul, coût) se mesure dans un vrai Grist,
// labo/run-annuaire-regroupement.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readConfig } from '../js/annuaire/annuaire-config.js';
import { schemaOf } from '../js/annuaire/annuaire-schema.js';
import { buildPeople, regroupState } from '../js/annuaire/annuaire-model.js';
import { GROUP_COLUMN } from '../js/annuaire/annuaire-group-layer.js';
import { emailColumn, groupByFormula, chosenIn, planGroupBy } from '../js/annuaire/annuaire-groupby-plan.js';
import { previewRead } from '../js/annuaire/annuaire-groupby-preview.js';
import { documentFixture, configFixture } from './annuaire-fixtures.mjs';

const doc = documentFixture();
const schema = schemaOf(doc._grist_Tables, doc._grist_Tables_column);
const base = readConfig(configFixture());
const levels = groupBy => [{ label: 'Pôle', path: ['Structure', 'Pole'], ...(groupBy ? { groupBy } : {}) }, { label: 'Direction', path: ['Structure', 'Direction'] }];
const configOf = (groupBy, extra = {}) => ({ ...base, levels: levels(groupBy), hierarchy: true, ...extra });
// Ce que `reader.raw()` rend : les lignes des tables internes de Grist.
const raw = (columns = []) => ({ tables: [{ id: 1, tableId: 'Personnes' }, { id: 2, tableId: 'Structures' }], columns });
const column = extra => ({ parentId: 1, colId: GROUP_COLUMN, isFormula: true, ...extra });

test('formule : les groupes choisis, l\'adresse de la personne, et rien qui casse sans la table des groupes', () => {
  const formula = groupByFormula('Email', ['PUI', 'CR']);
  assert.match(formula, /^chosen = \["PUI","CR"\]$/m);
  assert.match(formula, /mail = str\(\$Email or ""\)\.strip\(\)\.lower\(\)/, 'l\'adresse se compare sans majuscules ni espaces, comme celles du groupe');
  assert.match(formula, /GFS_Groups\.lookupOne\(NameL=/, 'la ligne du groupe est relue par son nom, comme la colonne des éditeurs');
  assert.match(formula, /except NameError/, 'sans la table des groupes, la liste est vide : le calcul ne casse pas');
  assert.deepEqual(chosenIn(formula), ['PUI', 'CR'], 'la formule se relit : c\'est ainsi qu\'on reconnaît la colonne de GFS');
  assert.deepEqual(chosenIn(groupByFormula('Email', ['Pôle « Sud », "n°1"'])), ['Pôle « Sud », "n°1"'], 'un nom avec des guillemets passe par JSON, jamais en clair');
  assert.equal(chosenIn('return []'), null, 'une formule qui n\'est pas la nôtre n\'est pas lue');
  assert.equal(chosenIn('chosen = "PUI"'), null);
  assert.equal(chosenIn(undefined), null);
});

test('adresse : une colonne de la table, ou rien', () => {
  assert.equal(emailColumn(configOf(['PUI']), 'Personnes', schema), 'Email');
  assert.equal(emailColumn(configOf(['PUI'], { email: 'Structure › Pole' }), 'Personnes', schema), '', 'un chemin dans une autre table : la formule ne la lit pas');
  assert.equal(emailColumn(configOf(['PUI'], { email: 'Absente' }), 'Personnes', schema), '', 'une colonne qui n\'existe pas');
});

test('plan : rien de choisi, rien à faire (jamais de colonne posée pour rien)', () => {
  const plan = planGroupBy({ existing: raw(), table: 'Personnes', config: configOf(null), schema });
  assert.deepEqual(plan, { ok: true, names: [], all: [], formula: '', actions: [], adds: false });
});

test('plan : une colonne à ajouter, de type liste de choix, calculée', () => {
  const plan = planGroupBy({ existing: raw(), table: 'Personnes', config: configOf(['PUI', 'CR']), schema });
  assert.equal(plan.ok, true);
  assert.equal(plan.adds, true);
  assert.deepEqual(plan.names, ['PUI', 'CR']);
  assert.equal(plan.actions.length, 1);
  const [verb, table, id, spec] = plan.actions[0];
  assert.deepEqual([verb, table, id, spec.type, spec.isFormula], ['AddColumn', 'Personnes', GROUP_COLUMN, 'ChoiceList', true]);
  assert.equal(spec.formula, plan.formula);
});

test('plan : relancé sur la colonne posée, il ne propose plus rien (ajouter n\'écrit qu\'une fois)', () => {
  const formula = groupByFormula('Email', ['PUI', 'CR']);
  const plan = planGroupBy({ existing: raw([column({ formula })]), table: 'Personnes', config: configOf(['PUI', 'CR']), schema });
  assert.deepEqual([plan.ok, plan.actions, plan.adds], [true, [], false]);
});

test('plan : un groupe de plus ou de moins corrige la formule, sans rien ajouter', () => {
  const existing = raw([column({ formula: groupByFormula('Email', ['PUI']) })]);
  const more = planGroupBy({ existing, table: 'Personnes', config: configOf(['PUI', 'CR']), schema });
  assert.equal(more.actions.length, 1);
  assert.equal(more.actions[0][0], 'ModifyColumn');
  assert.deepEqual(chosenIn(more.formula), ['PUI', 'CR']);
  assert.equal(more.adds, false);
});

test('plan : la colonne sert à tous les annuaires de la table : elle garde les groupes des autres', () => {
  const existing = raw([column({ formula: groupByFormula('Email', ['PUI', 'CR']) })]);
  const plan = planGroupBy({ existing, table: 'Personnes', config: configOf(['PUI']), schema, others: ['CR', 'PUI'] });
  assert.deepEqual(plan.all, ['PUI', 'CR'], 'les siens d\'abord, sans doublon');
  assert.deepEqual(plan.actions, [], 'la colonne porte déjà les deux : rien à écrire');
  const alone = planGroupBy({ existing, table: 'Personnes', config: configOf(['PUI']), schema, others: [] });
  assert.equal(alone.actions.length, 1, 'sans l\'autre annuaire, la colonne se resserre sur les siens');
});

test('plan : une colonne du même nom qui n\'est pas la nôtre n\'est jamais écrasée', () => {
  for (const found of [column({ isFormula: false, formula: '' }), column({ formula: 'return []' }), column({ formula: 'chosen = "PUI"' })]) {
    const plan = planGroupBy({ existing: raw([found]), table: 'Personnes', config: configOf(['PUI']), schema });
    assert.deepEqual([plan.ok, plan.reason], [false, 'taken']);
  }
});

test('plan : sans adresse dans la table, ou sans la table, la raison est dite (jamais une impasse muette)', () => {
  const noEmail = planGroupBy({ existing: raw(), table: 'Personnes', config: configOf(['PUI'], { email: 'Structure › Pole' }), schema });
  assert.deepEqual([noEmail.ok, noEmail.reason], [false, 'no-email']);
  const noTable = planGroupBy({ existing: { tables: [], columns: [] }, table: 'Personnes', config: configOf(['PUI']), schema });
  assert.deepEqual([noTable.ok, noTable.reason], [false, 'no-table']);
});

// ---------- l'aperçu d'un propriétaire, avant que la colonne existe ----------
const read = () => {
  const config = configOf(['PUI', 'CR']);
  return { config, annuaire: { name: 'Tout' }, empties: [], people: buildPeople(config, 'Personnes', doc, schema), view: null,
    regroup: { ...regroupState(config, 'Personnes', schema), ok: false, why: 'column' } };
};
const members = (name, ...addresses) => ({ id: 1, Name: name, Count: addresses.length, Members: ['L', ...addresses] });

test('aperçu : sans regroupement choisi, la lecture reste telle quelle', () => {
  const plain = { ...read(), regroup: null };
  assert.equal(previewRead(plain, [members('PUI', 'a@x.fr')]), plain);
});

test('aperçu : un éditeur ne lit pas les groupes, la lecture reste telle quelle', () => {
  const asRead = read();
  assert.equal(previewRead(asRead, null), asRead);
  assert.equal(previewRead(asRead, undefined), asRead);
});

test('aperçu : un propriétaire voit l\'arbre regroupé d\'après les adresses des groupes, sans colonne (et sans écrire)', () => {
  const asRead = read();
  const first = asRead.people[0];
  const second = asRead.people[1];
  const previewed = previewRead(asRead, [members('PUI', ` ${String(first.email).toUpperCase()} `), members('CR', second.email, first.email)]);
  assert.deepEqual(previewed.people[0].groups, ['PUI', 'CR'], 'les majuscules et les espaces ne comptent pas, l\'ordre est celui du réglage');
  assert.deepEqual(previewed.people[1].groups, ['CR']);
  assert.equal(previewed.regroup.ok && previewed.regroup.preview, true, 'dit aperçu : la colonne n\'existe pas encore');
  assert.ok(previewed.view, 'l\'arbre regroupé est construit');
  assert.deepEqual(previewed.view.ch.map(node => node.group && node.group.name || node.name).slice(0, 2), ['PUI', 'CR']);
  assert.equal(asRead.regroup.ok, false, 'la lecture d\'origine n\'a pas bougé');
  assert.equal(asRead.people[0].groups, undefined, 'la personne d\'origine non plus');
});

test('aperçu : un groupe choisi qui n\'existe pas (supprimé) ne prend personne', () => {
  const previewed = previewRead(read(), [members('PUI', 'inconnu@x.fr')]);
  assert.ok(previewed.people.every(person => !person.groups.includes('CR')));
});
