// Les formats d'adresses des listes de diffusion (module Annuaire, demande du porteur du 08/12) : une par ligne, avec séparateur, tableau à coller, CSV
// (js/annuaire/annuaire-formats.js), et le nom de fichier de l'export. Du code sans effet de bord.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFormat, separatorText, displayName, nameAddress, addressEntries, tableText, pickColumns, formatText, DEFAULT_COLUMNS, CUSTOM_MAX }
  from '../js/annuaire/annuaire-formats.js';
import { csvColumns, fileName, csvName, formulaSafe } from '../js/annuaire/annuaire-mail.js';

const people = [
  { row: 1, name: 'Camille Durand', title: 'Cheffe du service Budget', email: 'camille.durand@exemple.fr', phone: '01 02 03 04 11', levels: ['Pôle Ressources'], fields: {} },
  { row: 2, name: 'Durand, Inès', title: '=SOMME(A1)', email: ' ines.marchand@exemple.fr ', phone: '', levels: ['Pôle Ressources'], fields: {} },
  { row: 3, name: 'Nathan Roussel', title: 'Directeur', email: '', phone: '', levels: [''], fields: {} },
  { row: 4, name: 'Camille D.', title: '', email: 'CAMILLE.DURAND@exemple.fr', phone: '', levels: [''], fields: {} },
];
const config = { title: 'Poste', phone: 'Tel', levels: [{ label: 'Pôle', path: ['Pole'] }], fields: [{ col: 'Contrat', label: '', list: false, column: true }] };
const offered = csvColumns(config, { labels: { name: 'Nom', email: 'E-mail', phone: 'Téléphone', title: 'Poste' }, genres: {}, show: value => value });

test('les choix de la fenêtre se lisent sans jamais échouer : un format inconnu, un séparateur trop long, des colonnes vides', () => {
  assert.deepEqual(readFormat(null), { format: 'lines', sep: 'semi', custom: '', names: false, columns: null });
  assert.deepEqual(readFormat('texte'), readFormat(null));
  const odd = readFormat({ format: 'xml', sep: 'tab', custom: ' ;;\n;;;;;;;;', names: 'oui', columns: [] });
  assert.equal(odd.format, 'lines');
  assert.equal(odd.sep, 'semi');
  assert.equal(odd.custom.length, CUSTOM_MAX);
  assert.ok(!/[\r\n]/.test(odd.custom));
  assert.equal(odd.names, false);
  assert.equal(odd.columns, null, 'aucune colonne : celles de départ');
  assert.deepEqual(readFormat({ format: 'csv', sep: 'comma', names: true, columns: ['name', 'name', 3, 'email'] }), { format: 'csv', sep: 'comma', custom: '', names: true, columns: ['name', 'email'] });
});

test('le séparateur : celui qu\'on choisit ; « autre » vide retombe sur « ; » (jamais des adresses collées)', () => {
  assert.equal(separatorText({ sep: 'semi', custom: '' }), '; ');
  assert.equal(separatorText({ sep: 'comma', custom: '' }), ', ');
  assert.equal(separatorText({ sep: 'space', custom: '' }), ' ');
  assert.equal(separatorText({ sep: 'custom', custom: ' | ' }), ' | ');
  assert.equal(separatorText({ sep: 'custom', custom: '' }), '; ');
});

test('un nom s\'écrit entre guillemets quand une adresse ne le laisserait pas passer ; rien ne peut casser la ligne', () => {
  assert.equal(displayName('Camille Durand'), 'Camille Durand');
  assert.equal(displayName('Durand, Inès'), '"Durand, Inès"');
  assert.equal(displayName('Jean "JB" Martin'), '"Jean \\"JB\\" Martin"');
  assert.equal(displayName('Roussel <nathan@x.fr>'), '"Roussel <nathan@x.fr>"');
  assert.equal(displayName('Ana\r\nBcc: x@y.fr'), '"Ana Bcc: x@y.fr"', 'un retour à la ligne ne glisse pas un en-tête');
  assert.equal(displayName(undefined), '');
  assert.equal(nameAddress(people[0], true), 'Camille Durand <camille.durand@exemple.fr>');
  assert.equal(nameAddress(people[0], false), 'camille.durand@exemple.fr');
  assert.equal(nameAddress({ name: '', email: 'a@x.fr' }, true), 'a@x.fr');
  assert.equal(nameAddress({ name: 'Sans adresse', email: '' }, true), '', 'une personne sans adresse n\'écrit rien');
});

