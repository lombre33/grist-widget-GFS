// Les repères et informations de l'atelier PDF (js/atelier/atelier-marks.js ; lot 2, demande du porteur du 08/12) : ce qui s'écrit dans le PDF (numéros, en-tête, pied,
// filigrane, informations), ramené dans ses bornes, sans rien perdre de ce qui est éteint, et rangé dans le plan (une ligne, des points de retour, des versions).
// Du code sans écran : essayé tel quel. Le dessin lui-même (moteur, atelier/moteur.js) se mesure dans un vrai navigateur (labo/run-atelier.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as marks from '../js/atelier/atelier-marks.js';
import * as plan from '../js/atelier/atelier-plan.js';
import { jobsOf, KEEP } from '../js/atelier/atelier-save-jobs.js';
import { toRecord, revive } from '../js/atelier/atelier-draft.js';

const on = patch => marks.cleanDecor(patch);

test('un decor vide n\'écrit rien : pas de repères, pas de clé, pas d\'informations', () => {
  const none = marks.defaultDecor();
  assert.equal(marks.isEmpty(none), true);
  assert.equal(marks.keyOf(none), '');
  assert.equal(marks.marksOf(none), null);
  assert.equal(marks.keyOf(null), '');
  assert.deepEqual(marks.partsOf(none), []);
});

test('cleanDecor ramène tout dans ses bornes, quoi qu\'on lui donne', () => {
  const clean = marks.cleanDecor({ numbers: { on: 1, pos: 'zz', format: '   ', start: -4, skip: 'abc' }, watermark: { on: true, text: 'x'.repeat(500), opacity: 9, angle: 12 },
    header: { left: 'a\nb', on: true }, info: { title: 7 } });
  assert.equal(clean.numbers.on, false, 'seul `true` allume');
  assert.equal(clean.numbers.pos, 'bc');
  assert.equal(clean.numbers.format, '{n}');
  assert.equal(clean.numbers.start, 0);
  assert.equal(clean.numbers.skip, 0);
  assert.equal(clean.watermark.text.length, marks.MAX_FIELD);
  assert.equal(clean.watermark.opacity, 1);
  assert.equal(clean.watermark.angle, 45);
  assert.equal(clean.header.left, 'a b', 'un retour à la ligne devient une espace');
  assert.equal(clean.info.title, '');
  assert.deepEqual(marks.cleanDecor('n\'importe quoi'), marks.defaultDecor());
});

test('une section éteinte garde son texte mais n\'écrit rien ; allumée sans texte, elle n\'écrit rien non plus', () => {
  const off = on({ header: { on: false, left: 'Note interne' }, watermark: { on: false, text: 'BROUILLON' } });
  assert.equal(off.header.left, 'Note interne');
  assert.equal(marks.marksOf(off), null);
  assert.equal(marks.keyOf(off), '');
  const empty = on({ header: { on: true }, watermark: { on: true, text: '   ' } });
  assert.equal(marks.marksOf(empty), null);
});

test('les numéros : position, format, premier numéro et page de départ vont dans le message du moteur', () => {
  const decor = on({ numbers: { on: true, pos: 'br', format: 'Page {n} sur {total}', start: 5, skip: 2 } });
  const { items, watermark } = marks.marksOf(decor);
  assert.equal(watermark, null);
  assert.deepEqual(items, [{ text: 'Page {n} sur {total}', h: 'r', v: 'b', size: 10, gray: 0.1, from: 2, first: 5, row: 0 }]);
});

test('en-tête et pied : un repère par case remplie ; « pas sur la première page » commence à la 2e page, qui garde son vrai numéro', () => {
  const decor = on({ header: { on: true, center: 'Rapport {title}', skipFirst: true }, footer: { on: true, left: '{date}', right: '{n}/{total}' } });
  const { items } = marks.marksOf(decor);
  assert.deepEqual(items.map(item => [item.v, item.h, item.text, item.from, item.first]), [['t', 'c', 'Rapport {title}', 1, 2], ['b', 'l', '{date}', 0, 1], ['b', 'r', '{n}/{total}', 0, 1]]);
});

