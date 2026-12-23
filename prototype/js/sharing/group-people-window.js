// « Personnes du groupe » (23/12, « un listing propre, un par ligne, des filtres, pour voir qui est présent dans un groupe ») : la liste de ce que le groupe
// prend aujourd'hui, une personne par ligne (personne, poste, service, origine), avec la recherche (mots dans n'importe quel ordre), le filtre par origine
// (poste, service suivi, adresse tapée) et le tri par colonne. Les lignes viennent de js/sharing/group-people-model.js ; la fenêtre ne change rien au groupe :
// « Modifier la sélection… » rend la main au choix à cases (js/sharing/org-pick-window.js). Une fenêtre du widget sur la base commune (js/ui/modal.js).

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { emptyState } from '../ui/empty.js';
import { openModal } from '../ui/modal.js';
import { VIAS, SORTS, viewOf, countsOf } from './group-people-model.js';

function rowNode(row, t) {
  const via = row.via.map(kind => t(`gp.via.${kind}`)).join(' · ');
  return h('div', { class: `gp-row${row.mail ? '' : ' is-nomail'}`, role: 'row', title: row.mail ? null : t('gp.noMail') },
    h('span', { class: 'gp-c gp-name', role: 'cell', title: row.email }, h('span', null, row.name || row.email), row.name &&
      row.email ? h('small', null, row.email) : null),
    h('span', { class: 'gp-c gp-poste', role: 'cell', title: row.poste }, row.poste),
    h('span', { class: 'gp-c gp-where', role: 'cell', title: row.where }, row.where),
    h('span', { class: 'gp-c gp-via', role: 'cell', title: via }, via));
}

// Les titres de colonnes : chacun trie la liste (un second clic inverse) ; `aria-sort` dit la colonne triée.
function headNodes(t, state) {
  return SORTS.map(sort => h('button', { type: 'button', class: `gp-sort gp-c gp-${sort === 'name' ? 'name' : sort}`, role: 'columnheader',
    'aria-sort': state.sort === sort ? (state.dir > 0 ? 'ascending' : 'descending') : 'none', title: t('gp.sort', { col: t(`gp.col.${sort}`) }),
    dataset: { act: 'sort', sort, fk: `gp-sort-${sort}` } }, t(`gp.col.${sort}`), state.sort === sort ? icon(state.dir > 0 ? 'chev-up' : 'chev-down') : null));
}

function shellOf(t, finish) {
  const refs = { search: h('input', { type: 'search', autocomplete: 'off', placeholder: t('gp.search'), 'aria-label': t('gp.search'),
    dataset: { fk: 'gp-search' } }),
    vias: h('div', { class: 'op-seg', role: 'group', 'aria-label': t('gp.col.via') }), head: h('div', { class: 'gp-head', role: 'row' }),
    rows: h('div', { class: 'gp-rows', role: 'rowgroup' }), count: h('b', null), note: h('small', null) };
  const edit = h('button', { type: 'button', class: 'btn', dataset: { fk: 'gp-edit' }, on: { click: () => finish('edit') } }, t('gp.edit'));
  const close = h('button', { type: 'button', class: 'btn', dataset: { fk: 'gp-close' }, on: { click: () => finish(null) } }, t('mod.close'));
  const section = h('section', { class: 'mod gp', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'gp-title' },
    h('header', { class: 'mod-head' }, h('h2', { id: 'gp-title' }, t('gp.title')), h('p', { class: 'mod-count' }, t('gp.lead'))),
    h('div', { class: 'mod-body gp-body' }, h('div', { class: 'gp-tb' }, h('label', { class: 'inp-search gp-search' }, icon('search'), refs.search), refs.vias),
      h('div', { class: 'gp-table', role: 'table' }, refs.head, refs.rows)),
    h('footer', { class: 'mod-foot gp-foot' }, h('div', { class: 'op-sum' }, refs.count, refs.note), edit, close));
  return { section, refs };
}

function paint(env) {
  const { t, rows, state, refs } = env;
  const counts = countsOf(rows);
  const shown = viewOf(rows, state);
  refs.vias.replaceChildren(...['all', ...VIAS].map(kind => h('button', { type: 'button', class: `op-mode${state.via === kind ? ' is-on' : ''}`,
    'aria-pressed': String(state.via === kind),
    'aria-disabled': kind !== 'all' && !counts[kind] ? 'true' : null, dataset: { act: 'via', via: kind, fk: `gp-via-${kind}` } },
      `${t(`gp.via.${kind}`)} ${counts[kind]}`)));
  refs.head.replaceChildren(...headNodes(t, state));
  refs.rows.replaceChildren(...(shown.length ? shown.map(row => rowNode(row, t)) : [emptyState({ glyph: rows.length ? 'search' : 'users',
    title: t(rows.length ? 'gp.empty' : 'gp.none'),
    actions: rows.length ? h('button', { type: 'button', class: 'btn', dataset: { act: 'reset', fk: 'gp-reset' } }, t('gp.reset')) : null })]));
  refs.count.textContent = shown.length === rows.length ? t('gp.count', { n: rows.length }) : t('gp.countOf', { n: shown.length, all: rows.length });
  const nomail = rows.filter(row => !row.mail).length;
  refs.note.textContent = nomail ? t('gp.noMailNote', { n: nomail }) : '';
}

// opts : { container, inertTargets, t, rows (voir `peopleOfGroup`) }. Rend 'edit' quand la personne veut modifier la sélection, null quand elle ferme.
export function openGroupPeople({ container, inertTargets, t, rows }) {
  const finish = answer => done(answer);
  const { section, refs } = shellOf(t, finish);
  const env = { t, rows, refs, state: { query: '', via: 'all', sort: 'name', dir: 1 } };
  const { done, result } = openModal({ container, section, inertTargets, first: refs.search, cancel: null });
  section.addEventListener('click', event => {
    const target = event.target.closest('[data-act]');
    if (!target || !section.contains(target)) return;
    const { act, sort, via } = target.dataset;
    const { state } = env;
    if (act === 'sort') { state.dir = state.sort === sort ? -state.dir : 1; state.sort = sort; }
    else if (act === 'via' && target.getAttribute('aria-disabled') !== 'true') state.via = via;
    else if (act === 'reset') { state.query = ''; state.via = 'all'; refs.search.value = ''; }
    else return;
    paint(env);
  });
  refs.search.addEventListener('input', () => { env.state.query = refs.search.value; paint(env); });
  paint(env);
  return result;
}
