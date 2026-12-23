// La question « créer des tables ? » (demande du porteur du 23/12, contrats 6.4 point 51) : une liste à puces, le nom de chaque table et son rôle ; jamais une suite de noms dans une
// phrase. La fenêtre elle-même se mesure dans un vrai Grist (labo/run-tables-questions.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createI18n, STRING_TABLES } from '../js/i18n/i18n.js';
import { tablesAsk, tableLines, roleOf } from '../js/ui/ask-tables.js';
import { tablesQuestion } from '../js/broker/quiet-tables-window.js';
import { tableRole, validateManifest } from '../js/apps/manifest.js';
import { publipostage, automation, form, bi, calendrier, board } from './helpers.mjs';

const fr = createI18n('fr').t;
const en = createI18n('en').t;
// Les tables que GFS crée sur un « oui » (js/files, js/annuaire, js/guide, js/sharing/sharing-model.js `structureActions`).
const OWN = ['GFS_Filing', 'GFS_Files', 'GFS_Trash', 'GFS_Directories', 'GFS_Guides', 'GFS_Scripts', 'GFS_Shares', 'GFS_Groups', 'GFS_Spaces', 'GFS_Placement', 'GFS_Notifications'];

test('chaque table que GFS crée a un rôle en français et en anglais, sans répéter son nom', () => {
  for (const table of OWN) {
    for (const t of [fr, en]) {
      const role = roleOf(t, table);
      assert.ok(role.length > 8 && role.length < 80, `${table} : « ${role} »`);
      assert.ok(!role.includes('GFS_'), `${table} : le nom n'est écrit qu'une fois`);
    }
  }
  const said = [];
  const { warn } = console;
  console.warn = (...words) => said.push(words.join(' '));
  try { assert.equal(roleOf(fr, 'GFS_Inconnue'), '', 'une table sans rôle connu : son nom seul, jamais une clé de texte'); } finally { console.warn = warn; }
  assert.deepEqual(said, [], 'la table d\'une app n\'est pas un texte oublié : rien dans la console');
});

test('la question d\'une table : un titre en mots, une ligne par table, « Vos autres tables ne changent pas », le détail à part ; le bouton suit le nombre', () => {
  const one = tablesAsk(fr, { title: fr('table.title'), tables: ['GFS_Filing'], note: fr('table.note'), details: fr('table.details') });
  assert.doesNotMatch(one.title, /GFS_|table\./, 'le nom de la table n\'est pas dans le titre');
  assert.deepEqual(one.tables, [{ name: 'GFS_Filing', role: roleOf(fr, 'GFS_Filing') }]);
  assert.match(one.message, /ajoute cette table à votre document :$/);
  assert.ok(one.note.endsWith(fr('ask.tables.keep')));
  assert.equal(one.details.label, 'Détails');
  assert.deepEqual([one.confirmLabel, one.cancelLabel], [fr('table.create'), fr('table.cancel')]);
  const two = tablesAsk(en, { title: 'x', tables: ['GFS_Guides', { name: 'Demo_People', role: 'ten people' }] });
  assert.match(two.message, /adds these tables to your document:$/);
  assert.equal(two.confirmLabel, 'Create the tables');
  assert.equal(two.details, null, 'rien à replier : pas de ligne « Details »');
  assert.deepEqual(two.tables[1], { name: 'Demo_People', role: 'ten people' }, 'un rôle donné par l\'appelant est gardé');
});

// Le cas de la capture du porteur : une app ouverte en arrière-plan demande ses tables. Elles étaient écrites les unes derrière les autres.
test('la question d\'une app dit le rôle de chaque table, d\'après son manifeste ; une table qu\'il ne nomme pas garde son nom seul', () => {
  const manifest = board();
  const role = table => (tableRole(manifest, table) || { fr: '' }).fr;
  const tables = Object.keys(manifest.tables.roles);
  const question = tablesQuestion({ t: fr, app: 'Board+', name: 'Plan', tables: [...tables, 'Board_Autre'], role });
  assert.ok(tables.length >= 3);
  assert.ok(question.tables.slice(0, tables.length).every(line => line.role.length > 5), question.tables);
  assert.deepEqual(question.tables.at(-1), { name: 'Board_Autre', role: '' });
  for (const text of [question.title, question.message, question.note]) assert.doesNotMatch(text, /Board_/, 'aucun nom de table dans les phrases');
});