test('un numéro qui tombe sur le même coin que le pied passe une ligne plus loin du bord', () => {
  const decor = on({ numbers: { on: true, pos: 'bc' }, footer: { on: true, center: 'Confidentiel' } });
  const { items } = marks.marksOf(decor);
  assert.equal(items.find(item => item.text === '{n}').row, 1);
  assert.equal(items.find(item => item.text === 'Confidentiel').row, 0);
  const apart = marks.marksOf(on({ numbers: { on: true, pos: 'br' }, footer: { on: true, center: 'x' } }));
  assert.equal(apart.items.find(item => item.text === '{n}').row, 0);
});

test('le filigrane : texte rogné, intensité, sens ; la taille se règle sur le sens', () => {
  const diagonal = marks.marksOf(on({ watermark: { on: true, text: '  CONFIDENTIEL ', opacity: marks.OPACITIES.light, angle: 45 } })).watermark;
  assert.deepEqual(diagonal, { text: 'CONFIDENTIEL', size: 80, opacity: 0.15, angle: 45, gray: 0.5 });
  assert.equal(marks.marksOf(on({ watermark: { on: true, text: 'COPIE', angle: 0 } })).watermark.size, 64);
});

test('les informations : le titre vide prend le nom du fichier ; l\'auteur reste absent tant qu\'on ne l\'écrit pas', () => {
  assert.deepEqual(marks.metaOf(null, 'Rapport'), { title: 'Rapport' });
  assert.deepEqual(marks.metaOf(on({ info: { title: ' Bilan ', author: 'Équipe', keywords: 'a, b' } }), 'Rapport'), { title: 'Bilan', author: 'Équipe', keywords: 'a, b' });
  assert.equal(marks.hasInfo(on({ info: { subject: 'x' } })), true);
  assert.equal(marks.keyOf(on({ info: { subject: 'x' } })) !== '', true, 'les informations changent le PDF');
});

test('les mots entre accolades : la date dans la langue, le titre (ou le nom du fichier)', () => {
  const now = new Date(Date.UTC(2026, 11, 8, 12));
  assert.deepEqual(marks.tokensOf(null, { title: 'Rapport', locale: 'fr', now }), { date: '8 décembre 2026', title: 'Rapport' });
  assert.equal(marks.tokensOf(on({ info: { title: 'Bilan' } }), { title: 'Rapport', locale: 'en', now }).date, 'December 8, 2026');
  assert.equal(marks.tokensOf(on({ info: { title: 'Bilan' } }), { title: 'Rapport', locale: 'en', now }).title, 'Bilan');
});

test('les caractères que la police du PDF ne sait pas écrire sont dits avant (jamais une surprise)', () => {
  assert.deepEqual(marks.unsupported('Été – œuvre « ok » € {n}'), []);
  assert.deepEqual(marks.unsupported('Ça ≈ 5 → 日本'), ['≈', '→', '日', '本']);
  const decor = on({ footer: { on: true, left: 'Σ total' }, header: { on: false, left: '日本' } });
  assert.deepEqual(marks.unsupportedIn(decor), ['Σ'], 'un texte éteint ne s\'écrit pas : il ne prévient pas');
});

// ---------- dans le plan ----------

function oneFile() {
  const work = plan.newWork();
  const src = plan.addSource(work, { name: 'A.pdf', pages: 3, size: 3000, w: 300, h: 400, origin: { kind: 'computer' } });
  const line = plan.addFileLine(work, src);
  plan.commit(work, { key: 'at.step.open', vars: {} });
  return { work, src, line };
}

test('des repères sur le PDF d\'origine en font un travail à enregistrer ; les éteindre le rend tel quel', () => {
  const { work, line } = oneFile();
  assert.equal(plan.isUnchanged(work), true);
  assert.equal(plan.setDecor(work, line.id, on({ numbers: { on: true } })), true);
  assert.equal(plan.isUnchanged(work), false);
  assert.equal(plan.setDecor(work, line.id, on({ numbers: { on: false } })), true, 'le réglage éteint reste gardé');
  assert.equal(plan.isUnchanged(work), true);
  assert.equal(plan.setDecor(work, line.id, on({ numbers: { on: false } })), false, 'rien ne change : rien n\'est refait');
  assert.equal(plan.setDecor(work, 'inconnue', marks.defaultDecor()), false);
});

