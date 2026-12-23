// « Nouveau > Répertoire… » (14/12) : ce que la personne décrit devient les colonnes d'une table et la définition du répertoire, sans rien deviner ni écrire de plus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHAPES, SHAPE_IDS, MODELS, MODEL_IDS, draftOf, modelName, newField, canRank, canFilter, reshape, renumber, toggleRank, columnIdOf, columnsOf, problemOf, configOf,
  describe } from '../js/annuaire/repertoire-spec.js';
import { readConfig } from '../js/annuaire/annuaire-config.js';
import { FILTER_GENRES } from '../js/annuaire/annuaire-model.js';
import { genreOf } from '../js/annuaire/annuaire-schema.js';

const ranks = draft => draft.fields.map(field => field.rank);

test('formes : chaque forme a un type de colonne que Grist connaît, et seules les formes de filtre donnent un genre filtrable', () => {
  assert.deepEqual(SHAPE_IDS, ['short', 'long', 'choice', 'tags', 'number', 'date', 'bool', 'link']);
  for (const id of SHAPE_IDS) {
    const genre = genreOf(SHAPES[id].type);
    assert.equal(SHAPES[id].filter, FILTER_GENRES.includes(genre), `${id} : le filtre n'est offert que pour un genre que l'annuaire filtre`);
  }
  assert.equal(SHAPES.long.options.wrap, true, '« Retour à la ligne » : le texte long se lit en paragraphes (contrats 11.27)');
  assert.equal(SHAPES.link.options.widget, 'HyperLink');
});

test('modèles : chacun commence par son titre, a des noms uniques et un brouillon qui se crée', () => {
  assert.deepEqual(MODEL_IDS, ['blank', 'actions', 'tools']);
  for (const id of MODEL_IDS) {
    const draft = draftOf(id);
    assert.equal(draft.fields[0].shape, 'short', `${id} : le titre est un texte court`);
    assert.equal(problemOf(draft), '', id);
    assert.equal(new Set(draft.fields.map(field => field.id)).size, draft.fields.length);
    for (const field of draft.fields) assert.ok(SHAPE_IDS.includes(field.shape), `${id} : ${field.label}`);
    assert.deepEqual(ranks(draft).filter(Boolean).sort(), ranks(draft).filter(Boolean).map((_, at) => at + 1), `${id} : rangs sans trou`);
  }
  const mine = draftOf('actions');
  mine.fields[1].label = 'Autre';
  mine.fields[1].values.push('x');
  assert.deepEqual(MODELS.actions.fields[1].label, ['Porteur', 'Owner'], 'le brouillon n\'est pas le modèle');
  assert.deepEqual(MODELS.actions.fields[1].values, []);
  assert.equal(draftOf('inconnu').fields[0].label, 'Intitulé', 'un modèle inconnu vaut le modèle vide');
  assert.equal(draftOf('tools', 'Mes outils').name, 'Mes outils');
});

test('modèles : les noms des champs s\'écrivent dans la langue de l\'écran, les deux listes ont les mêmes formes et les mêmes rangs', () => {
  for (const id of MODEL_IDS) {
    const fr = draftOf(id, '', 'fr');
    const en = draftOf(id, '', 'en');
    assert.deepEqual(en.fields.map(field => [field.shape, field.rank, field.filter, field.card]), fr.fields.map(field => [field.shape, field.rank, field.filter, field.card]));
    assert.ok(en.fields.every((field, at) => field.label && (field.label !== fr.fields[at].label || /^(Description|Budget)$/.test(field.label))), `${id} : un nom anglais manque`);
    assert.equal(problemOf(en), '', `${id} : les noms anglais sont uniques`);
  }
  assert.equal(draftOf('actions', '', 'en').fields[1].label, 'Owner');
  assert.equal(draftOf('blank', '', 'en').name, 'My catalogue');
  assert.equal(modelName('tools', 'en'), 'Tools');
  assert.equal(modelName('tools'), 'Outils');
});

