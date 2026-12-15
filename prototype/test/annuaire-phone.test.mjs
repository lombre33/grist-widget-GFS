// Le format du numéro de téléphone (module Annuaire, demande du porteur du 15/12 : « un format français par défaut qui saute tous les 2 caractères, mais prévoir
// dans les paramètres du champ de pouvoir changer : l'indicatif, le format US, etc. ») : l'affichage, la frappe, le curseur, le réglage et ce que la fenêtre
// « Modifier » écrit (rien tant que la personne ne change pas le numéro). Rien ne parle à Grist ici ; l'écran se mesure dans le labo (run-annuaire-telephone.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatPhone, typePhone, applyTyping, readPhoneFormat, phoneFormatPart, phoneFormatOf, phoneActive, DEFAULT_PHONE, PHONE_COUNTRIES } from '../js/annuaire/annuaire-phone.js';
import { readConfig, writeConfig } from '../js/annuaire/annuaire-config.js';
import { schemaOf } from '../js/annuaire/annuaire-schema.js';
import { buildPeople } from '../js/annuaire/annuaire-model.js';
import { editableFields, personValues, changesOf } from '../js/annuaire/annuaire-edit.js';
import { telHref } from '../js/annuaire/annuaire-items.js';
import { documentFixture, configFixture } from './annuaire-fixtures.mjs';

const FR = DEFAULT_PHONE;
const FR_INTL = { country: 'FR', intl: true };
const US = { country: 'US', intl: false };

// Une saisie à la main : un « input » qui garde son texte et son curseur, comme celui de la page.
function typing(format, previous = '') {
  const input = { value: previous, selectionStart: previous.length, setSelectionRange(a) { this.selectionStart = a; } };
  const type = (text) => {
    for (const sign of text) {
      const at = input.selectionStart;
      const before = input.value;
      input.value = before.slice(0, at) + sign + before.slice(at);
      input.selectionStart = at + 1;
      applyTyping(input, { inputType: 'insertText' }, format, before);
    }
    return input;
  };
  const erase = () => {
    const at = input.selectionStart;
    const before = input.value;
    input.value = before.slice(0, Math.max(0, at - 1)) + before.slice(at);
    input.selectionStart = Math.max(0, at - 1);
    applyTyping(input, { inputType: 'deleteContentBackward' }, format, before);
    return input;
  };
  return { input, type, erase };
}

test('par défaut, un numéro français se groupe par deux chiffres', () => {
  assert.equal(formatPhone('0612345678'), '06 12 34 56 78');
  assert.equal(formatPhone('06.12.34.56.78'), '06 12 34 56 78');
  assert.equal(formatPhone('06-12-34-56-78'), '06 12 34 56 78');
  assert.equal(formatPhone('06 12 34 56 78'), '06 12 34 56 78');
  assert.equal(formatPhone('01 02 03 04 11'), '01 02 03 04 11');
  assert.equal(formatPhone('612345678'), '06 12 34 56 78', 'sans le zéro de tête : on le remet, il y a bien neuf chiffres');
});

test('un numéro qu\'on ne sait pas lire n\'est jamais touché', () => {
  for (const text of ['4321', '0612345', 'poste 4321', '06 12 34 56 78 poste 12', '06 12 34 56 78 / 04 11 22 33 44', 'standard du lundi', '+44 20 7946 0958', '', '   ']) {
    assert.equal(formatPhone(text), text, `« ${text} » reste tel quel`);
  }
  assert.equal(formatPhone(null), '');
  assert.equal(formatPhone(undefined), '');
});

test('avec le réglage « national », un numéro écrit avec « + » n\'est pas touché ; avec l\'indicatif, il s\'écrit comme les autres', () => {
  assert.equal(formatPhone('+33612345678'), '+33612345678');
  assert.equal(formatPhone('+33 (0)6 12 34 56 78'), '+33 (0)6 12 34 56 78');
  assert.equal(formatPhone('0612345678', FR_INTL), '+33 6 12 34 56 78');
  assert.equal(formatPhone('+33612345678', FR_INTL), '+33 6 12 34 56 78');
  assert.equal(formatPhone('+33 (0)6 12 34 56 78', FR_INTL), '+33 6 12 34 56 78');
  assert.equal(formatPhone('0033612345678', FR_INTL), '+33 6 12 34 56 78');
  assert.equal(formatPhone('+44 20 7946 0958', FR_INTL), '+44 20 7946 0958', 'l\'indicatif d\'un autre pays : tel quel');
});

