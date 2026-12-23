// L'onglet « Audit » de la fenêtre « Sécurité », sa partie sans écran : le fichier des notes (bibliotheques/notes-audit.json, écrit par outils/notes-audit.mjs des
// rapports de GW Audit), ce que js/apps/security-audit.js en montre, et les textes de chaque règle relevée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';
import { auditOf, isNotes, AUDIT_PARTS } from '../js/apps/security-audit.js';
import { noteOf } from '../outils/notes-audit.mjs';
import { AUDIT_STRINGS } from '../js/i18n/i18n-audit.js';

const read = path => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
const notes = read('bibliotheques/notes-audit.json');
const avis = read('bibliotheques/avis-audit.json');
const modules = installed => ({ items: ['publipostage', 'form', 'automation'].map(id => ({ kind: 'app', id, ok: true, installed: installed.includes(id),
  manifest: { nom: { fr: id.toUpperCase(), en: id } } })) });

test('le fichier commité : chaque app du catalogue et GFS ont une note, six parties et des constats rangés', () => {
  assert.ok(isNotes(notes));
  for (const id of ['gfs', 'publipostage', 'form', 'automation', 'bi', 'calendrier']) {
    const entry = notes.apps[id];
    assert.ok(entry && /^\d{4}-\d\d-\d\d$/.test(entry.mesure) && entry.ref, id);
    assert.ok(Number.isInteger(entry.note) && entry.note >= 0 && entry.note <= 100, id);
    assert.deepEqual(Object.keys(entry.parties), [...AUDIT_PARTS], id);
    for (const each of entry.constats) assert.ok(AUDIT_PARTS.includes(each.partie) && ['bloquant', 'critique', 'majeur', 'mineur'].includes(each.severite), `${id} ${each.regle}`);
  }
});

test('chaque règle relevée a son titre et sa phrase, en français et en anglais ; chaque avis son motif, et il porte sur un constat réel', () => {
  for (const [id, entry] of Object.entries(notes.apps)) {
    for (const each of entry.constats) {
      for (const lang of ['fr', 'en']) assert.ok(AUDIT_STRINGS[lang][`secw.aud.r.${each.regle}.t`] && AUDIT_STRINGS[lang][`secw.aud.r.${each.regle}.d`], `${lang} ${id} ${each.regle}`);
    }
    for (const [rule, opinion] of Object.entries(avis[id] || {})) {
      assert.ok(['voulu', 'faux'].includes(opinion.avis), `${id} ${rule}`);
      for (const lang of ['fr', 'en']) assert.ok(AUDIT_STRINGS[lang][`secw.aud.why.${opinion.motif}`], `${lang} ${opinion.motif}`);
      const found = entry.constats.find(each => each.regle === rule);
      assert.ok(found && found.avis === opinion.avis && found.motif === opinion.motif, `${id} ${rule} : l'avis doit porter sur un constat du fichier (relancer outils/notes-audit.mjs)`);
    }
  }
});

test('la liste : GFS, puis les apps installées, puis les autres ; une app sans mesure lisible n\'a pas de note', () => {
  const shown = auditOf({ notes, modules: modules(['automation']), lang: 'fr' });
  assert.equal(shown.read, true);
  assert.deepEqual(shown.apps.map(app => app.id), ['gfs', 'automation', 'publipostage', 'form']);
  assert.deepEqual(shown.apps.map(app => app.name), [null, 'AUTOMATION', 'PUBLIPOSTAGE', 'FORM']);
  assert.equal(shown.apps[0].entry.note, notes.apps.gfs.note);
  const none = auditOf({ notes: null, modules: modules(['form']), lang: 'en' });
  assert.equal(none.read, false);
  assert.deepEqual(none.apps.map(app => app.entry), [null, null, null, null]);
  const broken = auditOf({ notes: { apps: { gfs: { note: 'x' } } }, modules: modules([]), lang: 'fr' });
  assert.equal(broken.apps[0].entry, null);
});

test('l\'outil : une règle par constat, comptée ; les « info » sont laissés ; la plus grave d\'abord ; l\'avis se pose sur sa règle', () => {
  const report = { scoreGlobal: 61, verdict: 'CONFORME SOUS RÉSERVE', genereLe: '2026-12-23T10:00:00.000Z', axes: { A: { score: 70, constats: [
    { regle: 'A-X', severite: 'mineur', titre: 'x' }, { regle: 'A-Y', severite: 'majeur', titre: 'y' }, { regle: 'A-X', severite: 'mineur', titre: 'x2' },
    { regle: 'A-Z', severite: 'info', titre: 'z' }] }, G: { score: null, constats: [] } } };
  assert.deepEqual(noteOf(report, 'abc', { 'A-Y': { avis: 'voulu', motif: 'relais' } }), { mesure: '2026-12-23', ref: 'abc', note: 61, verdict: 'reserve',
    parties: { A: 70 }, constats: [{ partie: 'A', regle: 'A-Y', severite: 'majeur', n: 1, titre: 'y', avis: 'voulu', motif: 'relais' },
      { partie: 'A', regle: 'A-X', severite: 'mineur', n: 2, titre: 'x' }] });
  assert.throws(() => noteOf({ verdict: '?', axes: {} }, 'abc'), /verdict/);
});
