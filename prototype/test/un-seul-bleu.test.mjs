// Le bleu va à l'action (23/12, changement 4 de l'audit de l'interface du 22/12, contrats 6.4 point 46) : un seul bouton bleu plein par écran, « Fermer » et « Annuler » toujours neutres, les boutons d'une
// fenêtre à droite, pas de coche devant un bouton qui valide. Ici, ce que le code dit sans écran ; le compte des boutons bleus, écran par écran, se mesure dans le vrai Grist
// (labo/run-un-seul-bleu.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { installFakeDocument } from './fake-dom.mjs';
import { ROOT, bi } from './helpers.mjs';

installFakeDocument();
const { createI18n } = await import('../js/i18n/i18n.js');
const { mainButton } = await import('../js/apps/vitrine.js');

const fr = createI18n('fr');
const CLOSERS = ['Fermer', 'Annuler'];
const sources = dir => readdirSync(dir, { withFileTypes: true }).flatMap(entry => (entry.isDirectory() ? sources(join(dir, entry.name))
  : (entry.name.endsWith('.js') && !/^i18n/.test(entry.name) ? [join(dir, entry.name)] : [])));

// Chaque `h('button', …)` d'un fichier, de sa parenthèse ouvrante à celle qui la ferme (les guillemets sautés).
function buttonsOf(text) {
  const found = [];
  for (let from = text.indexOf("h('button'"); from >= 0; from = text.indexOf("h('button'", from + 1)) {
    let depth = 0;
    let quote = '';
    let at = from + 1;
    for (; at < text.length; at += 1) {
      const char = text[at];
      if (quote) { if (char === '\\') at += 1; else if (char === quote) quote = ''; continue; }
      if (char === '\'' || char === '"' || char === '`') quote = char;
      else if (char === '(') depth += 1;
      else if (char === ')' && (depth -= 1) === 0) break;
    }
    found.push(text.slice(from, at + 1));
  }
  return found;
}
// Un bouton qui est, ou peut devenir, le bouton bleu : sa classe écrit `primary` (en dur ou dans un gabarit).
const mayBeBlue = call => /class: (['`])[^'`]*primary[^'`]*\1/.test(call) || /class: [^,}]*\? 'btn primary'/.test(call);
const all = sources(join(ROOT, 'js')).map(path => ({ file: relative(ROOT, path), calls: buttonsOf(readFileSync(path, 'utf8')) }));

