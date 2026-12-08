// Les liens fonctionnels de l'organigramme dans le réglage de l'annuaire (module Annuaire, demande du porteur du 08/12, d'après l'organigramme DIESE : « lien
// fonctionnel » en pointillés, appui en trait plein ; choix du porteur : le lien relie une personne à une STRUCTURE et à une autre PERSONNE), dans l'onglet
// « Relations » :
//  - chaque relation a un trait entre les cartes (aucun, pointillés, trait plein) : `rel.link` ;
//  - un bloc « Liens à une structure » : une colonne dont les valeurs sont des noms de structures, un nom (la légende), un trait : `config.structLinks`
//    (js/annuaire/annuaire-links-config.js). Une carte posée à côté de sa structure : js/annuaire/annuaire-org-links.js.
// Une colonne ne sert qu'une fois : celle d'un lien à une structure n'est ni le responsable, ni une relation, ni un champ. Grisé, jamais masqué : « Ajouter »
// sans table ou sans hiérarchie reste là, grisé, avec sa raison. Le choix se garde dans le brouillon et ne s'écrit qu'au clic sur « Enregistrer ». `host` :
// voir js/annuaire/annuaire-setup.js.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { LINES } from './annuaire-links-config.js';
import { columnOf } from './annuaire-schema.js';
import { iconButton, typeLabel, takenColumns } from './annuaire-setup-shared.js';
import { pickColumn } from './annuaire-setup-path.js';

const KINDS = Object.freeze(['text', 'choice', 'choicelist', 'ref', 'reflist']);

// Les trois boutons d'un trait : un seul à la fois ; `lines` : les traits proposés ('' : « Aucun »).
function segment(t, lines, { current, label, act, index, fk }) {
  return h('span', { class: 'an-seg', role: 'group', 'aria-label': label },
    ...lines.map(line => h('button', { type: 'button', class: 'an-seg-b', 'aria-pressed': String(current === line),
      dataset: { act, index: String(index), line, fk: `${fk}:${index}:${line || 'none'}` } }, t(`an.rel.link.${line || 'none'}`))));
}

// Dans la carte d'une relation : le trait entre les cartes.
export const relationLink = (host, rel, at) => h('span', { class: 'an-rel-link', title: host.t('an.rel.link.hint') },
  h('span', { class: 'an-set-hint' }, host.t('an.rel.link')),
  segment(host.t, ['', ...LINES], { current: rel.link || '', label: host.t('an.rel.link'), act: 'rel-link', index: at, fk: 'rk' }));

// La colonne d'un lien : « Personnes › Rattachement » et son type, ou « Choisir la colonne » (orange) tant qu'elle manque.
function source(host, link, at) {
  const { t, draft } = host;
  const data = { act: 'sl-pick', index: String(at), fk: `sp:${at}` };
  if (!link.col) return h('button', { type: 'button', class: 'an-lv-todo', dataset: data }, icon('warning'), t('an.lv.todo'));
  return h('button', { type: 'button', class: 'an-lv-path', title: t('an.lv.change'), dataset: data }, h('span', null, draft.table), icon('chev-right'),
    h('b', null, link.col),
    h('span', { class: 'an-rel-kind' }, typeLabel(columnOf(host.schema, draft.table, link.col), draft.table, t)));
}

// La carte d'un lien à une structure : son nom, sa colonne, son trait.
function linkCard(host, link, at) {
  const { t } = host;
  // le nom que la légende donnera au lien tant qu'on n'en tape pas
  const fallback = t(link.line === 'solid' ? 'an.org.link.support' : 'an.org.link.functional');
  const name = h('input', { type: 'text', class: 'an-lv-name', value: link.label, placeholder: t('an.sl.namePlaceholder', { name: fallback }),
    'aria-label': t('an.sl.nameLabel'),
    autocomplete: 'off',
    dataset: { fk: `sn:${at}`, input: 'sl-label', index: String(at) } });
  const remove = iconButton(t, { glyph: 'trash', label: t('an.set.remove'), fk: `sr:${at}`, data: { act: 'sl-remove', index: String(at) } });
  return h('div', { class: `an-lvrow an-relrow${link.col ? '' : ' is-todo'}` }, h('div', { class: 'an-lv-top' }, name,
    h('span', { class: 'an-lv-acts' }, remove)),
    h('div', { class: 'an-lv-src' }, source(host, link, at)),
    h('div', { class: 'an-rel-rules' }, h('span', { class: 'an-rel-link' }, h('span', { class: 'an-set-hint' }, t('an.sl.line')),
      segment(t, LINES, { current: link.line, label: t('an.sl.line'), act: 'sl-line', index: at, fk: 'sk' }))));
}

