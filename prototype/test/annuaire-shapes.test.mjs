// La fiche se lit (14/12, première version du répertoire) : un texte long garde ses sauts de ligne pour la fiche (la liste, la recherche et les filtres gardent le
// texte aplati), une adresse se reconnaît, et ni l'un ni l'autre ne touche une colonne ordinaire. Sur un petit document fictif (une table d'actions).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LONG_AT, longText, paragraphsOf, partsOf, linkOf, shortUrl } from '../js/annuaire/annuaire-shapes.js';
import { schemaOf, columnOf } from '../js/annuaire/annuaire-schema.js';
import { readConfig } from '../js/annuaire/annuaire-config.js';
import { buildPeople, searchKey, fieldGenres } from '../js/annuaire/annuaire-model.js';
import { packFiches, unpackFiches } from '../js/annuaire/annuaire-sub.js';
import { editableFields } from '../js/annuaire/annuaire-edit.js';

const TABLES = { id: [1], tableId: ['Actions'], summarySourceTable: [0] };
const COLUMNS = { id: [10, 11, 12, 13, 14, 15], parentId: [1, 1, 1, 1, 1, 1], colId: ['Titre', 'Raisons', 'Ressources', 'Note', 'Budget', 'Court'],
  type: ['Text', 'Text', 'Text', 'Text', 'Numeric', 'Choice'], visibleCol: [0, 0, 0, 0, 0, 0],
  widgetOptions: ['', '{"wrap":true}', '{"widget":"HyperLink"}', '{"alignment":"left"}', '{"numMode":"decimal"}', '{"choices":["a"],"wrap":true}'],
  isFormula: [false, false, false, false, false, false] };
const LONG = 'Première raison, détaillée.\r\n\r\nDeuxième raison, avec un lien https://exemple.fr/page.\nEt une suite sur la même ligne de paragraphe.';
const doc = () => ({ _grist_Tables: TABLES, _grist_Tables_column: COLUMNS, Actions: { id: [1, 2],
  Titre: ['Journée de sensibilisation', 'Parcours de formation'], Raisons: [LONG, 'Court'], Ressources: ['https://exemple.fr/guide', 'Guide interne https://exemple.fr/g'],
  Note: ['Une note courte', 'x'.repeat(LONG_AT + 1)], Budget: [12000, 0], Court: ['a', 'a'] } });
const config = () => readConfig({ name: 'Titre', fields: [{ col: 'Raisons' }, { col: 'Ressources' }, { col: 'Note' }, { col: 'Budget' }, { col: 'Court' }] });
const schema = schemaOf(TABLES, COLUMNS);

test('schéma : « Retour à la ligne » et « Lien hypertexte » de Grist se lisent, une colonne ordinaire ne reçoit aucune clé de plus', () => {
  assert.equal(columnOf(schema, 'Actions', 'Raisons').long, true);
  assert.equal(columnOf(schema, 'Actions', 'Ressources').link, true);
  for (const id of ['Titre', 'Note', 'Budget', 'Court']) {
    const col = columnOf(schema, 'Actions', id);
    assert.equal('long' in col, false, id);
    assert.equal('link' in col, false, id);
  }
});

test('longText : une colonne « Retour à la ligne », un saut de ligne ou plus de LONG_AT caractères font un texte long ; le reste reste une pastille', () => {
  const text = id => columnOf(schema, 'Actions', id);
  assert.equal(longText(text('Raisons'), 'Court'), 'Court', 'la colonne dit « texte long » : même court');
  assert.equal(longText(text('Note'), 'Une note courte'), '');
  assert.equal(longText(text('Note'), 'a\nb'), 'a\nb');
  assert.equal(longText(text('Note'), 'x'.repeat(LONG_AT)), '');
  assert.equal(longText(text('Note'), 'x'.repeat(LONG_AT + 1)).length, LONG_AT + 1);
  assert.equal(longText(text('Court'), 'a'), '', 'un choix reste un choix, même avec « wrap »');
  assert.equal(longText(text('Budget'), 12), '');
  assert.equal(longText(null, 'a\nb'), '');
  assert.equal(longText(text('Note'), '  \n '), '', 'un texte de blancs est vide');
  assert.equal(longText(text('Raisons'), 'a\r\nb\rc'), 'a\nb\nc', 'les sauts de Windows et de Mac sont ramenés à un seul');
});