test('« Fermer » et « Annuler » ne sont jamais le bouton bleu : ni par leur repère, ni par leur mot', () => {
  const faults = [];
  let blue = 0;
  for (const { file, calls } of all) {
    for (const call of calls.filter(mayBeBlue)) {
      blue += 1;
      const key = (call.match(/fk: '([^']*)'/) || [])[1] || '';
      const words = [...call.matchAll(/\bt\('([^']+)'\)/g)].map(found => fr.t(found[1]));
      if (/(^|[-:])(close|cancel)$/.test(key)) faults.push(`${file} : le bouton « ${key} » est bleu`);
      for (const word of words) if (CLOSERS.includes(word)) faults.push(`${file} : un bouton bleu dit « ${word} »`);
    }
  }
  assert.ok(blue > 40, `l'essai lit bien les boutons du code (${blue} boutons bleus trouvés)`);
  assert.deepEqual(faults, []);
});

test('un bouton qui valide n\'a pas de coche devant son mot : le bleu suffit à le dire', () => {
  const faults = all.flatMap(({ file, calls }) => calls.filter(mayBeBlue).filter(call => /icon\('check'\)/.test(call)).map(call => `${file} : ${(call.match(/fk: '([^']*)'/) || [])[1]}`));
  assert.deepEqual(faults, []);
  assert.doesNotMatch(readFileSync(join(ROOT, 'js/atelier/atelier-save-window.js'), 'utf8'), /confirm\.replaceChildren\(icon\(/, '« Enregistrer » de la fenêtre d\'enregistrement non plus');
});

test('une question sans « Annuler » est un compte rendu : son seul bouton ferme, il n\'est pas bleu ; avec « Annuler », le bouton qui confirme l\'est', () => {
  const source = readFileSync(join(ROOT, 'js/ui/ask-window.js'), 'utf8');
  assert.match(source, /class: no \? 'btn primary' : 'btn', dataset: \{ fk: 'ask-yes' \}/);
  assert.match(source, /class: 'btn', dataset: \{ fk: 'ask-no' \}/);
});

test('la mosaïque des apps n\'a pas un bouton bleu par carte : « Installer » et « Ouvrir » y sont au trait, pleins seulement sur la fiche', () => {
  const ctx = { t: fr.t, lang: 'fr', key: id => `app:${id}` };
  const classes = button => button.className.split(/\s+/);
  const free = { id: 'bi', ok: true, installed: false, manifest: bi() };
  const there = { ...free, installed: true };
  assert.ok(!classes(mainButton(ctx, free, null)).includes('primary'), '« Installer » sur une carte');
  assert.ok(!classes(mainButton(ctx, there, null)).includes('primary'), '« Ouvrir » sur une carte');
  assert.ok(classes(mainButton(ctx, free, null, { size: 'lg', solid: true })).includes('primary'), '« Installer » sur la fiche : l\'action de l\'écran');
  assert.ok(classes(mainButton(ctx, there, null, { size: 'lg', solid: true })).includes('primary'), '« Ouvrir » sur la fiche');
  assert.equal(mainButton(ctx, free, 'Lecture seule').getAttribute('aria-disabled'), 'true', 'grisé avec sa raison, jamais masqué');
});

test('l\'Atelier PDF : le bleu va à « Enregistrer… », « Ajouter un PDF » de la barre garde son nom sans être bleu', () => {
  const calls = buttonsOf(readFileSync(join(ROOT, 'js/atelier/atelier-window.js'), 'utf8'));
  const byKey = key => calls.find(call => call.includes(`fk: '${key}'`));
  assert.ok(mayBeBlue(byKey('at-save')) && !mayBeBlue(byKey('at-add')));
  assert.match(byKey('at-add'), /class: 'btn sm at-tool at-add'/);
  const css = readFileSync(join(ROOT, 'css/atelier.css'), 'utf8');
  assert.match(css, /\.at-tool:not\(\.at-add\) \.at-tool-t \{ display: none; \}/, 'sous 900 px, seul « Ajouter un PDF » garde son mot : la règle ne tient plus à sa couleur');
});

test('les boutons d\'une fenêtre sont à droite de son pied, qu\'il y ait une phrase devant eux ou non', () => {
  const base = readFileSync(join(ROOT, 'css/modules.css'), 'utf8').match(/^\.mod-foot \{[^}]*\}/m)[0];
  assert.match(base, /justify-content: flex-end;/);
  for (const name of readdirSync(join(ROOT, 'css')).filter(file => file.endsWith('.css'))) {
    const left = [...readFileSync(join(ROOT, 'css', name), 'utf8').matchAll(/[^{}]*\.mod-foot[^{}]*\{[^}]*justify-content: (flex-start|start|left|center)[^}]*\}/g)];
    assert.equal(left.length, 0, `${name} : ${left.map(found => found[0].slice(0, 80)).join(' | ')}`);
  }
});

test('« Gérer les partages » : le bleu va au geste de l\'onglet (« Nouveau groupe », « Nouvel espace »), plus à « Fermer »', () => {
  const calls = ['manage-window.js', 'manage-inactive.js'].flatMap(name => buttonsOf(readFileSync(join(ROOT, 'js/sharing', name), 'utf8')));
  const byKey = key => calls.find(call => call.includes(`fk: '${key}'`));
  for (const key of ['manage-group-new', 'manage-space-new', 'manage-group-save', 'manage-activate']) assert.ok(mayBeBlue(byKey(key)), key);
  assert.ok(!mayBeBlue(byKey('manage-close')));
});
