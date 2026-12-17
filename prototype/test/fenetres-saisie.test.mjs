// Une fenêtre avec un champ de saisie sans garde (règle absolue du porteur, 03/12 : « aucun texte tapé ne doit JAMAIS être perdu » ; audit du 15/12, défaut n° 1 : Échap fermait « Nouvel
// annuaire », « Modifier » une fiche et « Nouveau groupe » sans rien demander, et le texte tapé partait avec). Cet essai lit le code publié (`js/`, hors Atelier PDF, qui garde son brouillon
// dès le premier caractère) et refuse toute fenêtre (un module qui appelle `openModal`) qui porte un champ où l'on tape (`h('input')` d'un autre type que recherche, case, bouton radio, fichier ;
// `h('textarea')`), soit dans son propre fichier, soit dans un module de volet qu'elle importe, et dont l'appel à `openModal` n'a pas de `keepOpen` : c'est par lui que Échap peut être retenu
// (`js/ui/leave-guard.js`). Un module qui ouvre deux fenêtres est jugé gardé dès que l'une l'est (la limite de cette lecture : l'autre peut avoir un champ). Il tourne sans navigateur ; que chaque SORTIE (Échap, « Annuler », « Terminé », changement d'onglet) pose la question se mesure sous Firefox
// (test/saisie-echap-firefox.test.mjs) et dans un vrai Grist (labo/run-saisie-echap*.mjs).
// Une fenêtre qui n'est pas gardée va dans `EXEMPT` (avec sa raison : une recherche, une saisie appliquée à chaque frappe…) ou dans `A_BRANCHER` (le travail du 17/12, qui se vide lot après lot : une
// entrée qui est gardée depuis, ou qui n'a plus de champ, fait échouer l'essai jusqu'à ce qu'on la retire).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import * as acorn from 'acorn';
import { ROOT } from './helpers.mjs';

// `fichier` (depuis js/) -> pourquoi sa fenêtre n'a pas besoin de garde.
const EXEMPT = {
  'annuaire/annuaire-lists-window.js': 'le seul champ est le séparateur « autre » des listes de diffusion : il s\'écrit dans les préférences à chaque frappe (`#set` -> `prefs.write`), rien à perdre ; '
    + 'la fenêtre d\'une liste, elle, est gardée (annuaire-lists-edit.js)',
};

// `fichier` (depuis js/) -> ce qu'on y tape ; à brancher sur `leaveGuard` (une ligne par lot poussé : la retirer d'ici).
const A_BRANCHER = {
  'annuaire/annuaire-groups-window.js': 'le nom d\'un nouveau groupe de l\'organigramme',
  'annuaire/annuaire-slot-window.js': 'le jour et les deux heures d\'un créneau précis',
  'annuaire/annuaire-trace-new.js': 'le nom et la capacité d\'un nouveau local du plan',
  'annuaire/annuaire-value-groups-window.js': 'les noms des groupes de valeurs d\'un champ (« Groupes des valeurs »)',
  'annuaire/repertoire-window.js': 'le nom et les champs d\'un nouveau répertoire (« Nouveau > Répertoire… »)',
  'explorer/look-window.js': 'le symbole (l\'émoji) d\'un dossier',
  'guide/guide-setup.js': 'le nom, les rôles et le délai de relecture d\'un guide',
  'guide/guide-types-window.js': 'les noms des types et des champs d\'un guide',
  'guide/guide-wizard.js': 'le nom d\'un nouveau guide',
  'sharing/steps-window.js': 'le texte collé dans les fenêtres à étapes « Envoyer à un autre document » et « Recevoir d\'un autre document »',
};

const TYPED_OFF = new Set(['radio', 'checkbox', 'search', 'file', 'hidden', 'button', 'color', 'range', 'submit', 'reset']);

function scripts(dir) {
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...scripts(path));
    else if (entry.name.endsWith('.js')) found.push(path);
  }
  return found;
}

function walk(node, visit) {
  if (!node || typeof node.type !== 'string') return;
  visit(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) for (const child of value) walk(child, visit);
    else if (value && typeof value === 'object') walk(value, visit);
  }
}

const text = node => (node && node.type === 'Literal' && typeof node.value === 'string' ? node.value : node && node.type === 'TemplateLiteral' && node.quasis.length === 1 ? node.quasis[0].value.cooked : null);
const keyName = property => (property.key.type === 'Identifier' ? property.key.name : property.key.value);
const propertyOf = (object, key) => object && object.type === 'ObjectExpression' ? object.properties.find(property => property.type === 'Property' && keyName(property) === key) : null;