test('les repères se défont d\'un seul geste, même après plusieurs réglages (amend)', () => {
  const { work, line } = oneFile();
  plan.setDecor(work, line.id, on({ numbers: { on: true } }));
  plan.commit(work, { key: 'at.step.decor', vars: {} });
  plan.setDecor(work, line.id, on({ numbers: { on: true, pos: 'tr' }, watermark: { on: true, text: 'COPIE' } }));
  plan.amend(work);
  assert.equal(work.history.length, 3, 'départ, ouverture, et un seul point pour toute la séance de réglages');
  assert.equal(plan.lineOf(work, line.id).decor.numbers.pos, 'tr');
  assert.deepEqual(plan.undo(work), { key: 'at.step.decor', vars: {} });
  assert.equal(plan.lineOf(work, line.id).decor, undefined, 'tout ce qui s\'est fait dans la fenêtre part ensemble');
  plan.redo(work);
  assert.equal(plan.lineOf(work, line.id).decor.watermark.text, 'COPIE');
});

test('« Tout conserver » garde une version par geste de repères, avec les repères de ce moment', () => {
  const { work, line } = oneFile();
  plan.rotatePages(work, line.id, [line.pages[0].uid], 90);
  plan.commit(work, { key: 'at.step.rotate', vars: { n: 1 } });
  const numbers = on({ numbers: { on: true } });
  plan.setDecor(work, line.id, numbers);
  plan.commit(work, { key: 'at.step.decor', vars: {} });
  plan.setDecor(work, line.id, on({ numbers: { on: true }, watermark: { on: true, text: 'COPIE' } }));
  plan.commit(work, { key: 'at.step.decor', vars: {} });
  const versions = plan.versionsOf(work);
  assert.equal(versions.length, 2, 'la rotation, puis les numéros ; le dernier état est le document final');
  assert.equal(versions[0].decor, null);
  assert.deepEqual(versions[1].decor, numbers);
  const jobs = jobsOf(work, { name: 'Final.pdf', keep: KEEP.all, t: key => key });
  assert.equal(jobs.steps[1].decor, numbers);
  assert.equal(jobs.final.decor.watermark.text, 'COPIE');
});

test('un réglage qui ne change que du texte éteint ne fait pas de version', () => {
  const { work, line } = oneFile();
  plan.rotatePages(work, line.id, [line.pages[0].uid], 90);
  plan.commit(work, { key: 'at.step.rotate', vars: { n: 1 } });
  plan.setDecor(work, line.id, on({ header: { on: false, left: 'à garder' } }));
  plan.commit(work, { key: 'at.step.decor', vars: {} });
  assert.equal(plan.versionsOf(work).length, 0);
  assert.equal(plan.lineOf(work, line.id).decor.header.left, 'à garder');
});

test('le brouillon garde les repères et les ramène dans leurs bornes à la reprise', () => {
  const { work, line } = oneFile();
  plan.setDecor(work, line.id, on({ footer: { on: true, center: 'Page {n}' } }));
  plan.commit(work, { key: 'at.step.decor', vars: {} });
  const record = JSON.parse(JSON.stringify(toRecord(work, 1)));
  record.work.lines[0].decor.numbers.pos = 'ailleurs';
  record.work.history[1].lines[0].decor = 'abîmé';
  const { work: back } = revive(record, { 1: new Blob(['x']) }, []);
  assert.equal(back.lines[0].decor.footer.center, 'Page {n}');
  assert.equal(back.lines[0].decor.numbers.pos, 'bc', 'une valeur hors bornes est ramenée');
  assert.deepEqual(back.history[1].lines[0].decor, marks.defaultDecor(), 'un repère abîmé ne casse pas la reprise');
});
