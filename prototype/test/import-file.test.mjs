// « Nouveau > Importer » (contrats 5.4, point 1) : les formats d'une app, le fichier reconnu par ses extensions, l'ouverture qu'on passe à l'app. Le sélecteur de fichier
// est du navigateur : ce que GFS lui demande (un champ caché, cliqué dans le geste de la personne) se teste ici, ce que le navigateur en fait se mesure dans le labo (run-importer.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { importFormats, acceptsFile, importOpening, templateOpening, personOpening, reservationOpening, openingKind, acceptsOpening, carriesFile, pickFile } from '../js/files/import-file.js';
import { publipostage, automation, form } from './helpers.mjs';

test('les formats d\'une app : chacun avec le type qu\'il crée, dans l\'ordre du manifeste', () => {
  const formats = importFormats(publipostage());
  assert.deepEqual(formats.map(({ item, type }) => [item.valeur, type.valeur, type.icone]), [['excel', 'grille', 'grid'], ['markdown', 'document', 'doc'], ['powerpoint', 'presentation', 'slides'], ['word', 'document', 'doc'],
    ['html', 'document', 'doc'], ['opendocument', 'document', 'doc']]);
  assert.deepEqual(importFormats(automation()), [], 'une app sans `actions.importer` n\'a rien dans « Importer »');
  assert.deepEqual(importFormats(form()), []);
});

test('un format dont le type n\'est pas déclaré par l\'app est écarté', () => {
  const m = publipostage();
  m.actions.importer.push({ valeur: 'keynote', type: 'tableau', nom: { fr: 'Keynote', en: 'Keynote' }, extensions: ['.key'] });
  assert.deepEqual(importFormats(m).map(({ item }) => item.valeur), ['excel', 'markdown', 'powerpoint', 'word', 'html', 'opendocument']);
  delete m.actions;
  assert.deepEqual(importFormats(m), []);
});

test('le fichier choisi doit porter l\'une des extensions du format, quelle que soit la casse', () => {
  const excel = ['.xlsx', '.xlsm'];
  assert.equal(acceptsFile('Budget 2026.xlsx', excel), true);
  assert.equal(acceptsFile('BUDGET.XLSM', excel), true);
  assert.equal(acceptsFile('budget.xls', excel), false, 'l\'ancien format n\'est pas proposé par le sélecteur : un .xls choisi malgré tout est dit avant d\'ouvrir l\'app');
  assert.equal(acceptsFile('xlsx', excel), false, 'une extension, pas un nom qui se termine par ces lettres');
  assert.equal(acceptsFile('notes.md.exe', ['.md']), false);
  assert.equal(acceptsFile('', excel), false);
});

test('l\'ouverture d\'un import : « Nouveau » du type du format, avec le format et le fichier, raison « importer »', () => {
  const entry = { app: 'publipostage', valeur: 'excel', type: 'grille' };
  const file = { name: 'budget.xlsx' };
  const opening = importOpening(entry, file, 'Clients');
  assert.deepEqual(opening, { fichier: null, type: 'grille', dossier: 'Clients', raison: 'importer', importation: { valeur: 'excel', fichier: file } });
  assert.equal(opening.importation.fichier, file, 'le même objet : GFS ne lit pas le fichier, le sous-cadre le lira');
});

test('le genre d\'une ouverture range « importer » à part de « nouveau » et de « fichier »', () => {
  assert.equal(openingKind({ fichier: { id: '3', type: 'document' }, type: 'document', raison: 'explorateur' }), 'fichier');
  assert.equal(openingKind({ fichier: null, type: 'document', raison: 'nouveau' }), 'nouveau');
  assert.equal(openingKind(importOpening({ valeur: 'excel', type: 'grille' }, {}, '')), 'importer');
  assert.equal(openingKind(templateOpening({ type: 'document', id: 'facture' }, '')), 'modele');
});

test('l\'ouverture d\'un modèle de départ : « Nouveau » d\'un type avec l\'identifiant du modèle, sans fichier ni importation (contrats 5.2, point 3)', () => {
  const opening = templateOpening({ app: 'publipostage', type: 'presentation', id: 'proposition-commerciale', label: 'Présentation commerciale' }, 'Ventes');
  assert.deepEqual(opening, { fichier: null, type: 'presentation', dossier: 'Ventes', raison: 'modele', modele: { id: 'proposition-commerciale' } });
  assert.equal(Object.hasOwn(opening, 'importation'), false);
  assert.equal(acceptsOpening({ ouverture: { nouveau: true } }, openingKind(opening)), false, 'un « Nouveau » déclaré ne vaut pas `ouverture.modele` : l\'app doit dire qu\'elle sait ouvrir un modèle');
  assert.equal(acceptsOpening({ ouverture: { modele: true } }, openingKind(opening)), true);
  assert.equal(acceptsOpening(null, 'modele'), false);
});

test('l\'ouverture d\'une personne : « Insérer dans… » ; cinq textes, sans fichier ni type ; un genre à part, que l\'app doit déclarer, et qui part une seule fois (contrats 5.4, point 16)', () => {
  const opening = personOpening({ nom: 'Léa Garnier', email: 'lea@exemple.fr', titre: 'Cheffe', telephone: '', annuaire: 'Annuaire principal', row: 4, fields: { a: 1 } });
  assert.deepEqual(opening, { fichier: null, type: null, dossier: '', raison: 'personne',
    personne: { nom: 'Léa Garnier', email: 'lea@exemple.fr', titre: 'Cheffe', telephone: '', annuaire: 'Annuaire principal' } }, 'ni numéro de ligne, ni champs');
  assert.deepEqual(personOpening({ nom: 'Noé' }).personne, { nom: 'Noé', email: '', titre: '', telephone: '', annuaire: '' }, 'ce qui manque devient vide');
  assert.equal(openingKind(opening), 'personne');
  assert.equal(acceptsOpening({ ouverture: { nouveau: true, modele: true } }, 'personne'), false, 'les autres genres ne valent pas `ouverture.personne`');
  assert.equal(acceptsOpening({ ouverture: { personne: true } }, 'personne'), true);
  assert.equal(carriesFile(opening), true, 'une réouverture de l\'app ne reprend pas la personne');
  assert.equal(carriesFile(templateOpening({ type: 'document', id: 'x' }, '')), false);
});

