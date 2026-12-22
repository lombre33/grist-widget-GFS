// « Afficher aussi les structures sans personne » (module Annuaire, 22/12, demande du porteur : « afficher la structure hiérarchique des structures même sans
// les personnes ») : l'arbre est construit d'après les personnes ; l'option y ajoute, sans personne, les lignes de la table que les niveaux lisent. Sur le document
// fictif de test/annuaire-fixtures.mjs, avec trois structures de plus : un pôle et sa direction que personne n'occupe, et une direction sans pôle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readConfig, writeConfig } from '../js/annuaire/annuaire-config.js';
import { schemaOf, structureSource } from '../js/annuaire/annuaire-schema.js';
import { buildPeople, buildTree, findNode, structureRows } from '../js/annuaire/annuaire-model.js';
import { presenceView } from '../js/annuaire/annuaire-presence.js';
import { structureItems } from '../js/annuaire/annuaire-items.js';
import { documentFixture, configFixture } from './annuaire-fixtures.mjs';

const doc = documentFixture();
const s = doc.Structures;
// 8 : Pôle Culture (son propre pôle), 9 : Direction de la culture (dans le pôle Culture), 10 : une ligne sans aucune valeur, 11 : une direction sans pôle
s.id.push(8, 9, 10, 11);
s.Nom.push('Pôle Culture', 'Direction de la culture', 'Cellule vide', 'Direction orpheline');
s.Niveau.push('Pôle', 'Direction', '', 'Direction');
s.Pole.push(8, 8, 0, 0);
s.Direction.push(0, 9, 0, 11);
const schema = schemaOf(doc._grist_Tables, doc._grist_Tables_column);
const levels = [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }];
const config = { ...readConfig(configFixture()), levels, hierarchy: true };
const people = buildPeople(config, 'Personnes', doc, schema);

test('config : « structures sans personne » ne s\'écrit que quand il est allumé, et se relit à l\'identique', () => {
  assert.equal('emptyStructures' in readConfig({}), false);
  assert.equal('emptyStructures' in readConfig({ emptyStructures: false }), false);
  assert.equal('emptyStructures' in readConfig({ emptyStructures: 'oui' }), false, 'seul « vrai » compte');
  const on = readConfig({ emptyStructures: true, levels });
  assert.equal(on.emptyStructures, true);
  assert.deepEqual(readConfig(writeConfig(on)), on);
});

test('la table des structures : celle que tous les niveaux lisent, sinon la raison pour laquelle il n\'y en a pas', () => {
  assert.deepEqual(structureSource(config, 'Personnes', schema), { table: 'Structures', prefix: ['Structure'] });
  assert.deepEqual(structureSource({ levels: [levels[0]] }, 'Personnes', schema), { table: 'Structures', prefix: ['Structure'] });
  assert.equal(structureSource({ levels: [] }, 'Personnes', schema).why, 'none');
  assert.equal(structureSource(readConfig(configFixture()), 'Personnes', schema).why, 'mixed', 'le service est une colonne de la personne, le pôle une colonne de la structure');
  assert.equal(structureSource({ levels: [{ label: 'Service', path: ['Service'] }] }, 'Personnes', schema).why, 'person', 'une colonne de la personne : toutes ses lignes sont déjà là');
  assert.equal(structureSource({ levels: [{ label: 'X', path: ['Nom', 'Pole'] }] }, 'Personnes', schema).why, 'broken', 'un texte n\'est pas une référence qu\'on suit');
  assert.equal(structureSource({ levels: [{ label: 'X', path: ['Referents', 'Nom'] }] }, 'Personnes', schema).why, 'broken', 'une liste de références non plus');
  assert.equal(structureSource({ levels: [{ label: 'X', path: ['Structure', 'Pole'] }] }, 'Personnes', {}).why, 'broken', 'la table n\'est plus dans le document');
});

