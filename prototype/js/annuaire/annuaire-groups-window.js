// Les deux fenêtres d'un groupe de l'organigramme (module Annuaire ; 03/12, « Groupes de l'organigramme », maquette du porteur) : « Nouveau groupe depuis
// l'organigramme » (le niveau, le nom, « ce niveau et dessous » ou « ce niveau seulement », et ce que cela donne) et « Avant la première pose » (ce que GFS
// ajoute à l'annuaire avant d'écrire quoi que ce soit, et le prix : un rechargement). Elles ne parlent pas à Grist : ce qu'elles montrent vient de
// js/annuaire/annuaire-groups-view.js et du plan (js/annuaire/annuaire-group-plan.js) ; l'écriture est à js/annuaire/annuaire-groups-control.js. Des fenêtres
// du widget sur la base commune (js/ui/modal.js). Grisé, jamais masqué : « Créer le groupe » reste là, avec ce qui l'empêche.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/modal.js';
import { leaveGuard } from '../ui/leave-guard.js';
import { treeList } from './annuaire-panes.js';
import { SEP, filterTree, groupDraft, openAt, nameProblem } from './annuaire-groups-view.js';
import { startOf, multiNodes } from './annuaire-groups-multi.js';
import { formRow } from './annuaire-setup-shared.js';
import { codeBlock } from './annuaire-lock-window.js';

// Le choix « ce niveau et dessous » / « ce niveau seulement » : deux boutons à rôle « radio » (les flèches passent de l'un à l'autre).
function scopeNodes(state, t) {
  return ['below', 'only'].map(scope => h('button', { type: 'button', role: 'radio', class: `an-grp-opt${state.scope === scope ? ' is-on' : ''}`,
    'aria-checked': String(state.scope === scope), tabindex: state.scope === scope ? '0' : '-1', 'aria-disabled': state.multi ? 'true' : null,
      dataset: { act: 'grp-scope', scope, fk: `grp-scope-${scope}` } },
  h('span', { class: 'an-grp-radio' }), h('span', { class: 'an-grp-opt-t' }, h('b', null, t(`an.grp.scope.${scope}`)),
    h('small', null, t(`an.grp.scope.${scope}.sub`)))));
}

// Ce que le groupe contiendra : le nombre de personnes, ce qui est dessous, les niveaux de même nom qui n'y sont pas, et le mot qui dit que le groupe suit
// l'annuaire.
function previewNodes(draft, t) {
  if (!draft) return [h('p', { class: 'an-set-hint' }, t('an.grp.pick'))];
  const chips = [...draft.kids.map(kid => `${kid.name} ${kid.n}`), ...(draft.kids.length && draft.direct ? [t('an.grp.here', { n: draft.direct })] : [])];
  return [h('div', { class: 'an-grp-n' }, h('b', { class: 'an-grp-big' }, String(draft.people)),
    h('span', { class: 'an-grp-nt' }, h('b', null, t('an.grp.people', { n: draft.people })), h('small', null, draft.path.join(SEP)))),
  ...(chips.length ? [h('div', { class: 'an-grp-chips' }, ...chips.map(text => h('span', { class: 'an-pill' }, text)))] : []),
  ...(draft.twins.length ? [h('p', { class: 'an-lk-state is-warn an-grp-twin' }, icon('info'), h('span', null, t('an.grp.twin', { path: draft.twins[0] })))] :
    []),
  h('p', { class: 'an-grp-live' }, icon('refresh'), t('an.grp.live'))];
}

// Le nom que le groupe portera et ce qui l'empêche : { written, problem } ; un choix à cases propose son nom, un niveau le sien.
function problemOf({ state, taken }, draft) {
  const written = state.multi ? (state.edited ? state.name : state.multi.suggest) : (draft ? draft.name : '');
  return { written, problem: state.multi ? nameProblem(written, taken).problem : (!draft ? 'node' : draft.problem) };
}

// Tout redessiner d'après l'état : l'arbre (grisé quand un choix à cases remplace le niveau), la portée, ce que le groupe contiendra, le nom et le pied.
// Rend { draft, written, problem }.
function paintWindow(env) {
  const { t, tree, levels, annuaire, taken, state, refs } = env;
  const draft = groupDraft({ tree, id: state.id, scope: state.scope, name: state.name, edited: state.edited, taken, t });
  const { root, open } = filterTree(tree, state.query);
  refs.tree.replaceChildren(root.ch.length ? treeList(root, { t, selected: state.id, open: open || state.open, levels, skipRoot: true }) :
    h('p', { class: 'an-set-hint' }, t('an.grp.noLevel')));
  refs.tree.classList.toggle('is-off', Boolean(state.multi));
  refs.scope.replaceChildren(...scopeNodes(state, t));
  refs.preview.replaceChildren(...(state.multi ? multiNodes(state.multi, t) : previewNodes(draft, t)));
  if (refs.multi) refs.multi.textContent = t(state.multi ? 'an.grp.multi.edit' : 'an.grp.multi');
  const { written, problem } = problemOf(env, draft);
  if (!state.edited) refs.name.value = written;
  refs.name.disabled = !state.multi && !draft;
  refs.why.textContent = problem ? t(`an.grp.p.${problem}`) : t('an.grp.foot', { name: annuaire });
  refs.ok.setAttribute('aria-disabled', problem ? 'true' : 'false');
  refs.ok.title = problem ? t(`an.grp.p.${problem}`) : '';
  return { draft, written, problem };
}