test('paragraphes et adresses : une ligne vide sépare deux paragraphes, une ponctuation de fin ne fait pas partie du lien, jamais un lien hors http et https', () => {
  assert.deepEqual(paragraphsOf('a\nb\n\n\nc\n\n  '), ['a\nb', 'c']);
  assert.deepEqual(partsOf('Voir https://exemple.fr/page, puis https://exemple.fr.'), [{ text: 'Voir ' }, { text: 'https://exemple.fr/page', url: 'https://exemple.fr/page' },
    { text: ', puis ' }, { text: 'https://exemple.fr', url: 'https://exemple.fr' }, { text: '.' }]);
  assert.deepEqual(partsOf('javascript:alert(1) et data:text/html,x'), [{ text: 'javascript:alert(1) et data:text/html,x' }]);
  assert.deepEqual(partsOf(''), []);
  assert.equal(shortUrl('https://exemple.fr/'), 'exemple.fr');
  assert.deepEqual(linkOf('https://exemple.fr/guide'), { label: 'exemple.fr/guide', url: 'https://exemple.fr/guide' });
  assert.deepEqual(linkOf('Guide interne https://exemple.fr/g'), { label: 'Guide interne', url: 'https://exemple.fr/g' });
  assert.equal(linkOf('Voir https://exemple.fr/g maintenant'), null, 'une phrase qui contient une adresse n\'est pas un lien');
  assert.equal(linkOf('Fin de phrase https://exemple.fr.'), null);
  assert.equal(linkOf('ftp://exemple.fr'), null);
  assert.equal(linkOf('javascript:alert(1)'), null);
  assert.equal(linkOf(''), null);
});

test('personnes : le texte long garde ses sauts de ligne dans `long`, `fields` reste aplati (recherche, liste, filtres)', () => {
  const people = buildPeople(config(), 'Actions', doc(), schema);
  const [first, second] = people;
  assert.deepEqual(first.long.Raisons, [LONG.replace(/\r\n?/g, '\n')]);
  assert.deepEqual(first.fields.Raisons, [LONG.replace(/\s+/g, ' ')], 'aplati comme avant');
  assert.equal('Ressources' in first.long, false, 'une adresse n\'est pas un texte long');
  assert.deepEqual(second.long.Raisons, ['Court'], 'la colonne dit « texte long »');
  assert.equal('Note' in first.long, false);
  assert.equal('Note' in second.long, true, 'plus de LONG_AT caractères');
  assert.equal('Budget' in first.long, false);
  assert.equal('Court' in first.long, false);
  assert.ok(searchKey(first).includes('deuxieme raison'), 'la recherche lit le texte aplati');
  assert.equal(fieldGenres(config(), 'Actions', schema).Raisons, 'text');
});

test('copie d\'un sous-annuaire : le texte long fait l\'aller-retour, une copie d\'avant n\'en a pas', () => {
  const people = buildPeople(config(), 'Actions', doc(), schema);
  const copy = unpackFiches(packFiches({ people, schema: {}, at: '2026-12-14T00:00:00Z' }));
  assert.deepEqual(copy.people[0].long, people[0].long);
  const old = JSON.stringify({ v: 1, at: '', schema: {}, people: [{ row: 1, name: 'A', fields: { Raisons: ['x'] } }] });
  assert.deepEqual(unpackFiches(old).people[0].long, {}, 'une copie d\'avant « la fiche se lit » : pas de texte long, ni exception');
  const bad = JSON.stringify({ v: 1, people: [{ row: 1, name: 'A', long: 'pas un objet' }, { row: 2, name: 'B', long: { C: 'pas une liste', D: ['ok'] } }] });
  assert.deepEqual(unpackFiches(bad).people.map(person => person.long), [{}, { D: ['ok'] }], 'une valeur qui n\'est pas une liste est ignorée');
});

test('« Modifier » : un champ « Retour à la ligne » le dit, pour s\'éditer dans une zone de plusieurs lignes', () => {
  const t = key => key;
  const { fields } = editableFields(config(), schema, 'Actions', t);
  const by = key => fields.find(field => field.key === key);
  assert.equal(by('Raisons').long, true);
  assert.equal(by('Note').long, false);
  assert.equal(by('Court').long, false);
});
