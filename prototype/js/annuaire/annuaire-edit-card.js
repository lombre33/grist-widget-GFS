// La fiche de la fenêtre « Modifier » (module Annuaire ; demande du porteur, 14/12 : « une fois les modifications faites, on valide une première fois : la
// carte s'affiche avec ce qui a changé, avant et après, et on peut valider ou revenir en arrière ») : le haut du formulaire (la photo, le nom et le poste qui
// suivent la frappe), la marque « Modifié » d'une ligne, et la relecture EN FICHE : la fiche telle qu'elle sera, chaque valeur changée marquée (l'ancienne
// barrée, la nouvelle en gras). Le modèle de la fiche (`cardModel`) est pur : on l'essaie sous Node (test/annuaire-edit-card.test.mjs) ; le reste construit des
// nœuds, la fenêtre (js/annuaire/annuaire-edit-window.js) tient l'état et les gestes. Rien ici ne parle à Grist.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { GROUPS, PHOTO } from './annuaire-edit.js';
import { photoPreview } from './annuaire-edit-controls.js';
import { draftName } from './annuaire-add.js';

export const GROUP_TITLES = Object.freeze({ identity: 'an.edit.identity', contact: 'an.fiche.contact', relations: 'an.tab.relations',
  info: 'an.fiche.fields' });

// Les champs que l'en-tête de la fiche dit déjà (le nom, le poste, la photo) : sans changement, la liste ne les répète pas.
const HEAD_KEYS = Object.freeze(['first', 'name', 'title', PHOTO]);

// Le modèle de la fiche relue : [{ group, rows: [{ key, label, was, now, changed }] }], les groupes dans l'ordre de la fenêtre, sans les groupes vides.
// `speak(field, valeur)` dit une valeur en mots. Une ligne sans valeur et sans changement n'y est pas ; une ligne changée y est toujours (`was` ou `now` peut
// être vide). Les valeurs qu'une autre table porte (`locked`) se lisent, jamais ne changent.
export function cardModel({ fields, locked, lockedText, before, after, changes, speak }) {
  const changed = new Set(changes.map(each => each.field.key));
  const rowsOf = group => [
    ...fields.filter(field => field.group === group).map(field => {
      const now = speak(field, after[field.key]);
      const on = changed.has(field.key);
      return { key: field.key, label: field.label, was: on ? speak(field, before[field.key]) : now, now, changed: on };
    }).filter(row => row.changed || (row.now && !HEAD_KEYS.includes(row.key))),
    ...locked.filter(entry => entry.group === group).map(entry => ({ key: entry.key, label: entry.label, was: '', now: lockedText(entry), changed: false }))
      .filter(row => row.now),
  ];
  return GROUPS.map(group => ({ group, rows: rowsOf(group) })).filter(section => section.rows.length);
}

// Le nom d'une fiche pour des valeurs de la fenêtre, composé comme l'annuaire le fait (prénom, ordre, majuscules) quand le formulaire porte le nom (et le
// prénom, s'il y en a un) ; sinon le nom que la fiche avait : il vient d'une autre table, la fenêtre ne le change pas.
export function liveNameOf({ fields, config, person }) {
  const has = key => fields.some(field => field.key === key);
  const editable = has('name') && (!config.first || has('first'));
  return values => (editable ? draftName(values, config) : person.name);
}

// Le nom et le poste de l'en-tête, pour des valeurs de la fenêtre : { name, title }. `nameOf(valeurs)` compose le nom comme l'annuaire (prénom, ordre,
// majuscules) ; le poste vient du formulaire, ou de ce que la fiche porte quand il n'est pas modifiable ici.
export function headOf({ fields, locked, lockedText, values, nameOf }) {
  const field = fields.find(each => each.key === 'title');
  const entry = locked.find(each => each.key === 'title');
  return { name: nameOf(values), title: field ? String(values.title || '').trim() : (entry ? lockedText(entry) : '') };
}

// Le haut du formulaire : la photo (son aperçu et ses gestes, quand l'annuaire en a une) à gauche, le nom et le poste à droite, qui suivent la frappe
// (`data-live` : `paintLive` les met à jour sans redessiner le formulaire, le clavier reste où il est).
export function topBlock({ photo, name, title, empty, host }) {
  return h('div', { class: 'an-ed-top' }, photo || photoPreview({ id: 0, pick: 0, name: '' }, host),
    h('div', { class: 'an-ed-top-id' }, h('strong', { class: 'an-ed-top-name', dataset: { live: 'name' } }, name || empty),
      h('span', { class: 'an-ed-top-title', dataset: { live: 'title' } }, title)));
}

export function paintLive(body, head, empty) {
  const set = (key, text) => { const node = body.querySelector(`[data-live="${key}"]`); if (node && node.textContent !== text) node.textContent = text; };
  set('name', head.name || empty);
  set('title', head.title);
}

// La marque d'une ligne du formulaire dont la valeur n'est plus celle de la fiche : un filet à gauche, et le mot « Modifié » (la couleur seule ne dit rien aux
// yeux qui ne la voient pas).
export function markChanged(row, on, t, { label: where = '.an-set-label', text = 'an.edit.changed' } = {}) {
  if (!row) return;
  row.classList.toggle('is-changed', on);
  const label = row.querySelector(where);
  const tag = label && label.querySelector('.an-ed-tag');
  if (on && label && !tag) label.append(h('span', { class: 'an-ed-tag' }, t(text)));
  if (!on && tag) tag.remove();
}

function rowNode(row, nothing) {
  if (!row.changed) return h('div', { class: 'an-ed-same' }, h('dt', null, row.label), h('dd', null, row.now));
  return h('div', { class: 'an-ed-change is-changed' }, h('dt', null, row.label),
    h('dd', null, h('s', { class: 'an-ed-was' }, row.was || nothing), icon('chev-right'), h('b', { class: 'an-ed-now' }, row.now || nothing)));
}

// La fiche relue : l'en-tête (la photo, le nom, le poste tels qu'ils seront), puis chaque groupe de champs ; les lignes changées montrent l'avant et l'après.
export function reviewCard({ model, head, photo, host, t }) {
  const nothing = t('an.fiche.empty');
  return h('article', { class: 'an-ed-card', 'aria-label': head.name },
    h('header', { class: 'an-ed-card-head' }, photoPreview(photo, host), h('div', { class: 'an-ed-top-id' },
      h('h3', { class: 'an-ed-card-name' }, head.name || nothing),
      head.title ? h('p', { class: 'an-ed-top-title' }, head.title) : null)),
    ...model.map(section => h('section', { class: 'an-ed-card-sec' }, h('h4', null, t(GROUP_TITLES[section.group])),
      h('dl', { class: 'an-ed-review' }, ...section.rows.map(row => rowNode(row, nothing))))));
}
