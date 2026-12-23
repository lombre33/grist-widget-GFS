// Les gestes de groupes de « Gérer les partages » (js/sharing/manage-window.js) : créer un groupe tapé dans GFS, le modifier, créer un groupe depuis un espace
// et l'y ranger. Le formulaire est celui de la fenêtre (`groupForm`) ; ces gestes l'ouvrent, l'écrivent et le referment. Chacun rend la main à la fenêtre
// (`draw`, `write`) et dit dans le pied (`say`) ce qui s'est passé. `opts` : les `on…` de la fenêtre. Le formulaire propose aussi des postes (23/12) et
// l'autocomplétion des adresses : ce que la fenêtre lit pour eux (les postes d'un annuaire, les adresses connues) se lit une fois, au premier formulaire.

import { groupName } from './sharing-model.js';
import { splitAddresses } from './group-suggest.js';
import { posteField } from './poste-field.js';
import { peopleOfGroup } from './group-people-model.js';
import { openGroupPeople } from './group-people-window.js';
import { openOrgPick } from './org-pick-window.js';

// La phrase du pied quand un groupe vient d'être créé depuis un espace : combien de personnes il a, ou où en ajouter quand il n'en a aucune.
function createdNote(t, values) {
  const name = groupName(values.name) || values.name;
  const n = splitAddresses(values.people).good.length;
  return n ? t('manage.spaces.created.people', { name, n }) : t('manage.spaces.created', { name, tab: t('manage.tab.groups') });
}

export function groupGestures(ctx, opts, { body, draw, write, reload }) {
  const { t } = ctx;
  const focusPeople = () => { const field = body.querySelector('[data-fk="manage-group-people"]'); if (field) field.focus({ preventScroll: true }); };
  // Un groupe de l'espace : celui qu'on choisit, ou celui qu'on crée là : le nom tapé dans la liste ouvre le formulaire à pastilles, la personne y saisit
  // ses personnes (ou aucune) ; « Créer le groupe » l'écrit et l'entre dans l'espace en lecture seule, en une seule fois.
  ctx.addGroupTo = async space => {
    const group = await opts.onPickGroup(ctx.state, space);
    if (!group) return;
    if (!group.create) return void (await write(() => opts.onSpaceGroup(ctx.state, space, group, 'lecture')));
    ctx.draft = { space: space.key, name: group.create };
    draw();
    focusPeople();
  };
  ctx.leaveDraft = () => { ctx.draft = null; draw(); };
  ctx.saveSpaceGroup = async (draft, values) => {
    const answer = await write(() => opts.onNewSpaceGroup(ctx.state, ctx.state.spaces.find(item => item.key === draft.space), values));
    if (answer && answer.ok) ctx.say(createdNote(t, values));
  };
  ctx.spaceGroup = (space, group, right) => write(() => opts.onSpaceGroup(ctx.state, space, group, right));
  ctx.edit = group => {
    ctx.editing = group === null ? null : group; draw(); const field = body.querySelector('[data-fk="manage-group-name"]');
    if (field) (field.disabled ? body.querySelector('[data-fk="manage-group-people"]') : field).focus({ preventScroll: true }); };
  postesGestures(ctx, opts, { reload });
  // Un groupe d'adresses seules s'écrit comme avant ; avec des postes ou des services suivis, par l'annuaire (la protection de la colonne du poste, la première
  // fois) ; sans poste qu'il suivait, il redevient un groupe d'adresses. Rend la réponse, ou null quand la personne renonce (le formulaire reste ouvert avec sa
  // saisie).
  ctx.saveGroup = async (group, values) => {
    const ids = values.postes || [];
    const follow = values.follow || [];
    if (!ids.length && !follow.length) return write(() => (group && group.poste ? opts.onClearPostes(ctx.state, group, values.people) :
      group ? opts.onUpdateGroup(group.id, values.people) : opts.onAddGroup(ctx.state, values)));
    if (group && !values.postesChanged) return write(() => opts.onUpdateGroup(group.id, values.people));
    const source = ctx.postes.source;
    if (!source || !source.ok) { ctx.say(t('manage.groups.postes.notReady')); return null; }
    const answer = await opts.onSavePoste({ source, group, name: values.name, people: values.people, ids, follow });
    if (!answer) return null;
    ctx.say(answer.ok ? t('share.foot') : t('share.failed', { message: answer.message || '' }));
    if (answer.ok) { ctx.editing = null; await reload(); }
    return answer;
  };
}

// Ce que « Ajouter au groupe » rend au formulaire : les postes de l'arbre (ceux qu'il ne connaît pas restent), les services suivis, et les adresses des
// personnes (une adresse tapée qui n'est celle de personne dans l'arbre reste) ; rend l'ensemble des adresses voulues.
function applyPick({ tree, answer, postes, people, known, nodes, has }) {
  postes.setIds([...postes.ids().filter(id => !known.has(id)), ...answer.postes]);
  postes.setFollow([...postes.follow().filter(id => !nodes.has(id)), ...answer.follow]);
  const wanted = new Set(tree.people.filter(person => answer.people.includes(person.row)).map(person => person.email));
  for (const address of new Set(tree.people.map(person => person.email).filter(Boolean))) {
    if (wanted.has(address) && !has.has(address)) people.add(address);
    else if (!wanted.has(address) && has.has(address)) people.remove(address);
  }
  return wanted;
}

