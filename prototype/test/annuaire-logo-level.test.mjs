// Le niveau du logo (14/12, retour du porteur : « une personne d'un laboratoire, à rattacher à l'établissement : afficher le logo de l'établissement et filtrer
// sur lui ») : la clé de la configuration, le logo du niveau choisi puis de ceux du dessus, et le clic sur le logo qui filtre sur le niveau qui le porte
// (js/annuaire/annuaire-logo-level.js). Le choix dans « Apparence » se mesure dans un vrai Grist (labo/run-annuaire-logo-niveau.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readConfig, writeConfig } from '../js/annuaire/annuaire-config.js';
import { schemaOf } from '../js/annuaire/annuaire-schema.js';
import { buildPeople, buildTree, filterPeople, levelKey } from '../js/annuaire/annuaire-model.js';
import { chosenLogoLevel, logoOf, logoLevelChoices } from '../js/annuaire/annuaire-logo-level.js';
import { logoFilter } from '../js/annuaire/annuaire-logo-filter.js';
import { documentFixture, configFixture } from './annuaire-fixtures.mjs';

// Le document fictif : un logo sur le pôle « Ressources » (pièce 20) et sur la direction « finances » (pièce 21), aucun ailleurs.
function withLogos() {
  const doc = documentFixture();
  const cols = doc._grist_Tables_column;
  cols.id.push(51); cols.parentId.push(2); cols.colId.push('Logo'); cols.type.push('Attachments'); cols.visibleCol.push(0); cols.widgetOptions.push('');
  cols.isFormula.push(false);
  doc.Structures.Logo = [['L', 20], null, ['L', 21], null, null, null, null];
  return doc;
}
const doc = withLogos();
const schema = schemaOf(doc._grist_Tables, doc._grist_Tables_column);
const PATH = 'Structure › Direction › Logo';
const POLE = 'Structure › Pole';
const DIRECTION = 'Structure › Direction';
const peopleFor = logoLevel => buildPeople(readConfig({ ...configFixture(), logo: PATH, ...(logoLevel === undefined ? {} : { logoLevel }) }), 'Personnes', doc, schema);
const logoByName = people => Object.fromEntries(people.map(person => [person.name, [person.logo, person.logoLevel]]));

test('réglage : le niveau du logo s’écrit seulement quand il est choisi, et se relit tel quel', () => {
  assert.equal('logoLevel' in readConfig({ name: 'Nom' }), false, 'rien choisi : aucune clé, la ligne écrite avant se relit à l’identique');
  assert.equal('logoLevel' in readConfig({ name: 'Nom', logoLevel: '' }), false);
  assert.equal('logoLevel' in readConfig({ name: 'Nom', logoLevel: 12 }), false, 'pas un texte');
  const set = readConfig({ name: 'Nom', logo: PATH, logoLevel: ` ${POLE} ` });
  assert.equal(set.logoLevel, POLE);
  assert.deepEqual(readConfig(writeConfig(set)), set);
  assert.equal(writeConfig(readConfig({ name: 'Nom' })).includes('logoLevel'), false);
});

test('niveau choisi : le rang du niveau dont le chemin est celui du réglage, -1 sans choix ou quand le niveau n’existe plus', () => {
  const levels = readConfig(configFixture()).levels;
  assert.equal(chosenLogoLevel({ levels, logoLevel: POLE }), 0);
  assert.equal(chosenLogoLevel({ levels, logoLevel: DIRECTION }), 1);
  assert.equal(chosenLogoLevel({ levels, logoLevel: 'Service' }), 2);
  assert.equal(chosenLogoLevel({ levels, logoLevel: 'Structure › Autre' }), -1, 'un niveau retiré de la hiérarchie : le chemin du logo décide de nouveau');
  assert.equal(chosenLogoLevel({ levels }), -1);
  assert.equal(chosenLogoLevel({ levels: [], logoLevel: POLE }), -1);
  assert.deepEqual(logoLevelChoices({ levels }).map(each => [each.key, each.label]), [[POLE, 'Pôle'], [DIRECTION, 'Direction'], ['Service', 'Service']]);
});

test('sans niveau choisi, rien ne change : le logo est celui du chemin, comme avant', () => {
  assert.deepEqual(logoByName(peopleFor()), { 'Camille Durand': [21, 1], 'Emma Rolland': [0, -1], 'Inès Marchand': [21, 1], 'Louis Girard': [0, -1],
    'Nathan Roussel': [21, 1], 'Yanis Morel': [0, -1] });
  assert.deepEqual(logoByName(peopleFor('Structure › Autre')), logoByName(peopleFor()), 'un niveau qui n’existe plus : même chose');
});