// opts : { container, inertTargets(), t, tree (la hiérarchie : js/annuaire/annuaire-model.js, `buildTree`), levels (ceux du réglage), annuaire (son nom), node
//   (le niveau choisi d'avance, ou ''), taken (les noms de groupes déjà pris, en minuscules), pick(choix) -> Promise<le choix à cases ou null> (le bouton
//   « Cocher
//   plusieurs… » : voir js/annuaire/annuaire-groups-multi.js ; sans lui, pas de bouton) }. Rend { name, node, scope } quand la personne crée un niveau, { name,
//   multi } quand elle crée d'après un choix à cases, null quand elle renonce.
export function openGroupWindow({ container, inertTargets, t, tree, levels, annuaire, node = '', taken, pick = null }) {
  const state = { id: node, scope: 'below', name: '', edited: false, query: '', open: openAt(tree, node), multi: null };
  const refs = { search: h('input', { type: 'search', class: 'an-set-input', autocomplete: 'off', placeholder: t('an.grp.search'),
    'aria-label': t('an.grp.level'),
    dataset: { fk: 'grp-q' } }),
  tree: h('div', { class: 'an-grp-tree', dataset: { fk: 'grp-tree' } }), scope: h('div',
    { class: 'an-grp-scope', role: 'radiogroup', 'aria-label': t('an.grp.scope') }),
  name: h('input', { type: 'text', class: 'an-set-input', autocomplete: 'off', 'aria-label': t('an.grp.name'), dataset: { fk: 'grp-name' } }),
  preview: h('div', { class: 'an-grp-pv', 'aria-live': 'polite' }), why: h('span', { class: 'an-grp-why', role: 'status' }),
  cancel: h('button', { type: 'button', class: 'btn', dataset: { fk: 'grp-cancel' } }, t('an.lock.cancel')),
  ok: h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'grp-ok' } }, t('an.grp.create')),
  multi: pick ? h('button', { type: 'button', class: 'btn sm', title: t('an.grp.multi.tip'), dataset: { fk: 'grp-multi' } }, t('an.grp.multi')) : null };
  const env = { t, tree, levels, annuaire, taken, state, refs };
  const paint = () => paintWindow(env);
  const body = h('div', { class: 'mod-body an-set-body an-grp-body' },
    h('div', { class: 'an-grp-col' }, h('div', { class: 'an-grp-lh' }, h('span', { class: 'an-set-label' }, t('an.grp.level')), refs.multi),
      h('label', { class: 'inp-search an-grp-search' }, icon('search'), refs.search),
      refs.tree),
    h('div', { class: 'an-grp-col' }, formRow(t('an.grp.name'), refs.name), refs.scope, refs.preview));
  const section = h('section', { class: 'mod an-set an-grp', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'an-grp-title' },
    h('header', { class: 'mod-head an-ed-head' }, h('h2', { id: 'an-grp-title' }, t('an.grp.title')), h('span', { class: 'an-ed-who' }, annuaire)), body,
    h('footer', { class: 'mod-foot an-grp-foot' }, refs.why, refs.cancel, refs.ok));
  // Le nom tapé ne part jamais sans question (le niveau et le choix « et dessous » se refont d'un clic : ils ne comptent pas).
  const guard = leaveGuard({ container, inertTargets, t, dirty: () => (state.edited && state.name.trim() !== '') || Boolean(state.multi) });
  const { done, result } = openModal({ container, section, inertTargets, first: refs.search, cancel: null,
    keepOpen: () => guard.hold(() => done(null)) });
  const create = () => {
    const { draft, written, problem } = paint();
    if (problem) return;
    if (state.multi) done({ name: nameProblem(written, taken).clean, multi: state.multi });
    else done({ name: draft.clean, node: draft.node.id, scope: draft.scope });
  };
  // Le choix à cases se rouvre là où la personne l'avait laissé ; ce qu'elle ne coche pas la ramène au niveau seul.
  const choose = async () => {
    const answer = await pick(startOf({ multi: state.multi, node: state.id, scope: state.scope }));
    if (answer) { state.multi = answer; paint(); }
    refs.multi.focus();
  };
  body.addEventListener('click', event => {
    const target = event.target.closest('[data-act]');
    if (!target) return;
    const { act, id, scope } = target.dataset;
    if (act === 'grp-multi-clear') state.multi = null;
    else if (state.multi && ['tree-pick', 'grp-scope'].includes(act)) { refs.why.textContent = t('an.grp.multi.locked'); return; }
    else if (act === 'tree-toggle') { if (!state.open.delete(id)) state.open.add(id); }
    else if (act === 'tree-pick') { state.id = id; state.open.add(id); }
    else if (act === 'grp-scope') state.scope = scope;
    else return;
    paint();
  });
  refs.scope.addEventListener('keydown', event => {
    if (state.multi || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    state.scope = state.scope === 'below' ? 'only' : 'below';
    paint();
    refs.scope.querySelector(`[data-scope="${state.scope}"]`).focus();
  });
  refs.search.addEventListener('input', () => { state.query = refs.search.value; paint(); });
  refs.name.addEventListener('input', () => { state.name = refs.name.value; state.edited = true; paint(); });
  refs.name.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); create(); } });
  if (refs.multi) refs.multi.addEventListener('click', choose);
  refs.cancel.addEventListener('click', () => guard.request(() => done(null)));
  refs.ok.addEventListener('click', create);
  paint();
  return result;
}