// Les niveaux de l'organigramme, ou la question « Régler l'organigramme… » quand il n'y en a pas (jamais une impasse) : rend la lecture des postes quand
// l'arbre est là, `null` sinon (la raison est dite, ou le réglage reste à faire).
async function orgSourceOf(ctx, t) {
  const source = ctx.postes.source || await ctx.readPostes();
  if (!source || !source.ok) { ctx.say(source ? source.why : t('an.pgrp.readFail')); return null; }
  if (source.org) return source;
  if (!source.orgFix) { ctx.say(t('orgpick.noLevels')); return null; }
  await ctx.fixPoste(source.orgFix);
  return ctx.postes.source && ctx.postes.source.org ? ctx.postes.source : null;
}

// Les postes et les adresses du formulaire : l'annuaire se lit une fois (au premier formulaire), il sert au champ « postes » et aux adresses de
// l'autocomplétion ; `ctx.readPostes(true)` le relit après le réglage que le bouton du champ a mené (« Choisir la colonne du poste… », « Créer un annuaire… »).
function postesGestures(ctx, opts) {
  const { t } = ctx;
  ctx.canPostes = Boolean(opts.onPosteSource);
  ctx.postes = { source: null, promise: null, field: null };
  ctx.addresses = { list: [], promise: null };
  ctx.readPostes = (force = false) => {
    if (ctx.postes.promise && !force) return ctx.postes.promise;
    if (ctx.postes.field) ctx.postes.field.wait();
    ctx.postes.promise = (async () => {
      let source;
      try { source = await opts.onPosteSource(); } catch (error) {
        console.error('GFS : les postes ne se lisent pas', error); source = { ok: false, why: t('an.pgrp.readFail') }; }
      ctx.postes.source = source;
      if (ctx.postes.field) ctx.postes.field.setSource(source);
      return source;
    })();
    return ctx.postes.promise;
  };
  // relu quoi qu'il arrive : le réglage a pu changer même si la fenêtre s'est fermée par Échap
  ctx.fixPoste = async fix => { await fix.run(); await ctx.readPostes(true); };
  // Le champ « postes » d'un formulaire (null : pas d'annuaire à lire dans ce contexte) ; les postes se lisent au premier formulaire.
  ctx.newPosteField = group => {
    if (!ctx.canPostes) return null;
    const field = posteField({ t, host: ctx.container, ids: group && group.poste ? group.poste.ids : [], follow: group && group.poste ? group.poste.follow ||
      [] : [],
      fix: ctx.fixPoste });
    ctx.postes.field = field;
    if (ctx.postes.source) field.setSource(ctx.postes.source); else void ctx.readPostes();
    return field;
  };
  // « Choisir dans l'organigramme… » (23/12) : la fenêtre part de ce que le formulaire a déjà (les postes du champ, les adresses de personnes de l'annuaire) et
  // le remplace à « Ajouter au groupe » : un poste ou une personne qu'on y décoche sort du champ ; une adresse tapée qui n'est celle de personne y reste.
  ctx.orgSource = () => orgSourceOf(ctx, t);
  ctx.orgPick = async (people, postes, { only = false } = {}) => {
    const source = await ctx.orgSource();
    if (!source) return;
    const tree = source.org;
    const known = new Set(tree.postes.map(poste => poste.id));
    const nodes = new Set(tree.nodes.map(node => node.id));
    const has = new Set(people.addresses());
    const answer = await openOrgPick({ container: ctx.container, inertTargets: opts.inertTargets, t, tree, only,
      picked: { postes: postes.ids().filter(id => known.has(id)), follow: postes.follow().filter(id => nodes.has(id)),
        people: tree.people.filter(person => person.email && has.has(person.email)).map(person => person.row) } });
    if (!answer) return;
    const wanted = applyPick({ tree, answer, postes, people, known, nodes, has });
    ctx.say(t(answer.follow.length ? 'orgpick.done.follow' : 'orgpick.done', { follow: answer.follow.length, postes: answer.postes.length,
      people: wanted.size }));
  };
  // « Voir les personnes » (23/12) : la liste propre de ce que le groupe prend aujourd'hui (une personne par ligne, recherche, filtre par origine, tri) ;
  // « Modifier la sélection… » rouvre le choix à cases. Sans niveaux, la question du bouton d'au-dessus (« Régler l'organigramme… »), puis la liste (jamais une
  // impasse).
  ctx.listPeople = async (people, postes) => {
    const source = await ctx.orgSource();
    if (!source) return;
    const rows = peopleOfGroup({ tree: source.org, ids: postes.ids(), follow: postes.follow(), addresses: people.addresses() });
    if (await openGroupPeople({ container: ctx.container, inertTargets: opts.inertTargets, t, rows }) === 'edit') await ctx.orgPick(people, postes);
  };
  ctx.loadAddresses = (force = false) => {
    if (ctx.addresses.promise && !force) return;
    ctx.addresses.promise = Promise.resolve(opts.onSuggestions ? opts.onSuggestions(ctx.state) : []).then(list => { ctx.addresses.list = list || []; },
      () => { ctx.addresses.list = []; });
  };
  // Ce que l'autocomplétion des adresses propose : les adresses connues, celles de la colonne choisie, celles des personnes de l'annuaire.
  ctx.addressSuggest = () => {
    ctx.loadAddresses();
    const items = () => {
      const fromDirectory = ctx.postes.source && ctx.postes.source.ok ? ctx.postes.source.addresses : [];
      return [...new Set([...ctx.addresses.list, ...fromDirectory])].map(address => ({ value: address, label: address, glyph: 'mail' }));
    };
    return { host: ctx.container, items };
  };
}
