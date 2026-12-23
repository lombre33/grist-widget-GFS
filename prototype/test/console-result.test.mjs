// Ce que la console SQL montre sous la requête (js/console/console-result.js) : l'invitation du départ, l'exécution en cours, le tableau, « aucune ligne » et le refus. Un résultat réussi n'a pas
// de `state` (il porte `ok: true`) : il ne doit jamais se lire comme l'invitation du départ (défaut trouvé dans un vrai Grist le 23/12 : la requête partait, rien ne se montrait). Un DOM de
// doublure (le texte et les classes seulement) ; l'aspect à l'écran se mesure dans le labo (labo/run-console-sql.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';

installFakeDocument();

const { resultView, SHOWN_ROWS } = await import('../js/console/console-result.js');
const { createI18n } = await import('../js/i18n/i18n.js');

const { t } = createI18n('fr');
const ok = (rows, extra = {}) => ({ ok: true, columns: ['Nom', 'Age'], rows, total: rows.length, truncated: false, ms: 12, ...extra });

test('le départ invite à taper une requête, l\'exécution en cours le dit', () => {
  assert.match(resultView({ state: 'idle' }, t).node.textContent, /Ctrl\+Entrée/);
  assert.match(resultView({ state: 'running' }, t).node.textContent, /Exécution/);
  assert.equal(resultView({ state: 'running' }, t).note, '');
});

test('un résultat réussi montre son tableau et son compte, jamais l\'invitation du départ', () => {
  const view = resultView(ok([['Ann', 30], ['Bob', 41]]), t);
  assert.ok(!/Ctrl\+Entrée/.test(view.node.textContent), 'ce n\'est pas l\'invitation du départ');
  assert.match(view.note, /2 lignes en 12 ms/);
  const table = view.node.elements[0];
  assert.equal(table.tag, 'table');
});

test('une ligne se dit au singulier, un résultat sans colonne dit « aucune ligne »', () => {
  assert.match(resultView(ok([['Ann', 30]]), t).note, /1 ligne en/);
  const none = resultView(ok([], { columns: [] }), t);
  assert.match(none.node.textContent, /Aucune ligne/);
});

test('seules les premières lignes se dessinent ; la phrase dit que « Copier » et « CSV » prennent tout', () => {
  const rows = Array.from({ length: SHOWN_ROWS + 20 }, (_, at) => [`P${at}`, at]);
  const view = resultView(ok(rows), t);
  assert.match(view.note, new RegExp(`${SHOWN_ROWS} lignes affichées`));
  const body = view.node.elements[0].elements[1];
  assert.equal(body.elements.length, SHOWN_ROWS);
});

test('un refus se dit en toutes lettres, avec le nom de la table quand c\'est elle', () => {
  const kind = resultView({ ok: false, problem: 'kind', detail: '' }, t);
  assert.match(kind.node.textContent, /INSERT, UPDATE et DELETE pour modifier/);
  const table = resultView({ ok: false, problem: 'table', detail: '_grist_Tables' }, t);
  assert.match(table.node.textContent, /_grist_Tables/);
  assert.equal(table.node.attrs.role, 'alert');
});