// Ce que GFS ajoute avant d'écrire, une ligne par chose : { glyph, title, text, warn }. `plan` : ce que `planOrgGroup` ou `planPosteGroup` rend ; `groupAdds` :
// les colonnes que la table des groupes apprend (additif, rien ne recharge).
function poseItems(plan, t, { groupAdds }) {
  const named = kind => plan.helpers.filter(action => action[0] === kind).map(action => action[2]);
  const add = named('AddColumn');
  const fix = named('ModifyColumn');
  const suffix = groupAdds.includes('Follow') ? '.follow' : plan.kind === 'poste' ? '.poste' : '';
  return [...(add.length ? [{ glyph: 'table', title: t('an.grp.pose.helper', { names: add.join(', ') }), text: t('an.grp.pose.helperText') }] : []),
    ...(fix.length ? [{ glyph: 'table', title: t('an.grp.pose.update', { names: fix.join(', ') }), text: t('an.grp.pose.updateText') }] : []),
    ...(groupAdds.length ? [{ glyph: 'users', title: t(`an.grp.pose.groups${suffix}`, { names: groupAdds.join(', ') }),
      text: t(`an.grp.pose.groupsText${suffix}`) }] : []),
    ...(plan.rules ? [{ glyph: 'lock', title: t('an.grp.pose.protect', { cols: plan.protect.join(', ') }), text: t('an.grp.pose.protectText') },
      ...(plan.guard && plan.guard.length ? [{ glyph: 'shield', title: t('an.grp.pose.guard', { cols: plan.guard.join(', ') }),
        text: t('an.grp.pose.guardText') }] : []),
      { glyph: 'refresh', title: t('an.grp.pose.reload'), text: t('an.grp.pose.reloadText'), warn: true },
      ...(plan.firstRule ? [{ glyph: 'warning', title: t('rights.ask.firstRule'), text: '', warn: true }] : [])] : [])];
}

// « Avant la première pose » : ce que GFS ajoute à l'annuaire, une seule fois, et le prix. `codes` : les règles exactes, dites comme dans la fenêtre du verrou
// (`lockModel`), cachées jusqu'à ce que la personne les ouvre ;
// `groupAdds` : les colonnes de la table des groupes à ajouter. Rend vrai quand la personne accepte, faux quand elle renonce.
export function openPoseWindow({ container, inertTargets, t, plan, annuaire, codes, groupAdds }) {
  const items = poseItems(plan, t, { groupAdds });
  const list = h('ul', { class: 'an-grp-steps' }, ...items.map(item => h('li', { class: item.warn ? 'is-warn' : null },
    h('span', { class: 'an-grp-si' }, icon(item.glyph)),
    h('span', null, h('b', null, item.title), item.text ? h('small', null, item.text) : null))));
  const code = codes ? codeBlock(codes) : null;
  const toggle = h('button', { type: 'button', class: 'an-disclose-b', 'aria-expanded': 'false', dataset: { fk: 'grp-code' } }, icon('chev-right'),
    t('an.lock.code.title'));
  toggle.addEventListener('click', () => {
    const open = code.hidden;
    code.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.replaceChildren(icon(open ? 'chev-down' : 'chev-right'), t('an.lock.code.title'));
    if (open) code.scrollIntoView({ block: 'nearest' });
  });
  const cancel = h('button', { type: 'button', class: 'btn', dataset: { fk: 'grp-pose-cancel' } }, t('an.lock.cancel'));
  const ok = h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'grp-pose-ok' } }, t('an.grp.pose.ok'));
  const section = h('section', { class: 'mod an-set an-grp-pose', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'an-gp-title' },
    h('header', { class: 'mod-head an-ed-head' }, h('h2', { id: 'an-gp-title' }, t('an.grp.pose.title')), h('span', { class: 'an-ed-who' }, annuaire)),
    h('div', { class: 'mod-body an-set-body an-lk-body' }, h('p', { class: 'an-set-hint' }, t('an.grp.pose.lead', { name: annuaire })), list,
      ...(code ? [h('div', { class: 'an-disclose' }, toggle), code] : [])),
    h('footer', { class: 'mod-foot' }, h('span', { class: 'an-grp-why' }, icon('shield'), t('an.grp.pose.nothing')), cancel, ok));
  const { done, result } = openModal({ container, section, inertTargets, first: cancel, cancel: false });
  cancel.addEventListener('click', () => done(false));
  ok.addEventListener('click', () => done(true));
  return result;
}