test('l\'ouverture d\'une réservation : « Réserver » ; la salle et le créneau, sans fichier ni type ; un genre à part, que l\'app doit déclarer, et qui part une seule fois (contrats 5.4, point 22)', () => {
  const opening = reservationOpening({ lieu: { nom: 'Salle Atlas', table: 'Directory_Places', ligne: 4, usage: 'Meeting' }, debut: 1793192400, fin: 1793196000, extra: 1 });
  assert.deepEqual(opening, { fichier: null, type: null, dossier: '', raison: 'reservation',
    reservation: { lieu: { nom: 'Salle Atlas', table: 'Directory_Places', ligne: 4 }, debut: 1793192400, fin: 1793196000 } }, 'rien d\'autre que la salle et le créneau');
  assert.deepEqual(reservationOpening({ lieu: { nom: 'Salle B' }, debut: 10, fin: 20 }).reservation.lieu, { nom: 'Salle B', table: null, ligne: null }, 'ce que GFS ne connaît pas vaut null');
  assert.equal(openingKind(opening), 'reservation');
  assert.equal(acceptsOpening({ ouverture: { nouveau: true, personne: true } }, 'reservation'), false, 'les autres genres ne valent pas `ouverture.reservation`');
  assert.equal(acceptsOpening({ ouverture: { reservation: true } }, 'reservation'), true);
  assert.equal(carriesFile(opening), true, 'une réouverture de l\'app ne reprend pas la réservation');
});

// Un document de faux : le champ `file` caché que `pickFile` pose, avec ce que `pickFile` en attend (des écouteurs, `remove`, `click`).
function fakeDoc() {
  const doc = { appended: [], body: { append: node => doc.appended.push(node) } };
  doc.createElement = tag => {
    const input = Object.assign(new EventTarget(), { tag, files: null, removed: false, clicks: 0 });
    input.remove = () => { input.removed = true; };
    input.click = () => { input.clicks += 1; };
    return input;
  };
  return doc;
}

test('le sélecteur est un champ « file » caché, posé dans la page et cliqué dans l\'appel même (le geste de la personne)', () => {
  const doc = fakeDoc();
  void pickFile(doc, '.xlsx,.xlsm');
  const [input] = doc.appended;
  assert.equal(doc.appended.length, 1);
  assert.deepEqual([input.tag, input.type, input.accept, input.hidden], ['input', 'file', '.xlsx,.xlsm', true]);
  assert.equal(input.clicks, 1, 'cliqué avant tout `await` : le navigateur refuse un sélecteur ouvert hors du geste');
});

test('le fichier choisi est rendu, et le champ retiré de la page', async () => {
  const doc = fakeDoc();
  const picking = pickFile(doc, '.md');
  const [input] = doc.appended;
  const file = { name: 'notes.md' };
  input.files = [file];
  input.dispatchEvent(new Event('change'));
  assert.equal(await picking, file);
  assert.equal(input.removed, true);
});

test('annuler le sélecteur rend `null` (rien ne s\'ouvre), un changement sans fichier aussi', async () => {
  const doc = fakeDoc();
  const cancelled = pickFile(doc, '.md');
  doc.appended[0].dispatchEvent(new Event('cancel'));
  assert.equal(await cancelled, null);
  assert.equal(doc.appended[0].removed, true);
  const empty = pickFile(doc, '.md');
  doc.appended[1].files = [];
  doc.appended[1].dispatchEvent(new Event('change'));
  assert.equal(await empty, null);
});

test('ce que l\'app sait d\'une ouverture : la déclaration `ouverture` du manifeste, faux sans elle (contrats 2.2)', () => {
  const m = { ouverture: { fichier: true, nouveau: true, importer: false } };
  assert.equal(acceptsOpening(m, 'fichier'), true);
  assert.equal(acceptsOpening(m, 'importer'), false);
  assert.equal(acceptsOpening(m, 'lire'), false, 'un genre absent vaut faux');
  assert.equal(acceptsOpening({}, 'nouveau'), false, 'sans `ouverture`, GFS ouvre l\'app sur son modèle habituel et le dit');
  assert.equal(acceptsOpening(null, 'nouveau'), false, 'une app absente ou invalide');
  assert.equal(acceptsOpening({ ouverture: { nouveau: 'oui' } }, 'nouveau'), false, 'seul `true` vaut oui');
});

test('le catalogue de GFS : ce que chaque app sait d\'une ouverture, tel que le contrôleur le tenait avant le 09/11', () => {
  const read = id => JSON.parse(readFileSync(new URL(`../manifestes/${id}.json`, import.meta.url), 'utf8'));
  const known = id => ['fichier', 'nouveau', 'importer', 'lire'].filter(kind => acceptsOpening(read(id), kind));
  assert.deepEqual(known('publipostage'), ['fichier', 'nouveau', 'importer', 'lire']);
  assert.deepEqual(known('form'), ['fichier', 'nouveau']);
  assert.deepEqual(known('bi'), ['fichier', 'nouveau']);
  assert.deepEqual(known('automation'), []);
  assert.deepEqual(['publipostage', 'form', 'bi', 'automation'].filter(id => read(id).permanente === true), ['publipostage'], 'seule Publipostage+ ne se retire pas');
});
