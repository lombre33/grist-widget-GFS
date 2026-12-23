// « Choisir dans l'organigramme » (23/12, demande du porteur : « faciliter la sélection de personnes en affichant une colonne d'organigramme, des cases, Ctrl
// et Maj, tout cocher à chaque niveau ») : une fenêtre à deux colonnes sur la base commune (js/ui/modal.js). À gauche l'organigramme de l'annuaire, chaque nœud
// avec sa case (tout ce qui est dessous ; pleine : tout, un trait : une partie) et le nombre de lignes cochées ; à droite les postes ou les personnes du nœud
// vu, une case par ligne, une recherche (des mots dans n'importe quel ordre), « Tout cocher » sur ce que la liste montre, Maj + clic pour une plage, Ctrl +
// clic pour une ligne de plus. Elle ne décide de rien : elle rend ce qui est coché, ou null. Les données et les gestes purs :
// js/annuaire/annuaire-poste-tree.js et js/sharing/org-pick-model.js ; le formulaire qui la reçoit : js/sharing/manage-window.js.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { emptyState } from '../ui/empty.js';
import { openModal } from '../ui/modal.js';
import { MODES, coveredBy, followCleared, followToggled, followerOf, nodeStateOf, openFor, pathOf, rangeOf, resultOf, rowsFor, stateOf, summaryOf, toggled,
  underOf,
  visibleNodes } from './org-pick-model.js';

const FOLLOW_MODES = ['now', 'whole']; // « Postes actuels » (ses postes d'aujourd'hui) ou « Service entier » (le groupe suit le service)
const SHOWN = 300; // les lignes dessinées : au-delà, la recherche affine (la phrase le dit)

// Une case : pleine, un trait, ou vide.
const box = state => h('span', { class: `op-cb is-${state}`, 'aria-hidden': 'true' }, icon('check'), icon('minus'));
const ariaChecked = state => (state === 'mixed' ? 'mixed' : String(state === 'on'));

// Le nom de la case d'un nœud (info-bulle et lecteur d'écran) : il dit ce que le clic fait, ou pourquoi il ne fait rien.
function caseLabel(t, { node, via, own, locked, whole, root, state }) {
  if (own) return t('orgpick.unfollow', { name: node.name });
  if (locked) return t('orgpick.followed', { name: via.name });
  if (whole) return root ? t('orgpick.follow.root') : t('orgpick.follow', { name: node.name });
  return t(state === 'on' ? 'orgpick.untick' : 'orgpick.tick', { name: node.name });
}

// La ligne d'un nœud de l'arbre : le dépliage, la case de tout ce qui est dessous, le nom (qui montre ses lignes à droite) et ce qui est coché. Un service
// suivi dit « suit » à la place du compte ; ce qui est sous lui a sa case pleine et grisée.
function nodeRow({ t, view, tree, open, picked, covered }, node) {
  const ids = underOf(tree, node.id, view.mode);
  const state = nodeStateOf(tree, node.id, { mode: view.mode, picked, follow: picked.follow, covered });
  const via = followerOf(tree, node.id, picked.follow);
  const own = Boolean(via) && via.id === node.id;
  const root = node.id === tree.nodes[0].id;
  const locked = Boolean(via) && !own;
  const opened = open.has(node.id);
  const label = caseLabel(t, { node, via, own, locked, whole: view.fm === 'whole', root, state });
  const chev = node.kids.length ? h('button', { type: 'button', class: `op-chev${opened ? ' is-open' : ''}`, tabindex: '-1', 'aria-hidden': 'true',
    dataset: { act: 'open', node: node.id, fk: `orgpick-open-${node.id}` } }, icon('chev-right')) : h('span', { class: 'op-chev is-none' });
  const check = h('button', { type: 'button', class: 'op-cbtn', tabindex: '-1', title: label, 'aria-label': label, 'aria-disabled': locked ? 'true' : null,
    dataset: { act: 'node', node: node.id, fk: `orgpick-node-${node.id}` } }, box(state));
  const eff = new Set([...picked[view.mode], ...covered]);
  const count = own ? h('small', { class: 'is-follow' }, t('orgpick.badge')) :
    h('small', null, ids.length ? `${ids.filter(id => eff.has(id)).length}/${ids.length}` : '—');
  const name = h('button', { type: 'button', class: 'op-nm', tabindex: node.id === view.node ? '0' : '-1', title: node.name,
    dataset: { act: 'view', node: node.id, fk: `orgpick-view-${node.id}` } }, h('span', null, node.name), count);
  return h('div', { class: `op-tn${node.id === view.node ? ' is-viewed' : ''}`, role: 'treeitem', 'aria-level': String(node.depth + 1),
    'aria-expanded': node.kids.length ? String(opened) : null, 'aria-checked': ariaChecked(state), vars: { '--d': node.depth } },
  chev, check, name);
}