test('rangs : ranger donne le rang suivant, ne plus ranger referme les autres, une forme qui ne range pas ne range jamais', () => {
  let draft = draftOf('actions');
  assert.deepEqual(ranks(draft), [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  draft = toggleRank(draft, 'f2');
  assert.equal(draft.fields[1].rank, 2, 'rang suivant');
  draft = toggleRank(draft, 'f3');
  assert.deepEqual([draft.fields[1].rank, draft.fields[2].rank], [1, 0], 'le rang 1 s\'éteint : le suivant se referme');
  assert.equal(toggleRank(draft, 'f5').fields[4].rank, 0, 'un texte long ne range pas');
  assert.equal(canRank(draft.fields[3]), false, 'un choix multiple ne range pas (une fiche n\'aurait qu\'une de ses valeurs)');
  const text = reshape(draft, 'f2', 'long');
  assert.equal(text.fields[1].rank, 0, 'un champ qui devient un texte long ne range plus');
  assert.equal(text.fields[1].filter, false);
  assert.equal(renumber({ fields: [{ id: 'a', rank: 4 }, { id: 'b', rank: 0 }, { id: 'c', rank: 9 }] }).fields.map(field => field.rank).join(), '1,0,2');
});

test('colonnes : un identifiant sans accent ni signe, jamais vide ni en double, la forme dit le type et les options', () => {
  assert.equal(columnIdOf('Résultats attendus'), 'Resultats_attendus');
  assert.equal(columnIdOf('Retour d’expérience'), 'Retour_d_experience');
  assert.equal(columnIdOf('2e étape'), 'F_2e_etape');
  assert.equal(columnIdOf('???'), 'F');
  assert.equal(columnIdOf(''), 'F');
  const taken = new Set();
  assert.deepEqual(['Budget', 'budget', 'BUDGET'].map(label => columnIdOf(label, taken)), ['Budget', 'Budget_2', 'BUDGET_3']);
  const draft = draftOf('actions');
  draft.fields[1].values = ['Pôle Est', 'Pôle Ouest'];
  const columns = columnsOf(draft);
  assert.equal(columns.length, draft.fields.length);
  assert.equal(new Set(columns.map(column => column.id.toLowerCase())).size, columns.length);
  const by = label => columns[draft.fields.findIndex(field => field.label === label)];
  assert.deepEqual(by('Porteur'), { id: 'Porteur', label: 'Porteur', type: 'Choice', widgetOptions: JSON.stringify({ choices: ['Pôle Est', 'Pôle Ouest'] }) });
  assert.deepEqual(by('Raisons'), { id: 'Raisons', label: 'Raisons', type: 'Text', widgetOptions: JSON.stringify({ wrap: true }) });
  assert.deepEqual(by('Ressources').widgetOptions, JSON.stringify({ widget: 'HyperLink' }));
  assert.equal(by('Budget').type, 'Numeric');
  assert.equal('widgetOptions' in by('Budget'), false);
  assert.equal(by('Thématique').type, 'ChoiceList');
  assert.equal('widgetOptions' in by('Thématique'), false, 'sans valeurs, pas d\'options de choix');
});

test('contrôle : un nom vide, un champ sans nom, deux champs de même nom (accents et casse ignorés) ne se créent pas', () => {
  const draft = draftOf('blank');
  assert.equal(problemOf(draft), '');
  assert.equal(problemOf({ ...draft, name: '  ' }), 'rp.err.name');
  const empty = { ...draft, fields: [...draft.fields, newField(draft, '  ')] };
  assert.equal(problemOf(empty), 'rp.err.field');
  const twin = { ...draft, fields: [...draft.fields, newField(draft, 'DESCRIPTION'), newField({ fields: [...draft.fields, { id: 'f3' }] }, 'x')] };
  assert.equal(problemOf(twin), 'rp.err.dup');
  assert.equal(problemOf({ ...draft, fields: [...draft.fields, newField(draft, 'Résumé'), { ...newField({ fields: [...draft.fields, { id: 'f3' }] }, 'resume'), id: 'f9' }] }), 'rp.err.dup');
  assert.equal(newField(draft, 'a').id, 'f3');
});

test('définition : le titre est le premier champ, les champs rangés font les niveaux dans l\'ordre, la carte « Vitrine » ne s\'allume que sur demande', () => {
  let draft = draftOf('actions');
  draft = toggleRank(draft, 'f2');
  const made = columnsOf(draft).map(column => ({ id: `${column.id}X` })); // Grist peut rendre d'autres identifiants que ceux demandés
  const config = readConfig(configOf(draft, made));
  assert.equal(config.kind, 'items');
  assert.equal(config.name, 'IntituleX');
  assert.deepEqual(config.levels.map(level => [level.label, level.path[0]]), [['Objectif', 'ObjectifX'], ['Porteur', 'PorteurX']]);
  assert.equal(config.hierarchy, true);
  assert.equal(config.filterMode, 'bar');
  assert.equal(config.look.style, 'vitrine');
  const cols = config.fields.map(field => field.col);
  assert.equal(cols.includes('IntituleX'), false, 'le titre n\'est pas un champ');
  assert.deepEqual(cols.slice(0, 3), ['PorteurX', 'ObjectifX', 'ThematiqueX'], 'un champ rangé reste là parce qu\'il est sur la carte');
  assert.equal(config.fields.find(field => field.col === 'PorteurX').filter, false, 'un champ rangé a déjà son filtre de niveau');
  assert.equal(config.fields.find(field => field.col === 'ThematiqueX').filter, true);
  assert.equal(config.fields.find(field => field.col === 'BudgetX').filter, false, 'un nombre ne se filtre pas');
  assert.equal(Boolean(config.fields.find(field => field.col === 'RaisonsX').card), false);
  const bare = draftOf('blank');
  bare.fields.forEach(field => { field.card = false; });
  const plain = readConfig(configOf(bare, columnsOf(bare)));
  assert.notEqual(plain.look.style, 'vitrine', 'sans « Carte », le style reste celui d\'avant');
  assert.equal(plain.hierarchy, false);
  assert.deepEqual(plain.levels, []);
});

test('describe : le nombre de colonnes et leurs noms, pour le texte qui précède la création', () => {
  assert.deepEqual(describe(draftOf('tools', ' Mes outils ')), { table: 'Mes outils', count: 6, names: ['Intitulé', 'Catégorie', 'Description', 'Lien', 'Responsable', 'Coût'] });
  assert.equal(canFilter(draftOf('actions').fields[3]), true);
});
