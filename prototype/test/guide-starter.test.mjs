// Le contenu d'un guide neuf (module Guide, 01/12) : le tuto et les cinq exemples. La structure est sûre (chaque mère avant ses filles, chaque champ appartient à
// son type, chaque texte existe en français et en anglais) et rien n'est écrit dans une colonne que le guide n'a pas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STARTER, starterPlan, starterRows } from '../js/guide/guide-starter.js';
import { readConfig } from '../js/guide/guide-config.js';
import { BUILTIN_TYPES, withBuiltins, dayOf } from '../js/guide/guide-types.js';
import { GUIDE_STARTER_STRINGS } from '../js/i18n/i18n-guide-starter.js';

const base = readConfig({ title: 'Title', parent: 'Parent', keywords: 'Keywords', steps: 'Steps', details: 'Details',
  roles: [{ col: 'Contact', label: 'Pour demander', preset: 'ask' }] });
const columns = { kind: 'Type', pieces: 'Documents', delay: 'Delay', audience: 'Audience', form: 'Form_link', answer: 'Answer', source: 'Source', phone: 'Phone',
  hours: 'Hours', say: 'What_to_say', where: 'Place', bring: 'Bring', booking: 'Booking_link', when: 'When' };
const config = withBuiltins(base, columns);
const lang = code => key => GUIDE_STARTER_STRINGS[code][key] ?? `?${key}`;

test('démarrage : chaque mère vient avant ses filles, et chaque champ appartient au type de sa démarche', () => {
  const seen = new Set();
  for (const node of STARTER) {
    assert.ok(node.parent === null || seen.has(node.parent), `${node.id} : sa mère est écrite avant`);
    seen.add(node.id);
    const type = BUILTIN_TYPES.find(each => each.id === node.kind);
    assert.ok(type, `${node.id} : un type livré`);
    for (const part of node.parts.filter(each => each.startsWith('x.'))) assert.ok(type.fields.includes(part.slice(2)), `${node.id} : ${part} est un champ du type ${node.kind}`);
  }
  assert.equal(STARTER.filter(node => node.parent === null && node.id.startsWith('ex-')).length, 5, 'cinq exemples');
  assert.ok(STARTER.some(node => node.id === 'tuto'));
});

test('démarrage : chaque texte existe en français et en anglais, et les dates d\'un parcours se lisent dans les deux langues', () => {
  for (const code of ['fr', 'en']) {
    for (const node of STARTER) for (const part of node.parts) assert.ok(GUIDE_STARTER_STRINGS[code][`gd.st.${node.id}.${part}`], `${code} ${node.id}.${part}`);
  }
  assert.deepEqual(Object.keys(GUIDE_STARTER_STRINGS.fr), Object.keys(GUIDE_STARTER_STRINGS.en));
  for (const code of ['fr', 'en']) {
    const days = STARTER.filter(node => node.parts.includes('x.when')).map(node => dayOf(GUIDE_STARTER_STRINGS[code][`gd.st.${node.id}.x.when`]));
    assert.ok(days.every(Number.isFinite), `${code} : des jours`);
    assert.deepEqual([...days].sort((a, b) => a - b), days, `${code} : rangés du plus tôt au plus tard`);
  }
});

test('démarrage : seules les colonnes du guide sont écrites, le contact en texte seulement sans annuaire, le type seulement s\'il existe', () => {
  const plan = starterPlan(config, lang('fr'), { contactText: true });
  const known = new Set(['Title', 'Keywords', 'Steps', 'Details', 'Contact', ...Object.values(columns)]);
  assert.equal(plan.length, STARTER.length);
  for (const node of plan) for (const col of Object.keys(node.record)) assert.ok(known.has(col), `${node.id} : ${col}`);
  const leave = plan.find(node => node.id === 'ex-leave');
  assert.equal(leave.record.Type, 'request');
  assert.equal(leave.record.Delay, '5 jours ouvrés avant le départ');
  assert.equal(leave.record.Contact, 'Service des ressources humaines');
  assert.equal(leave.record.Steps.split('\n').length, 3);
  assert.ok(!('Parent' in leave.record), 'la mère est posée par le contrôle, d\'après la ligne écrite');
  const withDirectory = starterPlan(config, lang('fr'), { contactText: false });
  assert.ok(withDirectory.every(node => !('Contact' in node.record)), 'une colonne qui vise l\'annuaire reste vide');
  const bare = starterPlan(base, lang('fr'), { contactText: true });
  assert.ok(bare.every(node => !('Type' in node.record) && !('Delay' in node.record)), 'sans types installés, ni type ni champ de type');
  assert.ok(bare.find(node => node.id === 'ex-leave').record.Title, 'mais le titre et les étapes sont là');
});

test('démarrage : la configuration garde les numéros de ligne écrits, bornés et sans doublon', () => {
  assert.deepEqual(starterRows([3, 3, 4, 0, -1, 2.5, 'x']), [3, 4]);
  assert.equal(starterRows(Array.from({ length: 300 }, (_, at) => at + 1)).length, 100);
  assert.deepEqual(readConfig({ ...base, starter: [5, 5, 6, 'a', 0] }).starter, [5, 6]);
  assert.deepEqual(readConfig({}).starter, []);
});