// La ligne d'un poste ou d'une personne : une case, son nom, le titulaire (ou le poste), sa structure. Une ligne grisée dit pourquoi (jamais masquée).
function listRow(row, picked, t) {
  const on = picked.has(row.id) || Boolean(row.followed);
  const who = row.vacant ? h('span', { class: 'op-who is-vacant' }, t('an.pgrp.vacant')) : h('span', { class: 'op-who', title: row.tip || row.who }, row.who);
  return h('button', { type: 'button', role: 'checkbox', class: `op-row${on ? ' is-on' : ''}${row.locked ? ' is-locked' : ''}`, 'aria-checked': String(on),
    'aria-disabled': row.locked ? 'true' : null, title: row.locked || null, dataset: { act: 'row', id: String(row.id), fk: `orgpick-row-${row.id}` } },
  box(on ? 'on' : 'off'), h('span', { class: 'op-lbl', title: row.tip ? `${row.label}\n${row.tip}` : row.label }, row.label), who,
    h('span', { class: 'op-where', title: row.where }, row.where));
}

// Le texte d'une liste vide : la phrase, et le bouton qui élargit à tout l'organigramme (ou qui montre aussi ce qui n'est pas coché) : jamais une impasse.
function emptyNote(t, view, root) {
  const button = (act, fk, label) => h('button', { type: 'button', class: 'btn', dataset: { act, fk } }, label);
  if (view.only) return emptyState({ glyph: 'org', title: t('orgpick.only.none'), actions: button('only', 'orgpick-only-off', t('gp.reset')) });
  return emptyState({ glyph: 'search', title: t('orgpick.empty'), actions: view.node === root ? null : button('widen', 'orgpick-widen', t('orgpick.widen')) });
}

// La fenêtre vide : ses morceaux à remplir (`refs`) et ses deux boutons (`finish(vrai)` : « Ajouter au groupe », `finish(faux)` : « Annuler »).
function shellOf(t, finish, okKey) {
  const refs = {
    tree: h('nav', { class: 'op-tree', role: 'tree', 'aria-label': t('orgpick.tree') }), rows: h('div', { class: 'op-rows', role: 'group' }),
    search: h('input', { type: 'search', autocomplete: 'off', placeholder: t('orgpick.search'), 'aria-label': t('orgpick.search'),
      dataset: { fk: 'orgpick-search' } }),
    crumb: h('div', { class: 'op-crumb' }), head: h('div', { class: 'op-rowh' }), sum: h('b', null), note: h('p', { class: 'mod-note', 'aria-live': 'polite' }),
    modes: MODES.map(each => h('button', { type: 'button', class: 'op-mode', dataset: { act: 'mode', mode: each, fk: `orgpick-mode-${each}` } },
      t(`orgpick.mode.${each}`))),
    only: h('button', { type: 'button', class: 'op-mode op-only', title: t('orgpick.only.tip'), 'aria-pressed': 'false',
      dataset: { act: 'only', fk: 'orgpick-only' } }, t('orgpick.only')),
    // « Quand vous cochez un service » : ses postes d'aujourd'hui, ou le service entier (le groupe le suit)
    fms: FOLLOW_MODES.map(each => h('button', { type: 'button', class: 'op-mode', title: t(`orgpick.fm.${each}.tip`),
      dataset: { act: 'fm', fm: each, fk: `orgpick-fm-${each}` } }, t(`orgpick.fm.${each}`))),
  };
  const cancel = h('button', { type: 'button', class: 'btn', dataset: { fk: 'orgpick-cancel' }, on: { click: () => finish(false) } }, t('table.cancel'));
  const ok = h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'orgpick-ok' }, on: { click: () => finish(true) } }, t(okKey));
  const section = h('section', { class: 'mod op', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'op-title' },
    h('header', { class: 'mod-head' }, h('h2', { id: 'op-title' }, t('orgpick.title')), h('p', { class: 'mod-count' }, t('orgpick.lead'))),
    h('div', { class: 'mod-body op-body' }, h('div', { class: 'op-treecol' }, refs.tree, h('div', { class: 'op-fm' },
      h('div', { class: 'op-fm-l', id: 'op-fm-l' }, t('orgpick.fm.label')), h('div', { class: 'op-seg', role: 'group', 'aria-labelledby': 'op-fm-l' },
        ...refs.fms))),
      h('section', { class: 'op-list', 'aria-label': t('orgpick.list') },
        h('div', { class: 'op-tb' }, h('div', { class: 'op-seg', role: 'group', 'aria-label': t('orgpick.mode') }, ...refs.modes),
          h('div', { class: 'op-seg' }, refs.only),
          h('label', { class: 'inp-search op-search' }, icon('search'), refs.search)), refs.crumb, refs.head, refs.rows)),
    h('footer', { class: 'mod-foot op-foot' }, h('div', { class: 'op-sum' }, refs.sum, h('small', null, t('orgpick.hint'))), refs.note, cancel, ok));
  return { section, refs };
}

