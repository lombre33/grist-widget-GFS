// Les choix d'une ligne de liste de diffusion (module Annuaire, demande du porteur du 08/12) : une structure, un tag (un champ puis une de ses valeurs), un
// poste, une personne ; et, pour une personne, la question « relier à son poste ou à elle ? ». Chaque choix est la liste avec recherche du widget
// (js/ui/pick-window.js : mots dans n'importe quel ordre, accents et casse ignorés) ; rien n'est écrit ici : la ligne choisie est rendue à la fenêtre de la
// liste (js/annuaire/annuaire-lists-edit.js). Toute question rend `null` quand la personne renonce.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/modal.js';
import { pickFrom } from '../ui/pick-window.js';
import { nodeId } from './annuaire-model.js';
import { listNodes, listPosts, nodePath } from './annuaire-lists-resolve.js';

// Les glyphes d'une ligne, par genre (une icône = une fonction : la même dans la fenêtre de la liste et dans celle du choix).
export const GLYPHS = Object.freeze({ node: 'org', tag: 'filter', post: 'briefcase', person: 'user' });

const ask = (o, opts) => pickFrom({ container: o.container, inertTargets: o.inertTargets, t: o.t, none: o.t('an.noneFound'), ...opts });

// Une structure : toutes celles de la hiérarchie, chacune avec le nombre de personnes dedans et dessous.
export async function pickNode(o) {
  const items = listNodes(o.ctx.tree).map(node => ({ value: node.id, label: node.label, glyph: GLYPHS.node, hint: o.t('an.count', { n: node.count }) }));
  const id = await ask(o, { title: o.t('an.ls.pickNode'), items });
  return id === null ? null : { kind: 'node', node: id, below: true };
}

// Un tag : le champ, puis une de ses valeurs (plusieurs valeurs du même champ se réunissent : on revient en ajouter une autre). `o.tags` : [{ key, label,
// genre, values: [{ value, count }] }] (les filtres de l'annuaire) ; `o.show(valeur, genre)` écrit une valeur.
export async function pickTag(o) {
  const keys = o.tags.map(tag => ({ value: tag.key, label: tag.label, glyph: GLYPHS.tag, hint: o.t('an.ls.nValues', { n: tag.values.length }) }));
  const key = await ask(o, { title: o.t('an.ls.pickTagField'), items: keys, none: o.t('an.ls.noTags') });
  const tag = key === null ? null : o.tags.find(each => each.key === key);
  if (!tag) return null;
  const items = tag.values.map(entry => ({ value: entry.value, label: o.show(entry.value, tag.genre) || entry.value, glyph: GLYPHS.tag,
    hint: o.t('an.count', { n: entry.count }) }));
  const value = await ask(o, { title: tag.label, text: o.t('an.ls.pickTagValue'), items });
  return value === null ? null : { kind: 'tag', key: tag.key, label: tag.label, values: [value] };
}

// Un poste : chaque intitulé avec la structure où il est (ou « partout » quand le même intitulé est dans plusieurs structures).
export async function pickPost(o) {
  const posts = listPosts(o.ctx.people, o.ctx.levels);
  const items = posts.map((post, at) => ({ value: at, label: post.title, glyph: GLYPHS.post,
    hint: [post.node ? nodePath(post.node) : o.t('an.ls.everywhere'), o.t('an.count', { n: post.count })].join(' · ') }));
  const at = await ask(o, { title: o.t('an.ls.pickPost'), items, none: o.t('an.ls.noPosts') });
  return at === null ? null : { kind: 'post', title: posts[at].title, node: posts[at].node };
}

// Une personne : quand elle a un poste, la question « relier à son poste ou à elle ? » suit (maquette, écran 6) ; sans poste, la ligne est la personne.
export async function pickPerson(o) {
  const items = o.ctx.people.map(person => ({ value: person.row, label: person.name, glyph: GLYPHS.person, hint: person.title || person.email || '' }));
  const row = await ask(o, { title: o.t('an.ls.pickPerson'), items });
  const person = row === null ? null : o.ctx.byRow.get(row);
  if (!person) return null;
  const link = person.title ? await askLink({ ...o, person }) : 'person';
  if (link === null) return null;
  if (link === 'person') return { kind: 'person', row: person.row, name: person.name };
  return { kind: 'post', title: person.title, node: nodeId(person, o.ctx.levels) };
}

// La question de l'écran 6 : relier la liste au poste (elle suit celui qui l'occupe) ou à la personne (elle reste, même si elle change de poste). Rend 'post',
// 'person' ou null.
export function askLink(o) {
  const { t, person } = o;
  const where = nodeId(person, o.ctx.levels);
  const radio = (value, title, text, checked) => h('label', { class: `an-ls-card${checked ? ' is-on' : ''}` },
    h('input', { type: 'radio', name: 'an-ls-link', value, checked: checked ? true : null, dataset: { fk: `ls-link:${value}` } }),
    h('span', null, h('b', null, title), h('small', null, text)));
  const body = h('div', { class: 'mod-body an-set-body an-ls-link' },
    h('div', { class: 'an-ls-who' }, h('span', { class: 'an-ls-av', 'aria-hidden': 'true' }, icon('user')),
      h('span', null, h('b', null, person.name), h('small', null, [person.title, where ? nodePath(where) : ''].filter(Boolean).join(' · ')))),
    h('p', { class: 'an-set-hint' }, t('an.ls.linkTo')),
    radio('post', t('an.ls.linkPost', { title: person.title }), t('an.ls.linkPostText', { name: person.name }), true),
    radio('person', t('an.ls.linkPerson', { name: person.name }), t('an.ls.linkPersonText'), false));
  const cancel = h('button', { type: 'button', class: 'btn', dataset: { fk: 'ls-link-cancel' } }, t('table.cancel'));
  const ok = h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'ls-link-ok' } }, t('an.ls.add'));
  const section = h('section', { class: 'mod an-set an-ls-linkwin', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'an-ls-link-title' },
    h('header', { class: 'mod-head an-ed-head' }, h('h2', { id: 'an-ls-link-title' },
      o.listName ? t('an.ls.linkTitle', { name: o.listName }) : t('an.ls.linkTitleBlank'))),
    body, h('footer', { class: 'mod-foot' }, h('span', { class: 'mod-note an-set-note' }, t('an.ls.linkFoot')), cancel, ok));
  const { done, result } = openModal({ container: o.container, section, inertTargets: o.inertTargets, first: body.querySelector('input:checked'),
    cancel: null });
  body.addEventListener('change', () => body.querySelectorAll('.an-ls-card').forEach(card =>
    card.classList.toggle('is-on', card.querySelector('input').checked)));
  cancel.addEventListener('click', () => done(null));
  ok.addEventListener('click', () => done(body.querySelector('input:checked').value));
  return result;
}