test('les autres pays : États-Unis et Canada, Suisse, Espagne', () => {
  assert.equal(formatPhone('5551234567', US), '(555) 123-4567');
  assert.equal(formatPhone('15551234567', US), '(555) 123-4567');
  assert.equal(formatPhone('5551234567', { country: 'US', intl: true }), '+1 (555) 123-4567');
  assert.equal(formatPhone('0791234567', { country: 'CH', intl: false }), '079 123 45 67');
  assert.equal(formatPhone('0791234567', { country: 'CH', intl: true }), '+41 79 123 45 67');
  assert.equal(formatPhone('612345678', { country: 'ES', intl: false }), '612 34 56 78');
  assert.equal(formatPhone('612345678', { country: 'ES', intl: true }), '+34 612 34 56 78');
  for (const [country, info] of Object.entries(PHONE_COUNTRIES)) {
    assert.equal(info.sample.replace(/\D/g, '').length, info.trunk.length + info.nsn, `l'exemple de ${country} a ses chiffres`);
  }
});

test('« Aucun format » laisse tout comme saisi', () => {
  const none = { country: 'none', intl: false };
  assert.equal(phoneActive(none), false);
  assert.equal(formatPhone('0612345678', none), '0612345678');
  assert.equal(typePhone('0612345678', none), '0612345678');
});

test('à la frappe, les chiffres se groupent par deux, caractère après caractère', () => {
  const states = [];
  const typingFr = typing(FR);
  for (const sign of '0612345678') states.push(typingFr.type(sign).value);
  assert.deepEqual(states, ['0', '06', '06 1', '06 12', '06 12 3', '06 12 34', '06 12 34 5', '06 12 34 56', '06 12 34 56 7', '06 12 34 56 78']);
  assert.equal(typingFr.input.selectionStart, 14, 'le curseur reste à la fin');
  assert.equal(typing(FR).type('06 12 34').value, '06 12 34', 'des espaces tapés : le même texte');
});

test('un numéro collé se remet au format, un texte tapé n\'est pas touché', () => {
  assert.equal(typePhone('06.12.34.56.78', FR), '06 12 34 56 78');
  assert.equal(typePhone('0612345678 poste 4', FR), '0612345678 poste 4');
  assert.equal(typePhone('+33 6 12', FR), '+33 6 12', 'tapé avec « + » en mode national : tel quel');
  assert.equal(typePhone('06 12 34 56 78 9', FR), '06 12 34 56 78 9', 'les chiffres en trop se posent après un espace');
});

test('avec l\'indicatif, le « +33 » vient dès le premier chiffre et le zéro de tête s\'efface', () => {
  const states = [];
  const typingFr = typing(FR_INTL);
  for (const sign of '0612') states.push(typingFr.type(sign).value);
  assert.deepEqual(states, ['+33 ', '+33 6', '+33 6 1', '+33 6 12']);
  assert.equal(typePhone('+3', FR_INTL), '+3', 'le « + » et le début de l\'indicatif restent tels que tapés');
  assert.equal(typePhone('+', FR_INTL), '+');
  assert.equal(typePhone('+44 20 79', FR_INTL), '+44 20 79', 'un autre indicatif : tel quel');
  assert.equal(typePhone('0612345678', FR_INTL), '+33 6 12 34 56 78', 'collé');
});

test('le format américain se bâtit à la frappe', () => {
  const states = [];
  const typingUs = typing(US);
  for (const sign of '5551234567') states.push(typingUs.type(sign).value);
  assert.deepEqual(states, ['(5', '(55', '(555', '(555) 1', '(555) 12', '(555) 123', '(555) 123-4', '(555) 123-45', '(555) 123-456', '(555) 123-4567']);
});

test('Retour arrière : un chiffre s\'efface, un séparateur ne bloque pas', () => {
  const t = typing(FR, '06 12 34 56 78');
  assert.equal(t.erase().value, '06 12 34 56 7');
  assert.equal(t.erase().value, '06 12 34 56');
  assert.equal(t.erase().value, '06 12 34 5', 'le curseur est derrière l\'espace : l\'espace s\'en va avec le chiffre d\'avant');
  const middle = typing(FR, '06 12 34');
  middle.input.selectionStart = 6; // « 06 12 |34 »
  assert.equal(middle.erase().value, '06 13 4', 'un seul chiffre part, le curseur reste devant « 34 »');
  const intl = typing(FR_INTL, '+33 6');
  assert.equal(intl.erase().value, '', 'vidé jusqu\'à l\'indicatif : le champ se vide');
});