// Le bloc « Liens à une structure » de l'onglet « Relations ».
export function linksBlock(host) {
  const { t, draft } = host;
  const links = draft.config.structLinks || [];
  const why = !draft.table ? t('an.set.needTable') : (draft.config.levels.some(level => level.path.length) ? '' : t('an.sl.needLevels'));
  return h('section', { class: 'an-sl' }, h('div', { class: 'an-lab-row' }, h('span', { class: 'an-lab' }, t('an.sl.title')),
    h('span', { class: 'an-set-hint' }, t('an.sl.count', { n: links.length }))),
    h('p', { class: 'an-set-help' }, t('an.sl.help')),
    links.length ? h('div', { class: 'an-lvl-list' }, ...links.map((link, at) => linkCard(host, link, at))) :
      h('p', { class: 'an-set-hint' }, t('an.sl.empty')),
    h('div', { class: 'an-sugs' }, h('div', { class: 'an-sug-row' }, h('button',
      { type: 'button', class: 'an-sug', 'aria-disabled': why ? 'true' : null, title: why || null,
      dataset: { act: 'sl-add', fk: 'sl-add' } }, icon('plus'), t('an.sl.add')))));
}

// ---------- les gestes ----------

const atOf = data => Number(data.index);
const linksOf = host => {
  if (!host.draft.config.structLinks) host.draft.config.structLinks = [];
  return host.draft.config.structLinks;
};

// Les colonnes qui peuvent porter un lien à une structure : un texte, un choix, ou une référence à une autre table que celle des personnes, que rien d'autre ne
// lit déjà (`keep` : la colonne qu'on est en train de changer).
function linkFilter(host, keep) {
  const { draft } = host;
  const taken = takenColumns({ ...draft.config, fields: [] });
  taken.delete(keep);
  return col => KINDS.includes(col.genre) && !((col.genre === 'ref' || col.genre === 'reflist') && col.ref === draft.table) && !taken.has(col.id);
}

// La colonne d'un lien : une liste avec recherche, ou la création d'une colonne (un texte, un choix). Renoncer laisse le lien comme il était (orange s'il
// n'avait pas de colonne). Une colonne prise n'est plus un champ de la fiche.
async function pickLinkColumn(host, link) {
  const { t, draft } = host;
  const col = await pickColumn(host, { title: t('an.sl.pickTitle', { name: link.label || t('an.org.link.functional') }), text: t('an.sl.pickText'),
    types: [{ type: 'Text', label: t('an.type.text') }, { type: 'Choice', label: t('an.type.choice') }], filter: linkFilter(host, link.col),
      current: link.col });
  if (col === null || col === '') return;
  link.col = col;
  draft.config.fields = draft.config.fields.filter(field => field.col !== col);
  host.changed();
  host.focus(`sp:${linksOf(host).indexOf(link)}`);
}

async function addLink(host) {
  const link = { col: '', label: '', line: LINES[0] };
  linksOf(host).push(link);
  host.changed();
  await pickLinkColumn(host, link);
  host.focus(`sp:${linksOf(host).indexOf(link)}`);
}

// Un trait choisi : « Aucun » retire le lien de la relation (la clé disparaît, la ligne se réécrit comme avant).
function setLine(list, at, line, key) {
  const one = list[at];
  if (!one) return false;
  if (line && !LINES.includes(line)) return false;
  if (line) one[key] = line; else delete one[key];
  return true;
}

const ACTS = Object.freeze({
  'rel-link': (host, data) => {
    if (setLine(host.draft.config.relations, atOf(data), data.line, 'link')) { host.repaint(); host.focus(`rk:${atOf(data)}:${data.line || 'none'}`); }
  },
  'sl-line': (host, data) => {
    if (data.line && setLine(linksOf(host), atOf(data), data.line, 'line')) { host.repaint(); host.focus(`sk:${atOf(data)}:${data.line}`); }
  },
  'sl-add': host => void addLink(host),
  'sl-pick': (host, data) => { const link = linksOf(host)[atOf(data)]; if (link) void pickLinkColumn(host, link); },
  'sl-remove': (host, data) => { linksOf(host).splice(atOf(data), 1); host.repaint(); },
});

// Rend true quand le geste est de ce bloc.
export function linksAct(host, act, data) {
  const run = ACTS[act];
  if (run) run(host, data);
  return Boolean(run);
}

// Le nom d'un lien qu'on tape : l'état suit, sans redessiner (le curseur reste là).
export function linkInput(host, input) {
  const link = linksOf(host)[Number(input.dataset.index)];
  if (link) link.label = input.value;
}