test('niveau choisi : le logo de ce niveau, pour toute personne qui le porte ; le niveau suivant n’y change rien', () => {
  const pole = logoByName(peopleFor(POLE));
  assert.deepEqual(pole['Camille Durand'], [20, 0], 'le logo du pôle, même si sa direction en a un');
  assert.deepEqual(pole['Nathan Roussel'], [20, 0]);
  assert.deepEqual(pole['Louis Girard'], [0, -1], 'ni son pôle ni rien au-dessus n’a de logo : aucun');
});

test('niveau choisi : sans logo à ce niveau, celui du niveau juste au-dessus (la personne rattachée plus haut, le cas du laboratoire)', () => {
  const direction = logoByName(peopleFor(DIRECTION));
  assert.deepEqual(direction['Camille Durand'], [21, 1]);
  assert.deepEqual(direction['Emma Rolland'], [20, 0], 'pas de direction : le logo du pôle, le niveau au-dessus');
  assert.deepEqual(direction['Louis Girard'], [0, -1], 'rien au-dessus non plus');
  const service = logoByName(peopleFor('Service'));
  assert.deepEqual(service['Camille Durand'], [21, 1], 'le service n’a pas de logo : celui de la direction');
  assert.deepEqual(service['Inès Marchand'], [21, 1], 'sans service, même chose');
  assert.deepEqual(service['Emma Rolland'], [20, 0]);
});

test('logoOf : le niveau choisi, puis ceux du dessus du plus proche au plus haut, puis la colonne de la personne', () => {
  const levels = [{ label: 'A', path: ['A'] }, { label: 'B', path: ['A', 'B'] }, { label: 'C', path: ['A', 'B', 'C'] }];
  const reader = known => route => (known[route.join('/')] ? { id: known[route.join('/')] } : null);
  const config = { levels, logo: 'A › B › C › Logo', logoLevel: 'A › B › C' };
  assert.deepEqual(logoOf(config, reader({ 'A/B/C/Logo': 3, 'A/B/Logo': 2, 'A/Logo': 1 })), { att: { id: 3 }, level: 2 });
  assert.deepEqual(logoOf(config, reader({ 'A/B/Logo': 2, 'A/Logo': 1 })), { att: { id: 2 }, level: 1 }, 'le dernier niveau n’en a pas : le précédent');
  assert.deepEqual(logoOf(config, reader({ 'A/Logo': 1 })), { att: { id: 1 }, level: 0 }, 'puis le plus haut');
  assert.equal(logoOf(config, reader({})), null, 'aucun niveau : pas de logo (le logo du chemin, plus profond que le choix, n’est pas repris)');
  assert.equal(logoOf({ ...config, logoLevel: 'A › B' }, reader({ 'A/B/C/Logo': 3 })), null, 'un niveau plus profond que le choix n’est jamais regardé');
  const own = { levels, logo: 'Logo', logoLevel: 'A › B' };
  assert.deepEqual(logoOf(own, reader({ Logo: 9 })), { att: { id: 9 }, level: -1 }, 'une colonne de la personne : le dernier recours');
  assert.deepEqual(logoOf(own, reader({ 'A/B/Logo': 2, Logo: 9 })), { att: { id: 2 }, level: 1 });
  assert.equal(logoOf({ levels, logoLevel: 'A › B' }, reader({ 'A/B/Logo': 2 })), null, 'sans logo réglé : rien');
});

test('arbre : le nœud d’un niveau prend le logo de ses personnes ; avec le niveau « Direction », le pôle porte celui des personnes sans direction', () => {
  const people = peopleFor(DIRECTION);
  const config = readConfig({ ...configFixture(), logo: PATH, logoLevel: DIRECTION });
  const walk = node => [node, ...node.ch.flatMap(walk)];
  const logos = walk(buildTree(people, config.levels, 'Tout')).filter(node => node.logo).map(node => [node.name, node.level, node.logo]);
  assert.deepEqual(logos, [['Pôle Ressources', 0, 20], ['Direction des finances', 1, 21]]);
});

test('un clic sur le logo filtre sur le niveau qui le porte, et la personne rattachée plus haut est comptée dans ce niveau', () => {
  const config = readConfig({ ...configFixture(), logo: PATH, logoLevel: DIRECTION });
  const people = buildPeople(config, 'Personnes', doc, schema);
  const emma = people.find(person => person.name === 'Emma Rolland');
  const t = key => key;
  const filter = logoFilter(emma.logoLevel, emma.levels[emma.logoLevel], { t, config, filters: {} });
  assert.equal(filter.col, levelKey(0), 'le filtre du pôle, le niveau du logo qu’elle montre');
  assert.equal(filter.value, 'Pôle Ressources');
  const counted = filterPeople(people, { filters: { [filter.col]: new Set([filter.value]) } }).map(person => person.name).sort();
  assert.deepEqual(counted, ['Camille Durand', 'Emma Rolland', 'Inès Marchand', 'Nathan Roussel'], 'Emma est sous le pôle sans direction : elle y est comptée');
});
