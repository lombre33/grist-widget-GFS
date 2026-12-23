// Pourquoi des personnes ne sont rangées sous aucun niveau (module Annuaire, 22/12, retour du porteur : « l'aperçu de l'arbre n'affichait que le nom de l'annuaire,
// sans dire quel lien manquait ») et les exemples du sélecteur de colonne jusqu'à la quatrième table (« Poste › Structure › Établissement »). Quatre tables à la
// main : Personnes → Postes → Structures → Etablissements.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPeople } from '../js/annuaire/annuaire-model.js';
import { readConfig } from '../js/annuaire/annuaire-config.js';
import { hierarchyGaps } from '../js/annuaire/annuaire-hier-gaps.js';
import { Sampler, tablesOf } from '../js/annuaire/annuaire-sample.js';

const col = (id, genre = 'text', ref = '', visible = '') => ({ id, genre, ref, visible });
const schema = {
  Personnes: { columns: [col('Nom'), col('Poste', 'ref', 'Postes', 'Nom'), col('Service')] },
  Postes: { columns: [col('Nom'), col('Structure', 'ref', 'Structures', 'Nom')] },
  Structures: { columns: [col('Nom'), col('Etab', 'ref', 'Etablissements', 'Acronyme')] },
  Etablissements: { columns: [col('Acronyme')] },
};
// Postes : 1 → structure 1, 2 → aucune structure, 3 → structure 2 (dont l'établissement n'a pas d'acronyme), 4 → structure 3 (établissement UB)
const doc = () => ({
  Personnes: { id: [1, 2, 3, 4, 5, 6], Nom: ['A', 'B', 'C', 'D', 'E', 'F'], Poste: [0, 2, 3, 4, 99, 1], Service: ['', '', '', '', '', ''] },
  Postes: { id: [1, 2, 3, 4], Nom: ['Chef', 'Sans structure', 'Chef bis', 'Directeur'], Structure: [0, 0, 2, 3] },
  Structures: { id: [1, 2, 3], Nom: ['S1', 'S2', 'S3'], Etab: [0, 1, 2] },
  Etablissements: { id: [1, 2], Acronyme: ['', 'UB'] },
});
const levels = [{ label: 'Établissement', path: ['Poste', 'Structure', 'Etab'] }];
const make = lvls => readConfig({ name: 'Nom', hierarchy: true, levels: lvls });
const config = make(levels);

test('où le chemin s\'arrête : lien vide, ligne introuvable, dernière colonne vide ; les personnes rangées ne comptent pas', () => {
  const data = doc();
  const people = buildPeople(config, 'Personnes', data, schema);
  assert.equal(people.length, 6);
  const placed = people.filter(person => person.levels.some(Boolean)).map(person => person.name);
  assert.deepEqual(placed, ['D'], 'seule D va jusqu\'à « UB »');
  const gaps = hierarchyGaps(people, config, 'Personnes', data, schema);
  assert.equal(gaps.total, 6);
  assert.equal(gaps.unplaced, 5);
  const seen = Object.fromEntries(gaps.cuts.map(cut => [`${cut.kind}:${cut.path.join('>')}`, cut.n]));
  assert.deepEqual(seen, {
    'link:Poste': 1, // A : pas de poste
    'link:Poste>Structure': 2, // B : le poste n'a pas de structure ; F : idem (poste 1 : structure vide)
    'end:Poste>Structure>Etab': 1, // C : l'établissement n'a pas d'acronyme
    'gone:Poste': 1, // E : le poste 99 n'existe pas dans la table lue
  });
  assert.equal(gaps.cuts.find(cut => cut.kind === 'gone').table, 'Postes', 'la table où la ligne manque');
});

test('les liens se classent du plus fréquent au moins fréquent', () => {
  const data = doc();
  data.Personnes.Poste = [0, 0, 0, 4, 2, 2];
  const people = buildPeople(config, 'Personnes', data, schema);
  const gaps = hierarchyGaps(people, config, 'Personnes', data, schema);
  assert.deepEqual(gaps.cuts.map(cut => [cut.kind, cut.path.join('>'), cut.n]), [['link', 'Poste', 3], ['link', 'Poste>Structure', 2]]);
});

test('plusieurs niveaux : on garde le chemin qui va le plus loin', () => {
  const data = doc();
  // C : son poste a une structure mais l'établissement n'a pas d'acronyme (profondeur 2) ; le niveau « Service » est vide (profondeur 0) : le premier l'emporte.
  const two = make([{ label: 'Service', path: ['Service'] }, ...levels]);
  const people = buildPeople(two, 'Personnes', data, schema).filter(person => person.name === 'C');
  const gaps = hierarchyGaps(people, two, 'Personnes', data, schema);
  assert.deepEqual(gaps.cuts.map(cut => [cut.kind, cut.path.join('>')]), [['end', 'Poste>Structure>Etab']]);
});