test('le manifeste d\'une app dit le rôle de ses tables en français et en anglais (contrats 2.3 point 4) ; le rôle suit les autres noms de la table', () => {
  for (const manifest of [publipostage(), automation(), form(), bi(), calendrier(), board()]) {
    assert.ok(manifest.tables.roles && Object.keys(manifest.tables.roles).length, `${manifest.id} : tables.roles`);
  }
  const pp = publipostage();
  assert.deepEqual(tableRole(pp, 'Publipostage_Modeles'), tableRole(pp, 'Publipostage_Templates'), 'un document aux noms d\'avant lit le même rôle');
  assert.ok(tableRole(pp, 'Publipostage_Modeles').fr);
  assert.equal(tableRole(pp, 'Publipostage_Inconnue'), null);
  assert.equal(tableRole(null, 'X'), null);
  const errors = change => { const m = publipostage(); change(m.tables); return validateManifest(m).errors.join(' | '); };
  assert.match(errors(tables => { tables.roles = ['x']; }), /tables\.roles : objet attendu/);
  assert.match(errors(tables => { tables.roles = { Clients: { fr: 'a', en: 'b' } }; }), /tables\.roles\.Clients hors du préfixe/);
  assert.match(errors(tables => { tables.roles = { Publipostage_X: { fr: 'a' } }; }), /tables\.roles\.Publipostage_X : fr et en attendus/);
  assert.equal(errors(tables => { delete tables.roles; }), '', 'facultatif : une app sans rôles reste valide');
});

test('aucune phrase de GFS n\'annonce des tables à la suite : `{tables}` ne reste que là où rien ne se crée', () => {
  const allowed = new Set(['people.limits.rules', 'rights.ask.index.skipped', 'sl.item']); // des tables lues ou laissées de côté, citées en passant
  for (const language of ['fr', 'en']) {
    const found = Object.entries(STRING_TABLES[language]).filter(([key, text]) => String(text).includes('{tables}') && !allowed.has(key)).map(([key]) => key);
    assert.deepEqual(found, [], language);
  }
  assert.deepEqual(tableLines(fr, ['GFS_Shares']).map(({ name }) => name), ['GFS_Shares']);
});

// Changement 9 de l'audit de l'interface du 22/12 (contrats 6.4 point 59) : ce qu'on lit avant de dire oui tient en quelques lignes ; le reste est replié sous « Détails ».
test('une demande d\'accord se lit d\'un coup d\'œil : pas de phrase longue hors de « Détails », et les fenêtres du partage et du guide passent par la même annonce', () => {
  const read = ['so.accord.adds', 'so.accord.keep', 'so.accord.close', 'sr.accord.lead', 'sr.accord.adds', 'gd.wiz.starter', 'an.tbl.why', 'an.plan.tbl.why', 'share.extend.owner', 'share.upgrade.owner',
    'authorless.offer.message', 'authorless.ask.message', 'manage.former.ask.message', 'manage.former.ask.me', 'rights.ask.close.message'];
  for (const t of [fr, en]) {
    for (const key of read) {
      const text = t(key, { n: 3, name: 'Groupe 1', address: 'marie.dupont@exemple.fr' });
      assert.ok(text !== key && text.length <= 245, `${key} : ${text.length} caractères`);
    }
  }
  const source = file => readFileSync(new URL(`../js/${file}`, import.meta.url), 'utf8');
  for (const file of ['sharing/share-other-window.js', 'sharing/share-receive-window.js', 'guide/guide-wizard.js']) assert.match(source(file), /tablesPlan\(t, \{/, file);
  assert.match(source('annuaire/annuaire-setup-table.js'), /foldedDetails\(/);
});