test('le curseur reste devant les mêmes chiffres quand on tape au milieu', () => {
  const t = typing(FR, '06 12 56');
  t.input.selectionStart = 5; // « 06 12| 56 »
  t.type('34');
  assert.equal(t.input.value, '06 12 34 56');
  assert.equal(t.input.selectionStart, 9, 'devant « 56 », comme avant la frappe');
});

test('le réglage : valeurs de départ, relecture, écriture seulement quand il change', () => {
  assert.deepEqual(readPhoneFormat(undefined), { country: 'FR', intl: false });
  assert.deepEqual(readPhoneFormat({ country: 'XX', intl: 'oui' }), { country: 'FR', intl: false }, 'un pays inconnu, un indicatif qui n\'est pas vrai : les valeurs de départ');
  assert.deepEqual(readPhoneFormat({ country: 'US', intl: true }), { country: 'US', intl: true });
  assert.deepEqual(phoneFormatPart({}), {}, 'rien n\'est écrit tant que le réglage est celui de départ');
  assert.deepEqual(phoneFormatPart({ phoneFormat: { country: 'FR', intl: false } }), {});
  assert.deepEqual(phoneFormatPart({ phoneFormat: { country: 'none' } }), { phoneFormat: { country: 'none', intl: false } });
  const config = readConfig({ ...configFixture(), phoneFormat: { country: 'US', intl: true } });
  assert.deepEqual(config.phoneFormat, { country: 'US', intl: true });
  assert.deepEqual(readConfig(writeConfig(config)).phoneFormat, { country: 'US', intl: true }, 'il survit à l\'écriture');
  assert.equal('phoneFormat' in readConfig(configFixture()), false, 'une configuration écrite avant se relit à l\'identique');
  assert.deepEqual(phoneFormatOf(readConfig(configFixture())), DEFAULT_PHONE);
});

const doc = documentFixture();
const schema = schemaOf(doc._grist_Tables, doc._grist_Tables_column);
const t = key => key;

test('la liste montre le numéro au format réglé : par défaut en français, l\'américain quand on le choisit', () => {
  const data = structuredClone(doc);
  data.Personnes.Tel = ['0102030411', '(555) 123 4567', '4321', '', '', ''];
  const at = config => buildPeople(config, 'Personnes', data, schema).map(person => person.phone);
  const fr = at(readConfig(configFixture()));
  assert.ok(fr.includes('01 02 03 04 11'));
  assert.ok(fr.includes('4321'), 'un numéro qu\'on ne sait pas lire reste tel quel');
  assert.ok(at(readConfig({ ...configFixture(), phoneFormat: { country: 'none' } })).includes('0102030411'), 'sans format : tel que dans la table');
  assert.ok(at(readConfig({ ...configFixture(), phoneFormat: { country: 'FR', intl: true } })).includes('+33 1 02 03 04 11'));
  assert.ok(telHref('+33 1 02 03 04 11') === 'tel:+33102030411', 'le lien d\'appel lit aussi le numéro avec l\'indicatif');
  assert.ok(telHref('(555) 123-4567') === 'tel:5551234567');
});

test('« Modifier » : le numéro s\'ouvre au format réglé, et rien n\'est écrit tant que la personne ne le change pas', () => {
  const data = structuredClone(doc);
  data.Personnes.Tel = ['0102030411', '', '', '', '', ''];
  const config = readConfig(configFixture());
  const { fields } = editableFields(config, schema, 'Personnes', t);
  const phone = fields.find(field => field.key === 'phone');
  assert.deepEqual(phone.phone, { country: 'FR', intl: false }, 'le champ porte le format');
  const before = personValues(fields, data.Personnes, data.Personnes.id[0]);
  assert.equal(before.phone, '01 02 03 04 11', 'ouvert au format');
  const same = { ...before };
  assert.deepEqual(changesOf(fields, before, same), [], 'rien d\'écrit : la table garde « 0102030411 »');
  const changed = { ...before, phone: '01 02 03 04 12' };
  assert.deepEqual(changesOf(fields, before, changed).map(change => change.field.key), ['phone']);
  const none = editableFields(readConfig({ ...configFixture(), phoneFormat: { country: 'none' } }), schema, 'Personnes', t).fields.find(field => field.key === 'phone');
  assert.equal('phone' in none, false, 'sans format, le champ n\'en porte aucun');
});