test('structures : une ligne par structure, un niveau sans valeur reste vide, une ligne sans aucune valeur est écartée', () => {
  const rows = structureRows(config, 'Personnes', doc, schema);
  assert.equal(rows.length, 10, 'onze lignes, moins « Cellule vide »');
  assert.deepEqual(rows[2], ['Pôle Ressources', 'Direction des finances'], 'la direction des finances est dans le pôle Ressources');
  assert.deepEqual(rows[0], ['Pôle Ressources', ''], 'un pôle n\'a pas de direction');
  assert.deepEqual(rows.at(-1), ['', 'Direction orpheline'], 'une direction sans pôle : son niveau haut est sauté, comme pour une personne');
  assert.deepEqual(structureRows(readConfig(configFixture()), 'Personnes', doc, schema), [], 'des niveaux qui ne lisent pas la même table : rien');
  assert.deepEqual(structureRows(config, 'Personnes', {}, schema), [], 'la table n\'a pas été lue : rien');
});

test('arbre : les structures sans personne s\'ajoutent sans rien changer au reste (mêmes identifiants, mêmes comptes)', () => {
  const plain = buildTree(people, config.levels, 'Tout');
  const full = buildTree(people, config.levels, 'Tout', structureRows(config, 'Personnes', doc, schema));
  assert.deepEqual(plain.ch.map(node => node.name), ['Pôle Numérique', 'Pôle Ressources', 'Pôle Vie de campus']);
  assert.deepEqual(full.ch.map(node => [node.name, node.count]), [['Direction orpheline', 0], ['Pôle Culture', 0], ['Pôle Numérique', 1], ['Pôle Ressources', 4],
    ['Pôle Vie de campus', 1]]);
  assert.equal(full.count, plain.count, 'personne de plus : le total ne bouge pas');
  const culture = full.ch.find(node => node.name === 'Pôle Culture');
  assert.deepEqual(culture.ch.map(node => [node.name, node.level, node.count, node.own.length]), [['Direction de la culture', 1, 0, 0]]);
  assert.equal(findNode(full, culture.ch[0].id), culture.ch[0], 'un nœud vide se retrouve par son identifiant');
  assert.deepEqual(full.ch.find(node => node.name === 'Direction orpheline').level, 1, 'rangée à son niveau, le niveau haut sauté');
  const ids = tree => { const found = []; const walk = node => { found.push(node.id); node.ch.forEach(walk); }; walk(tree); return found; };
  for (const id of ids(plain)) assert.ok(ids(full).includes(id), 'chaque nœud d\'avant est toujours là, sous le même identifiant');
  const ressources = full.ch.find(node => node.name === 'Pôle Ressources');
  assert.deepEqual(ressources.ch.map(node => [node.name, node.count]), [['Direction des finances', 3]], 'une structure qui a des personnes n\'est pas doublée');
});

test('l\'organigramme dessine une structure sans personne avec un compte de 0 ; sans l\'option, rien de plus', () => {
  const full = buildTree(people, config.levels, 'Tout', structureRows(config, 'Personnes', doc, schema));
  const [root] = structureItems(full, config.levels);
  const culture = root.ch.find(item => item.card.title === 'Pôle Culture');
  assert.equal(culture.card.count, 0);
  assert.equal(culture.card.sub, 'Pôle');
  assert.deepEqual(culture.ch.map(item => item.card.title), ['Direction de la culture']);
  const [plainRoot] = structureItems(buildTree(people, config.levels, 'Tout'), config.levels);
  assert.equal(plainRoot.ch.some(item => item.card.title === 'Pôle Culture'), false);
});

test('« Ma présence » : masquer une personne garde les structures sans personne', () => {
  const withPresence = { ...config, presence: { on: true, col: 'Visible', mode: 'hide' } };
  const data = { ...doc, Personnes: { ...doc.Personnes, Visible: [true, false, false, false, false, false] } };
  const empties = structureRows(withPresence, 'Personnes', data, schema);
  const read = { annuaire: { table: 'Personnes', name: 'Tout' }, config: withPresence, data, people: buildPeople(withPresence, 'Personnes', data, schema), empties,
    tree: buildTree(people, withPresence.levels, 'Tout', empties) };
  const view = presenceView(read);
  assert.equal(view.people.length, 5, 'la première personne n\'apparaît plus');
  assert.equal(view.tree.ch.some(node => node.name === 'Pôle Culture'), true, 'la structure vide reste dans l\'arbre refait');
});