test('une liste de références ne se suit pas : le chemin s\'arrête là, et le dit', () => {
  const data = doc();
  const lists = structuredClone(schema);
  lists.Personnes.columns[1] = col('Poste', 'reflist', 'Postes', 'Nom');
  const people = buildPeople(config, 'Personnes', data, lists);
  const gaps = hierarchyGaps(people, config, 'Personnes', data, lists);
  assert.equal(gaps.unplaced, 6);
  assert.deepEqual(gaps.cuts.map(cut => [cut.kind, cut.path.join('>'), cut.n]), [['follow', 'Poste', 6]]);
});

test('personne à dire : tout le monde est rangé → rien ; une table sans personne → total 0', () => {
  const data = doc();
  data.Personnes.Poste = [4, 4, 4, 4, 4, 4];
  const people = buildPeople(config, 'Personnes', data, schema);
  assert.equal(hierarchyGaps(people, config, 'Personnes', data, schema), null);
  assert.deepEqual(hierarchyGaps([], config, 'Personnes', data, schema), { total: 0, unplaced: 0, cuts: [] });
});

test('les tables d\'un chemin : la dernière colonne, quand c\'est une référence, lit aussi la table qu\'elle vise', () => {
  assert.deepEqual(tablesOf(schema, 'Personnes', ['Poste', 'Structure', 'Etab']), ['Personnes', 'Postes', 'Structures', 'Etablissements']);
  assert.deepEqual(tablesOf(schema, 'Personnes', ['Poste', 'Structure', 'Nom']), ['Personnes', 'Postes', 'Structures']);
  assert.deepEqual(tablesOf(schema, 'Personnes', ['Nom']), ['Personnes']);
  assert.deepEqual(tablesOf(schema, 'Personnes', ['Inconnue', 'Nom']), ['Personnes']);
});

test('exemples : une table au-delà des deux premières se lit à la demande, une fois, et la liste est prévenue ; avant, pas d\'exemple', async () => {
  const data = doc();
  data.Personnes.Service[3] = 'Direction'; // D, qui va jusqu'à « UB », a le plus de cellules remplies : c'est la personne d'exemple
  const asked = [];
  const sampler = new Sampler({ schema, table: 'Personnes', fetch: async name => { asked.push(name); return data[name]; } });
  await sampler.load();
  assert.deepEqual([...new Set(asked)].sort(), ['Personnes', 'Postes', 'Structures'], 'd\'emblée : deux références');
  const tick = () => new Promise(resolve => setImmediate(resolve));
  assert.equal(sampler.text(['Poste', 'Structure', 'Nom']), 'S3', 'un chemin de trois tables n\'a besoin de rien de plus');
  await tick();
  assert.equal(asked.includes('Etablissements'), false);
  let told = 0;
  const stop = sampler.onMore(() => { told += 1; });
  const path = ['Poste', 'Structure', 'Etab'];
  assert.equal(sampler.text(path), '', 'la table des établissements n\'est pas encore là');
  assert.equal(sampler.text(path), '', 'une seconde demande n\'en lance pas une autre');
  await tick();
  assert.equal(asked.filter(name => name === 'Etablissements').length, 1);
  assert.equal(told, 1);
  assert.equal(sampler.text(path), 'UB', 'la valeur que Grist montre pour l\'établissement de la personne d\'exemple');
  stop();
  sampler.text(['Poste', 'Structure', 'Etab']);
  await tick();
  assert.equal(told, 1, 'on ne rappelle plus celui qui s\'est retiré');
});

test('exemples : une table lue à la demande qui échoue laisse le chemin sans exemple, sans lever ni relire', async () => {
  const data = doc();
  let tries = 0;
  const sampler = new Sampler({ schema, table: 'Personnes', fetch: async name => { if (name === 'Etablissements') { tries += 1; throw new Error('non'); } return data[name]; } });
  await sampler.load();
  let told = 0;
  sampler.onMore(() => { told += 1; });
  assert.equal(sampler.text(['Poste', 'Structure', 'Etab']), '');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sampler.text(['Poste', 'Structure', 'Etab']), '');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(tries, 1);
  assert.equal(told, 1);
});

test('les phrases de l\'aperçu : singulier et pluriel, en français et en anglais', async () => {
  const { createI18n } = await import('../js/i18n/i18n.js');
  const fr = createI18n('fr').t;
  const en = createI18n('en').t;
  assert.equal(fr('an.hier.gap.head', { n: 1, total: 1 }), 'Sur 1 personne, 1 n’est rangée sous aucun niveau.');
  assert.equal(fr('an.hier.gap.head', { n: 747, total: 748 }), 'Sur 748 personnes, 747 ne sont rangées sous aucun niveau.');
  assert.equal(fr('an.hier.gap.link', { path: 'Poste', n: 1 }), 'Le lien « Poste » est vide pour 1 personne.');
  assert.equal(en('an.hier.gap.head', { n: 1, total: 1 }), 'Of 1 person, 1 is not placed under any level.');
  assert.equal(en('an.hier.gap.head', { n: 747, total: 748 }), 'Of 748 people, 747 are not placed under any level.');
  assert.equal(en('an.hier.gap.gone', { path: 'Poste', n: 2, table: 'Postes' }), 'The row that “Poste” points to is not in “Postes” (deleted, or hidden by an access rule) for 2 people.');
});