// L'en-tête de la liste : « Tout cocher (n) » (la case de ce que la liste montre) et les titres des colonnes.
function headOf({ t, view }, ids, set) {
  const all = stateOf(ids, set);
  const button = h('button', { type: 'button', role: 'checkbox', class: 'op-all', 'aria-checked': ariaChecked(all), 'aria-disabled': ids.length ? null : 'true',
    dataset: { act: 'all', fk: 'orgpick-all' } }, box(all), h('span', null, t(all === 'on' ? 'orgpick.untickAll' : 'orgpick.tickAll', { n: ids.length })));
  return [button, h('span', { class: 'op-c2' }, t(view.mode === 'postes' ? 'orgpick.col.holder' : 'orgpick.col.poste')),
    h('span', { class: 'op-c3' }, t('orgpick.col.where'))];
}

// Ce que la liste demande au modèle : le nœud vu, la recherche, les services suivis et — « Cochés » — ce qui est coché dans ce mode.
const queryOf = (view, picked) => ({ ...view, follow: picked.follow, ticked: picked[view.mode] });

// Tout redessiner (une centaine de lignes : instantané), en rendant le clavier au bouton qui l'avait.
function paint(env) {
  const { t, tree, view, picked, open, refs, section } = env;
  const doc = section.ownerDocument;
  const kept = doc.activeElement && section.contains(doc.activeElement) ? doc.activeElement.dataset.fk : null;
  const rows = rowsFor(tree, queryOf(view, picked), { t });
  const ids = rows.filter(row => !row.locked).map(row => row.id);
  const set = picked[view.mode];
  env.covered = coveredBy(tree, picked.follow, view.mode);
  refs.tree.replaceChildren(...visibleNodes(tree, open).map(node => nodeRow(env, node)));
  for (const [buttons, key, now] of [[refs.modes, 'mode', view.mode], [refs.fms, 'fm', view.fm]]) buttons.forEach(button => {
    const on = button.dataset[key] === now; button.setAttribute('aria-pressed', String(on)); button.classList.toggle('is-on', on); });
  const ticked = new Set([...set, ...env.covered]).size;
  refs.only.setAttribute('aria-pressed', String(Boolean(view.only)));
  refs.only.classList.toggle('is-on', Boolean(view.only));
  refs.only.textContent = `${t('orgpick.only')} ${ticked}`;
  refs.crumb.textContent = pathOf(tree, view.node).join(' › ');
  refs.head.replaceChildren(...headOf(env, ids, set));
  refs.rows.replaceChildren(...(rows.length ? rows.slice(0, SHOWN).map(row => listRow(row, set, t)) : [emptyNote(t, view, tree.nodes[0].id)]));
  refs.note.textContent = rows.length > SHOWN ? t('work.more', { n: SHOWN, total: rows.length }) : '';
  refs.sum.textContent = summaryOf(picked, t, tree);
  const again = kept && [...section.querySelectorAll('[data-fk]')].find(node => node.dataset.fk === kept);
  if (again) again.focus({ preventScroll: true });
}

