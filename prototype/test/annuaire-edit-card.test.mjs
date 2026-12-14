// La fiche de la fenêtre « Modifier » (js/annuaire/annuaire-edit-card.js ; demande du porteur du 14/12 : à la relecture, la carte avec ce qui a changé, avant et après).
// Le modèle de la fiche relue et le nom de l'en-tête sont des fonctions pures : on les essaie ici, sans page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cardModel, headOf, liveNameOf } from '../js/annuaire/annuaire-edit-card.js';
import { changesOf } from '../js/annuaire/annuaire-edit.js';

const FIELDS = [
  { key: 'first', label: 'Prénom', genre: 'text', group: 'identity' },
  { key: 'name', label: 'Nom de famille', genre: 'text', group: 'identity' },
  { key: 'title', label: 'Poste', genre: 'text', group: 'identity' },
  { key: 'email', label: 'E-mail', genre: 'text', group: 'contact' },
  { key: 'phone', label: 'Téléphone', genre: 'text', group: 'contact' },
  { key: 'Contrat', label: 'Contrat', genre: 'choice', group: 'info' },
  { key: 'Teletravail', label: 'Télétravail', genre: 'bool', group: 'info' },
];
const LOCKED = [{ key: 'Pole', label: 'Pôle', group: 'info', why: 'path', table: 'Structures' }];
const BEFORE = { first: 'Camille', name: 'Durand', title: 'Cheffe du budget', email: 'camille@exemple.fr', phone: '', Contrat: 'Titulaire', Teletravail: false };
const speak = (field, value) => (field.genre === 'bool' ? (value ? 'Oui' : 'Non') : String(value ?? ''));
const model = after => cardModel({ fields: FIELDS, locked: LOCKED, lockedText: entry => (entry.key === 'Pole' ? 'Pôle Numérique' : ''), before: BEFORE, after,
  changes: changesOf(FIELDS, BEFORE, after), speak });
const rowOf = (sections, key) => sections.flatMap(section => section.rows).find(row => row.key === key);

test('la fiche relue : les valeurs changées montrent l’avant et l’après, les autres se lisent', () => {
  const sections = model({ ...BEFORE, email: 'c.durand@exemple.fr', phone: '01 02 03 04 05', Teletravail: true });
  const email = rowOf(sections, 'email');
  assert.deepEqual([email.changed, email.was, email.now], [true, 'camille@exemple.fr', 'c.durand@exemple.fr']);
  const phone = rowOf(sections, 'phone');
  assert.deepEqual([phone.changed, phone.was, phone.now], [true, '', '01 02 03 04 05'], 'une valeur ajoutée : l’avant est vide (la fenêtre dira « Non renseigné »)');
  assert.equal(rowOf(sections, 'Teletravail').now, 'Oui');
  const contract = rowOf(sections, 'Contrat');
  assert.deepEqual([contract.changed, contract.now], [false, 'Titulaire'], 'une valeur qui ne change pas reste sur la fiche, sans marque');
});

test('le nom, le prénom et le poste que l’en-tête dit déjà ne sont pas répétés quand ils ne changent pas', () => {
  const sections = model({ ...BEFORE, email: 'c.durand@exemple.fr' });
  for (const key of ['first', 'name', 'title']) assert.equal(rowOf(sections, key), undefined, key);
  assert.deepEqual(sections.map(section => section.group), ['contact', 'info'], 'les groupes vides (ici l’identité) ne sont pas dessinés');
});

test('un nom changé est une ligne changée de l’identité', () => {
  const sections = model({ ...BEFORE, name: 'Durand-Martin' });
  assert.deepEqual(sections[0].group, 'identity');
  const name = rowOf(sections, 'name');
  assert.deepEqual([name.changed, name.was, name.now], [true, 'Durand', 'Durand-Martin']);
});

test('une valeur vidée est une ligne changée (l’après est vide) ; une valeur vide qui ne change pas n’est pas là', () => {
  const sections = model({ ...BEFORE, email: '' });
  const email = rowOf(sections, 'email');
  assert.deepEqual([email.changed, email.was, email.now], [true, 'camille@exemple.fr', '']);
  assert.equal(rowOf(sections, 'phone'), undefined);
});

test('une valeur qu’une autre table porte se lit sur la fiche, jamais changée ; sans texte, pas de ligne', () => {
  const sections = model({ ...BEFORE, email: 'x@exemple.fr' });
  const pole = rowOf(sections, 'Pole');
  assert.deepEqual([pole.changed, pole.now], [false, 'Pôle Numérique']);
  const none = cardModel({ fields: FIELDS, locked: LOCKED, lockedText: () => '', before: BEFORE, after: BEFORE, changes: [], speak });
  assert.equal(none.flatMap(section => section.rows).some(row => row.key === 'Pole'), false);
});

test('l’en-tête : le nom composé comme l’annuaire, le poste du formulaire ou celui que la fiche porte', () => {
  const config = { first: 'Prenom', name: 'Nom', order: 'last-first' };
  const nameOf = liveNameOf({ fields: FIELDS, config, person: { name: 'DURAND Camille' } });
  assert.equal(headOf({ fields: FIELDS, locked: [], lockedText: () => '', values: { ...BEFORE, name: 'Martin' }, nameOf }).name, nameOf({ ...BEFORE, name: 'Martin' }));
  assert.match(nameOf({ ...BEFORE, name: 'Martin' }), /Martin/);
  assert.match(nameOf({ ...BEFORE, name: 'Martin' }), /Camille/);
  assert.equal(headOf({ fields: FIELDS, locked: [], lockedText: () => '', values: { ...BEFORE, title: ' Directrice ' }, nameOf }).title, 'Directrice');
  const entry = { key: 'title', label: 'Poste', group: 'identity', why: 'path' };
  const noTitle = FIELDS.filter(field => field.key !== 'title');
  assert.equal(headOf({ fields: noTitle, locked: [entry], lockedText: () => 'Cheffe du pôle', values: BEFORE, nameOf }).title, 'Cheffe du pôle');
});

test('le nom vient de la fiche quand le formulaire ne le porte pas (il est dans une autre table)', () => {
  const noName = FIELDS.filter(field => field.key !== 'name');
  const nameOf = liveNameOf({ fields: noName, config: { first: 'Prenom', name: 'Nom' }, person: { name: 'Camille Durand' } });
  assert.equal(nameOf({ first: 'Autre' }), 'Camille Durand');
  const noFirst = FIELDS.filter(field => field.key !== 'first');
  const onlyFamily = liveNameOf({ fields: noFirst, config: { first: 'Prenom', name: 'Nom' }, person: { name: 'Camille Durand' } });
  assert.equal(onlyFamily({ name: 'Martin' }), 'Camille Durand', 'le prénom n’est pas modifiable ici : composer sans lui ferait perdre la moitié du nom');
});