// Ce que dit un module : ses imports locaux, ses appels à `openModal` (avec ou sans `keepOpen`), ses champs de saisie.
export function describe(source) {
  const ast = acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true });
  const found = { imports: [], opens: [], fields: [] };
  walk(ast, node => {
    if (node.type === 'ImportDeclaration' && node.source.value.startsWith('.')) found.imports.push(node.source.value);
    if (node.type !== 'CallExpression' || node.callee.type !== 'Identifier') return;
    if (node.callee.name === 'openModal') found.opens.push({ guarded: node.arguments.some(argument => Boolean(propertyOf(argument, 'keepOpen'))) });
    if (node.callee.name !== 'h') return;
    const [tag, props] = node.arguments;
    const tags = tag && tag.type === 'ConditionalExpression' ? [text(tag.consequent), text(tag.alternate)] : [text(tag)];
    if (tags.includes('textarea')) found.fields.push('textarea');
    if (!tags.includes('input')) return;
    const type = propertyOf(props, 'type');
    const kind = type ? text(type.value) : 'text';
    if (kind === null || !TYPED_OFF.has(kind)) found.fields.push(`input:${kind === null ? '?' : kind}`);
  });
  return found;
}

// Les fenêtres à champ de saisie sans `keepOpen` : [{ file, fields }], `files` : { chemin depuis js/ -> source }.
export function unguarded(files) {
  const info = new Map(Object.entries(files).map(([file, source]) => [file, describe(source)]));
  const resolved = (from, spec) => { const target = join(dirname(from), spec); return info.has(target) ? target : null; };
  const out = [];
  for (const [file, data] of info) {
    if (!data.opens.length) continue;
    const fields = [...data.fields];
    for (const spec of data.imports) { const other = resolved(file, spec); const pane = other && info.get(other); if (pane && !pane.opens.length) fields.push(...pane.fields); }
    if (fields.length && data.opens.every(open => !open.guarded)) out.push({ file, fields });
  }
  return out;
}

const JS = join(ROOT, 'js');
const published = () => Object.fromEntries(scripts(JS).map(path => [relative(JS, path).split('\\').join('/'), readFileSync(path, 'utf8')]).filter(([file]) => !file.startsWith('atelier/')));

test('chaque fenêtre qui a un champ de saisie retient Échap (keepOpen), ou dit pourquoi non', () => {
  const missing = unguarded(published()).filter(({ file }) => !(file in EXEMPT) && !(file in A_BRANCHER));
  assert.deepEqual(missing.map(({ file, fields }) => `${file} : ${[...new Set(fields)].join(', ')}`), [],
    'ces fenêtres perdent le texte tapé à Échap : brancher `leaveGuard` (js/ui/leave-guard.js) ou les mettre dans EXEMPT, avec la raison');
});

test('une entrée de EXEMPT ou de A_BRANCHER qui n\'a plus lieu d\'être est retirée', () => {
  const open = new Set(unguarded(published()).map(({ file }) => file));
  const stale = [...Object.keys(EXEMPT), ...Object.keys(A_BRANCHER)].filter(file => !open.has(file));
  assert.deepEqual(stale, [], 'ces fenêtres sont gardées (ou n\'ont plus de champ) : les retirer de la liste');
  for (const [file, reason] of [...Object.entries(EXEMPT), ...Object.entries(A_BRANCHER)]) assert.ok(String(reason).length > 10, `${file} : dire pourquoi`);
});

test('l\'essai voit une fenêtre sans garde, et un champ dans un volet importé', () => {
  const window = 'import { h } from "./dom.js"; import { openModal } from "./modal.js"; const i = h("input", { type: "text" }); openModal({ section: i, cancel: null });';
  assert.deepEqual(unguarded({ 'x/win.js': window }).map(found => found.file), ['x/win.js']);
  const guarded = window.replace('cancel: null', 'cancel: null, keepOpen: () => true');
  assert.deepEqual(unguarded({ 'x/win.js': guarded }), []);
  const search = window.replace('type: "text"', 'type: "search"');
  assert.deepEqual(unguarded({ 'x/win.js': search }), [], 'une recherche n\'est pas une saisie');
  const area = window.replace('h("input", { type: "text" })', 'h("textarea", {})');
  assert.equal(unguarded({ 'x/win.js': area }).length, 1);
  const pane = 'import { h } from "./dom.js"; export const field = () => h(cond ? "textarea" : "input", {});';
  const host = 'import { field } from "./pane.js"; import { openModal } from "./modal.js"; openModal({ section: field() });';
  assert.deepEqual(unguarded({ 'x/pane.js': pane, 'x/host.js': host }).map(found => found.file), ['x/host.js']);
  assert.deepEqual(unguarded({ 'x/pane.js': pane }), [], 'un volet seul n\'ouvre pas de fenêtre');
  const checkbox = window.replace('type: "text"', 'type: "checkbox"');
  assert.deepEqual(unguarded({ 'x/win.js': checkbox }), []);
});