// Les gestes de la souris, par le mot de `data-act` ; chacun change l'état, `paint` redessine.
function gesturesOf(env) {
  const { t, tree, view, picked, open } = env;
  const visible = () => rowsFor(tree, queryOf(view, picked), { t }).filter(row => !row.locked).map(row => row.id);
  const put = (ids, on) => { picked[view.mode] = toggled(picked[view.mode], ids, on); };
  return {
    open: ({ node }) => { if (open.has(node)) open.delete(node); else open.add(node); },
    view: ({ node }) => { view.node = node; view.anchor = null; },
    widen: () => { view.node = tree.nodes[0].id; view.anchor = null; },
    mode: ({ mode }) => { view.mode = mode; view.anchor = null; },
    fm: ({ fm }) => { view.fm = fm; },
    only: () => { view.only = !view.only; view.anchor = null; },
    node: ({ node }) => {
      const via = followerOf(tree, node, picked.follow);
      if (via && via.id !== node) return; // sous un service suivi : la case est grisée (jamais une impasse : la ligne dit par qui)
      if (via || view.fm === 'whole') { picked.follow = followToggled(tree, picked.follow, node); return; }
      const ids = underOf(tree, node, view.mode);
      const on = nodeStateOf(tree, node, { mode: view.mode, picked, follow: picked.follow, covered: env.covered }) !== 'on';
      put(ids, on);
      if (!on) picked.follow = followCleared(tree, picked.follow, node);
    },
    all: () => { const ids = visible(); put(ids, stateOf(ids, picked[view.mode]) !== 'on'); },
    row: ({ id }, event) => {
      const ids = visible();
      const key = Number(id);
      if (!ids.includes(key)) return;
      const on = !picked[view.mode].has(key);
      if (event.shiftKey && view.anchor !== null) put(rangeOf(ids, view.anchor, key), on); else put([key], on);
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey) view.anchor = key;
    },
  };
}

// L'arbre au clavier : ↑ et ↓ passent d'un nœud à l'autre, → déplie et ← replie, Espace coche le nœud, Entrée le montre.
function treeKeys(event, env, gestures) {
  const { section, open, tree } = env;
  const active = section.ownerDocument.activeElement;
  if (!active || !active.classList.contains('op-nm')) return;
  const id = active.dataset.node;
  const names = [...section.querySelectorAll('.op-nm')];
  const at = names.indexOf(active);
  const node = tree.nodes.find(each => each.id === id);
  const stop = () => event.preventDefault();
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { stop(); const to = names[at + (event.key === 'ArrowDown' ? 1 : -1)]; if (to) to.focus(); }
  else if (event.key === 'ArrowRight' && node.kids.length && !open.has(id)) { stop(); open.add(id); paint(env); }
  else if (event.key === 'ArrowLeft' && open.has(id)) { stop(); open.delete(id); paint(env); }
  else if (event.key === ' ') { stop(); gestures.node({ node: id }); paint(env); }
}

// opts : { container, inertTargets(), t, tree (js/annuaire/annuaire-poste-tree.js `posteTree`), picked: { postes: [numéros], people: [numéros de ligne] } (ce
//   qui est déjà coché ; follow : les services déjà suivis, par leur nœud), mode ('postes' ou 'people' : ce que la liste montre d'abord), okKey (le texte du
//   bouton qui valide : « Ajouter au groupe » au départ), only (la liste s'ouvre sur « Cochés » : ce que le groupe prend déjà) }.
// Rend { postes: [numéros], people: [numéros de ligne], follow: [nœuds] } quand la personne valide, null quand elle renonce.
export function openOrgPick({ container, inertTargets, t, tree, picked: from, mode = 'postes', okKey = 'orgpick.ok', only = false }) {
  const finish = yes => done(yes ? resultOf(tree, picked) : null);
  const { section, refs } = shellOf(t, finish, okKey);
  const picked = { postes: new Set(from.postes), people: new Set(from.people), follow: new Set(from.follow || []) };
  const env = { t, tree, section, refs, picked, view: { mode, only, fm: picked.follow.size ? 'whole' : 'now', node: tree.nodes[0].id, query: '', anchor: null },
    covered: new Set(),
    open: openFor(tree, picked) };
  const { done, result } = openModal({ container, section, inertTargets, first: refs.search, cancel: null });
  const gestures = gesturesOf(env);
  section.addEventListener('click', event => {
    const target = event.target.closest('[data-act]');
    if (!target || !section.contains(target) || !gestures[target.dataset.act]) return;
    gestures[target.dataset.act](target.dataset, event);
    paint(env);
  });
  refs.search.addEventListener('input', () => { env.view.query = refs.search.value; env.view.anchor = null; paint(env); });
  section.addEventListener('keydown', event => treeKeys(event, env, gestures));
  // Espace fait son geste à l'appui (voir `treeKeys`) : le clic que le navigateur lui ajoute au relâchement ne doit pas le refaire.
  section.addEventListener('keyup', event => {
    if (event.key === ' ' && event.target.classList && event.target.classList.contains('op-nm')) event.preventDefault(); });
  paint(env);
  return result;
}