test('les adresses : une fois chacune (à la casse près), dans l\'ordre, sans les personnes qui n\'en ont pas', () => {
  assert.deepEqual(addressEntries(people), ['camille.durand@exemple.fr', 'ines.marchand@exemple.fr'].map(each => each.trim()));
  assert.deepEqual(addressEntries(people, true), ['Camille Durand <camille.durand@exemple.fr>', '"Durand, Inès" <ines.marchand@exemple.fr>']);
  assert.deepEqual(addressEntries([]), []);
});

test('une adresse par ligne, ou sur une ligne avec le séparateur choisi', () => {
  const lines = formatText(people, readFormat({ format: 'lines' }), offered);
  assert.equal(lines.text, 'camille.durand@exemple.fr\nines.marchand@exemple.fr');
  assert.deepEqual([lines.count, lines.ext], [2, 'txt']);
  assert.equal(formatText(people, readFormat({ format: 'sep', sep: 'comma' }), offered).text, 'camille.durand@exemple.fr, ines.marchand@exemple.fr');
  assert.equal(formatText(people, readFormat({ format: 'sep', sep: 'custom', custom: '|' }), offered).text, 'camille.durand@exemple.fr|ines.marchand@exemple.fr');
  assert.equal(formatText(people, readFormat({ format: 'sep', names: true }), offered).text, 'Camille Durand <camille.durand@exemple.fr>; "Durand, Inès" <ines.marchand@exemple.fr>');
  assert.equal(formatText([], readFormat({ format: 'sep' }), offered).text, '');
});

test('le tableau et le CSV : les colonnes choisies, dans l\'ordre de l\'annuaire ; une formule est protégée, une tabulation ne casse pas une colonne', () => {
  assert.deepEqual(offered.map(column => column.key), ['name', 'email', 'title', 'phone', 'level:0', 'field:Contrat']);
  assert.deepEqual(pickColumns(offered, readFormat({})).map(column => column.key), DEFAULT_COLUMNS.slice(), 'au départ : nom, adresse et poste');
  assert.deepEqual(pickColumns(offered, readFormat({ columns: ['level:0', 'name'] })).map(column => column.key), ['name', 'level:0'], 'l\'ordre est celui de l\'annuaire');
  assert.deepEqual(pickColumns(offered, readFormat({ columns: ['field:Absent'] })).map(column => column.key), ['name', 'email'], 'une colonne disparue : le départ, jamais un tableau vide');
  const table = formatText(people, readFormat({ format: 'table' }), offered);
  assert.deepEqual([table.ext, table.count], ['tsv', 4]);
  assert.deepEqual(table.text.split('\n')[0].split('\t'), ['Nom', 'E-mail', 'Poste']);
  assert.equal(table.text.split('\n')[2].split('\t')[2], '\'=SOMME(A1)', 'un tableur ne prend pas ce texte pour une formule');
  assert.equal(table.text.split('\n').length, 5, 'une ligne d\'en-têtes, une par personne : les personnes sans adresse y sont');
  const tabbed = tableText([{ name: 'A\tB', email: 'a@x.fr' }], [{ label: 'Nom', of: person => person.name }, { label: 'E-mail', of: person => person.email }]);
  assert.equal(tabbed, 'Nom\tE-mail\nA B\ta@x.fr');
  const csv = formatText(people, readFormat({ format: 'csv', columns: ['name', 'email', 'phone'] }), offered);
  assert.equal(csv.ext, 'csv');
  assert.ok(csv.text.startsWith('﻿Nom;E-mail;Téléphone\r\n'), 'point-virgule et BOM : le tableur français l\'ouvre sans assistant');
  assert.ok(csv.text.includes('\r\nDurand, Inès;'), 'la virgule n\'est pas un séparateur de ce CSV : le nom reste lisible');
});

test('le nom du fichier : celui de l\'annuaire et de la liste, sans ce qu\'un nom de fichier refuse, le jour et l\'extension', () => {
  assert.equal(fileName('Principal Finances et achats', '2026-12-08', 'txt'), 'principal-finances-et-achats-2026-12-08.txt');
  assert.equal(fileName('A/B: C?', '2026-12-08', 'tsv'), 'a-b-c-2026-12-08.tsv');
  assert.equal(fileName('***', '2026-12-08'), 'annuaire-2026-12-08.csv');
  assert.equal(csvName('Annuaire principal', '2026-12-08'), 'annuaire-principal-2026-12-08.csv');
});

test('la garde de formule : début « = », « + », « - », « @ » ou tabulation ; un retour à la ligne devient une espace', () => {
  for (const text of ['=1+1', '+33 6', '-12', '@x', '\tx']) assert.equal(formulaSafe(text), `'${text}`);
  assert.equal(formulaSafe('Rien à dire'), 'Rien à dire');
  assert.equal(formulaSafe('a\r\nb'), 'a b');
  assert.equal(formulaSafe(null), '');
});
