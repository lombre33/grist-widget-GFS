// L'annuaire à l'écran (module Annuaire, demande du porteur du 25/11) : à gauche la hiérarchie, au milieu les personnes (liste, cartes de contact ou
// organigramme), à droite la fiche. Il se pose à la place de la liste des fichiers, dans le cadre de l'explorateur (23/12, js/shell/annuaire-place.js), ou en
// fenêtre par-dessus une autre : la rangée du haut reste en place, seuls les volets défilent ; Échap en sort, un clic à côté ne ferme rien. Il ne lit ni
// n'écrit rien : la lecture et la création sont à js/annuaire/annuaire-control.js, qui lui donne ce qu'il montre (`show`) et reçoit ce que la personne demande
// (changer d'annuaire, en créer un, le régler).

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { mountWindow, giveBackFocus, trapTab, LIST_SHOWN } from '../ui/modal.js';
import { keyStore } from '../shell/stored-choice.js';
import { findNode, peopleIn, filterPeople, optionsOf, fieldGenres } from './annuaire-model.js';
import { pathIds, nodeLevelLabel, listColumns } from './annuaire-items.js';
import { shownTree, nodeName, realId } from './annuaire-group-layer.js';
import { regroupNote } from './annuaire-group-note.js';
import { treeList, fiche, nodeFiche, columnHead, listedTexts, columnTexts } from './annuaire-panes.js';
import { nodePeople, NODE_PEOPLE } from './annuaire-node-people.js';
import { PEOPLE_MAX, orgSignature, orgData, orgModes, reducedTree } from './annuaire-org-data.js';
import { relationsOf, relationIndex, cardLines } from './annuaire-relations.js';
import { OrgView } from './annuaire-org-view.js';
import { orgFieldLabel } from './annuaire-org-card.js';
import { copyText } from './annuaire-copy.js';
import { FilterMenu, place } from './annuaire-filters.js';
import { sortPeople, nextSort, sortKeys, sortButton } from './annuaire-sort.js';
import { subButton, openSubMenu } from './annuaire-sub-menu.js';
import { MergePanel } from './annuaire-merge-panel.js';
import { OrgFull } from './annuaire-org-full.js';
import { checkButton, mineButton, viewButtons, mailButton, addButton, groupButton, footNodes, peopleToggle, sideCloser } from './annuaire-tools.js';
import { addBlock } from './annuaire-add.js';
import { insertFrom, reserveFrom } from './annuaire-link-tools.js';
import { listKeys, treeKeys, searchKeys, isCovered } from './annuaire-keys.js';
import { rowFactory, frameList, listNotes } from './annuaire-vitrine.js';
import { listDecor } from './annuaire-vitrine-head.js';
import { barLook } from './annuaire-look.js';
import { presenceState, mineState } from './annuaire-presence.js';
import { editBlock } from './annuaire-edit-rights.js';
import { PlanPane, planWhy } from './annuaire-plan-pane.js';
import { PlacesMap } from './annuaire-places-map.js';
import { ACTIONS } from './annuaire-actions.js';
import { windowRefs, windowFrame, paintPlace } from './annuaire-window-refs.js';
import { AVAILABLE_KEY, slotsIn } from './annuaire-occupation.js';
import { stampAvailability, placesExtra } from './annuaire-places.js';
import { wording, mailBlock } from './annuaire-kind.js';
import { ficheCtx } from './annuaire-fiche-ctx.js';
import { cardOffset, keepCardAt } from './annuaire-side-scroll.js';
import { stateNode, paintTag, paintConfig } from './annuaire-window-state.js';
import { FilterGestures } from './annuaire-window-filters.js';

const PEOPLE_KEY = 'gfs.annuaire.orgPeople'; // le choix « Personnes » de l'organigramme, retenu sur le navigateur (js/shell/stored-choice.js)

export class AnnuaireWindow {
  #o;
  #baseT; // la traduction de GFS : celle de la fenêtre dit « lieux » au lieu de « personnes » dans un annuaire des lieux (js/annuaire/annuaire-places.js)
  #root = null;
  #refs = null;
  #mounted = null;
  #org = null;
  #plan = new PlanPane(); // la vue « Plan » (js/annuaire/annuaire-plan-pane.js)
  #map = new PlacesMap(); // la vue « Carte » d'un annuaire des lieux (js/annuaire/annuaire-places-map.js)
  #show = { state: 'loading', annuaires: [], current: null, data: null, error: '' };
  #node = '';
  #query = '';
  #filters = {};
  #view = 'list';
  #mode = 'structures';
  #person = null; // le numéro de ligne de la personne dont la fiche est ouverte
  #cardAt = null; // la distance de sa carte au haut de la liste quand la fiche s'est ouverte (js/annuaire/annuaire-side-scroll.js)
  #struct = null; // l'identifiant du nœud dont la fiche est ouverte (l'organigramme des structures)
  #sideFor = ''; // de qui est la fiche du volet de droite (`p<ligne>` ou `n<nœud>`) : le volet remonte en haut quand elle change
  #open = new Set(['']);
  #menu; // le bouton « Filtres » et son panneau (js/annuaire/annuaire-filters.js)
  // le plein écran de l'organigramme (js/annuaire/annuaire-org-full.js)
  #full = new OrgFull({ root: () => this.#root, onChange: on => { if (this.#org) this.#org.setFull(on); },
    around: change => { if (this.#org) this.#org.resize(change); else change(); } });
  #merge; // le panneau « Annuaires affichés » de la vue fusionnée (js/annuaire/annuaire-merge-panel.js)
  #sort = null; // le tri de la liste et des cartes : { key, dir }, ou rien (l'ordre de l'annuaire : par nom ; js/annuaire/annuaire-sort.js)
  #note = '';
  #store;
  // Les gestes des filtres (js/annuaire/annuaire-window-filters.js) : la fenêtre garde les filtres choisis, ils lui donnent les nouveaux.
  #filterGestures = new FilterGestures({ menu: () => this.#menu, filters: () => this.#filters, refilter: filters => this.#refilter(filters),
    focus: (key, fallback) => this.#focus(key, fallback), show: () => this.#show, scope: () => this.#scope(),
      o: () => this.#o });
  get filterGestures() { return this.#filterGestures; }

  #orgPeople = false; // l'organigramme des structures dessine aussi les personnes (le bouton « Personnes »)

  // opts : { container, mount (facultatif : où l'annuaire se pose, js/shell/annuaire-place.js ; `mountWindow` sans lui ; l'aperçu d'un nouveau répertoire le
  //   pose sans rien retenir : js/annuaire/repertoire-preview.js),
  //   t, locale() (la langue des dates), inertTargets(), writeBlock() (ce qui empêche d'écrire : le texte, ou rien), onSwitch(),
  //   onGroup(niveau) (« Groupe » : un groupe du partage depuis ce niveau), onLevels(phrase) (la vue Organigramme sans niveau : « Régler l'organigramme… »),
  //   onConfigure(), onMergePick(ligne) -> Promise<faux si c'était le dernier annuaire
  //   coché> (la vue fusionnée),
  //   onNew(), onEdit(ligne) (la fenêtre « Modifier »), onAdd() (la fenêtre « Ajouter »), onPlan({ image(lieu, fichier | null), trace(lieu) }) (l'image d'un
  //   plan, le tracé de ses locaux), onCheck() (« À
  //   vérifier »), onMail(personnes, vue) (« Listes de diffusion » : voir `mailTool`),
  //   onPresence(ligne, apparaît) (« Ma
  //   présence »), onFilterMore(colonne, option) -> Promise<valeur ou null>, onSlot(créneau choisi ou null) -> Promise<{ from, to } ou null>, onSortPick(clés,
  //   tri), onClose() }
  constructor(opts) {
    this.#o = opts;
    this.#baseT = opts.t;
    this.#store = keyStore((opts.container && opts.container.ownerDocument && opts.container.ownerDocument.defaultView) || globalThis, PEOPLE_KEY);
    this.#orgPeople = this.#store.read() === '1';
    this.#menu = new FilterMenu({ host: () => this.#root, t: () => this.#o.t, locale: () => this.#o.locale() });
    this.#merge = new MergePanel({ host: () => this.#root, t: () => this.#o.t });
  }

  get isOpen() { return this.#root !== null; }
  // le niveau qu'on voit (le groupe « depuis ce niveau » part de lui ; celui de la hiérarchie, jamais un étage de groupe)
  get nodeId() { return realId(this.#node); }
  get element() { return this.#root; }

  // La fenêtre s'ouvre sur l'état de `show` (la lecture en cours, d'abord).
  open() {
    if (this.#root) return;
    this.#build();
    this.#mounted = (this.#o.mount || mountWindow)({ container: this.#o.container, root: this.#root, inertTargets: () => this.#o.inertTargets(),
      onKey: event => this.#keydown(event), onLeave: () => this.close() });
    this.#paint();
    this.#refs.search.focus({ preventScroll: true });
  }

  // Le bouton de sortie : « Retour à l'app » quand il y en a une derrière, sinon ce qui était dessous.
  back() {
    const exit = this.#mounted.back ? this.#mounted.back() : null;
    if (exit && exit.run) exit.run(); else this.close();
  }

  close() {
    if (!this.#root) return;
    this.#full.exit();
    this.#menu.close();
    this.#merge.close();
    const { opener, unmount } = this.#mounted;
    unmount();
    this.#root = null;
    this.#refs = null;
    this.#mounted = null;
    giveBackFocus(opener);
    this.#o.onClose();
  }

  // La langue de GFS a changé : une fenêtre ouverte réécrit ses textes, une fenêtre fermée prendra les nouveaux à son ouverture.
  relocalize({ t }) {
    this.#menu.close();
    this.#merge.close();
    this.#baseT = t;
    this.#words();
    if (this.#org) this.#org.relabel(this.#o.t);
    this.#paint();
  }

  #words() {
    const { t, data } = wording(this.#baseT, this.#show.data);
    this.#o = { ...this.#o, t };
    this.#show = { ...this.#show, data };
  }

  // Ce que la fenêtre montre : { state: 'loading' | 'none' | 'error' | 'ready', annuaires, current, data, error }. Un autre annuaire repart du haut de sa
  // hiérarchie.
  show(next) {
    const other = !this.#show.current || !next.current || this.#show.current.row !== next.current.row;
    this.#show = { ...this.#show, ...next };
    this.#words();
    if (other) this.#reset();
    if (this.#viewWhy(this.#view)) this.#view = 'list'; // le réglage vient d'éteindre la hiérarchie ou le plan
    this.#paint();
  }

  // Pourquoi une vue ne s'allume pas (grisée, jamais masquée : un clic le dit) : la clé du texte, ou '' quand elle s'allume.
  #viewWhy(id) {
    if (this.#show.state !== 'ready' || !this.#show.data) return '';
    if (id === 'org') return orgModes(this.#show.data, this.#mode, this.#o.t).possible ? '' : (this.#merged() ? 'an.merge.noOrg' : 'an.org.noHierarchy');
    if (id === 'map') return this.#show.data.places ? '' : 'an.pm.placesOnly'; // la vue n'est proposée que dans un annuaire des lieux
    return id === 'plan' ? planWhy(this.#show.data) : '';
  }

  #reset() {
    this.#node = '';
    this.#query = '';
    this.#filters = {};
    this.#sort = null;
    this.#person = null;
    this.#struct = null;
    this.#note = '';
    this.#open = new Set(['']);
    this.#plan.reset();
    this.#map.reset();
    this.#menu.close();
    if (this.#refs) this.#refs.search.value = '';
  }

  // ---------- le cadre ----------

  #build() {
    const t = (key, vars) => this.#o.t(key, vars);
    const refs = windowRefs();
    this.#org = new OrgView({ t, onPick: item => this.#orgPick(item), onMode: id => this.orgMode(id),
      onTool: (act, data) => { const handler = ACTIONS[act]; if (handler) handler(this, data); } });
    refs.main.append(refs.head, refs.list, this.#org.element, this.#plan.element, this.#map.element);
    refs.body.append(refs.state, refs.tree, refs.main, refs.side);
    this.#refs = refs;
    this.#root = h('div', { class: 'mod-scrim an-scrim' }, windowFrame(refs));
    refs.search.addEventListener('input', () => { this.#query = refs.search.value; this.#paintBody(); this.#paintFoot(); });
    this.#root.addEventListener('click', event => this.#click(event));
  }

  // ---------- ce qui se voit ----------

  #paint() {
    if (!this.#root) return;
    this.#paintHead();
    this.#paintBody();
    this.#paintFoot();
    const merged = this.#merged();
    if (merged) this.#merge.refresh(merged); else this.#merge.close();
  }

  // Ce que dit la vue fusionnée (js/annuaire/annuaire-merge-view.js), ou null quand la fenêtre montre un seul annuaire.
  #merged() {
    const { state, data } = this.#show;
    return state === 'ready' && data && data.merged ? data.merged : null;
  }

  #paintHead() {
    const t = this.#o.t;
    const { title, name, tag, search, views, config, tools, add } = this.#refs;
    const { current, data } = this.#show;
    const sub = this.#show.state === 'ready' && data && data.sub ? data.sub : null; // la copie verrouillée d'un sous-annuaire (js/annuaire/annuaire-sub.js)
    paintTag(tag, sub, t);
    title.textContent = t('an.title');
    name.replaceChildren(h('span', { class: 'an-name-t' }, current ? current.name : t('an.none.name')), icon('chev-down'));
    name.title = this.#merged() ? t('an.merge.menu') : t('an.switch');
    name.setAttribute('aria-label', name.title);
    search.placeholder = t('an.search');
    search.setAttribute('aria-label', t('an.searchLabel'));
    views.setAttribute('aria-label', t('an.views'));
    views.replaceChildren(...viewButtons(this.#view, id => this.#viewWhy(id), t)); // grisé, jamais masqué : un clic dit comment l'allumer
    tools.replaceChildren(...(this.#show.state === 'ready' && data ? [mineButton(mineState(data), t), checkButton(data.checks, t),
      sub ? subButton(t) : null].filter(Boolean) : []));
    const merged = this.#merged();
    paintConfig(config, merged, t);
    name.setAttribute('aria-haspopup', merged ? 'true' : 'dialog');
    add.replaceChildren(...(this.#show.state === 'ready' && data ? [addButton(this.#addBlock(), t)] : []));
    paintPlace(this.#root, this.#refs, this.#mounted, t);
  }

  // Les personnes que le volet du milieu montre : toute la liste quand on cherche, sinon le nœud choisi et ce qui est dessous ; puis la recherche et les
  // filtres.
  // Les personnes de tout l'annuaire qui passent la recherche et les filtres (l'organigramme, lui, ne se limite pas à un nœud).
  #matching() {
    return filterPeople(this.#show.data.people, { query: this.#query, filters: this.#filters });
  }

  #scope() {
    const { data } = this.#show;
    const tree = shownTree(data);
    const node = findNode(tree, this.#node) || tree;
    const base = this.#query.trim() ? data.people : peopleIn(node);
    return { node, base, found: filterPeople(base, { query: this.#query, filters: this.#filters }) };
  }

  #paintBody() {
    const { state, data } = this.#show;
    const refs = this.#refs;
    const ready = state === 'ready' && data;
    refs.state.hidden = Boolean(ready);
    refs.tree.hidden = !ready || this.#wide() || data.config.levels.length === 0;
    refs.main.hidden = !ready;
    refs.side.hidden = !ready || (this.#person === null && this.#struct === null);
    // `tree` : sans hiérarchie (un annuaire des lieux n'a pas de niveau), la liste prend la place de la colonne vide ; `layout` : « Cartes larges », la fiche
    //   prend la place de la liste (css/annuaire-look.css)
    Object.assign(refs.body.dataset, { side: String(!refs.side.hidden), view: this.#view, layout: ready ? data.config.look.layout : 'side',
      tree: String(!refs.tree.hidden) });
    if (!ready) { this.#paintState(); return; }
    stampAvailability(data, Date.now() / 1000, slotsIn(this.#filters[AVAILABLE_KEY])); // la disponibilité des salles, d'après l'heure qu'il est
    this.#paintTree();
    this.#paintMain();
    this.#paintSide();
  }

  // Ce que la fenêtre dit quand elle n'a rien à montrer (js/annuaire/annuaire-window-state.js).
  #paintState() {
    this.#refs.state.replaceChildren(stateNode(this.#show, this.#o.t));
  }

  #paintTree() {
    const { data } = this.#show;
    const levels = data.config.levels;
    this.#refs.tree.setAttribute('aria-label', this.#o.t('an.tree.label'));
    this.#refs.tree.replaceChildren(...[regroupNote(data, this.#o.t), treeList(shownTree(data),
      { t: this.#o.t, selected: this.#node, open: this.#open, levels })]
      .filter(Boolean));
  }

  #paintMain() {
    const { crumb, list, main } = this.#refs;
    const org = this.#view === 'org';
    const plan = this.#view === 'plan';
    crumb.hidden = this.#wide();
    list.hidden = this.#wide();
    this.#org.element.hidden = !org;
    this.#plan.element.hidden = !plan;
    this.#map.element.hidden = this.#view !== 'map';
    if (this.#view !== 'map') this.#map.reset(); // la carte n'est plus montrée : son cadre est retiré
    main.dataset.view = this.#view;
    if (org) { this.#paintOrg(); return; }
    if (plan || this.#view === 'map') { this.#paintPlan(); return; }
    this.#paintList();
  }

  // La vue « Plan » (ou « Carte » d'un annuaire des lieux) : les personnes que l'annuaire montre (la recherche et les filtres les ont réduites) et les mêmes
  // outils que l'organigramme (« Filtres », « Écrire »).
  #paintPlan() {
    const t = this.#o.t;
    const { data } = this.#show;
    const people = this.#matching();
    const model = this.#filterModel(data.people);
    const pane = this.#view === 'map' ? this.#map : this.#plan;
    pane.tools.replaceChildren(this.#menu.button(model, this.#filters), mailButton(this.#mailState(people), t));
    place(pane.filters, this.#menu.bar(model, this.#filters));
    pane.paint({ t, data, people, selected: this.#person, send: { ...this.#o.onPlan,
      go: id => (this.#view === 'map' ? this.openPlace(id) : this.goPlace(id)) } });
  }

  // Les filtres de ce que `base` contient (les mêmes dans la liste, les cartes et l'organigramme : retour du porteur, 25/11) : ce qu'on peut cocher, et combien
  // de cases le sont.
  #filterModel(base) {
    const { current, data } = this.#show;
    const options = optionsOf(base, data, current.table, this.#o.t, this.#filters[AVAILABLE_KEY]);
    const active = Object.values(this.#filters).reduce((sum, set) => sum + (set ? set.size : 0), 0);
    return { options, active, mode: data.config.filterMode, ...barLook(data.config) };
  }

  #paintList() {
    const t = this.#o.t;
    const { current, data } = this.#show;
    const { node, base, found } = this.#scope();
    const levels = data.config.levels;
    const searching = this.#query.trim() !== '';
    const level = searching ? '' : nodeLevelLabel(node, levels, t);
    const model = this.#filterModel(base);
    this.#refs.crumb.replaceChildren(...[h('h3', null, searching ? t('an.results') : nodeName(node, t)), level ? h('span', { class: 'an-pill' }, level) : null,
      h('span', { class: 'an-count' }, t('an.count', { n: found.length })), sortButton(this.#sort, sortKeys(data.config, t), t),
      this.#menu.button(model, this.#filters), mailButton(this.#mailState(found), t),
      groupButton(this.#show.data, this.#o.writeBlock ? this.#o.writeBlock() : null, t)].filter(Boolean));
    place(this.#refs.fbar, this.#menu.bar(model, this.#filters));
    const ctx = { t, locale: this.#o.locale() };
    const rows = sortPeople(found, this.#sort, this.#o.locale()).slice(0, LIST_SHOWN);
    const cards = this.#view === 'cards';
    const columns = cards ? [] : listColumns(data.config, t);
    const genres = fieldGenres(data.config, current.table, data.schema);
    const extraOf = placesExtra(data, listedTexts(data.config, genres, ctx, columns), t, ctx.locale, slotsIn(this.#filters[AVAILABLE_KEY])[0] || null);
    const cellsOf = columnTexts(columns, genres, ctx);
    const at = Math.max(0, rows.findIndex(person => person.row === this.#person));
    const { list } = this.#refs;
    const make = rowFactory(cards, { t, locale: ctx.locale, config: data.config, genres, filters: this.#filters });
    const decor = listDecor({ cards, config: data.config, data, t, count: found.length, filters: this.#filters });
    frameList(list, { cards, config: data.config, columns, places: data.places });
    list.replaceChildren(...(columns.length ? [columnHead(columns, t, this.#sort)] : []), ...decor.head,
      ...rows.map((person, i) => make(person,
      { selected: person.row === this.#person, tabStop: i === at, extra: extraOf(person), cells: columns.length ? cellsOf(person) : null,
      masked: data.masked.has(person.row), t })),
    ...listNotes({ shown: rows.length, found: found.length, people: data.people.length, nobody: !searching && node.level >= 0 && node.count === 0, t }),
    ...decor.tail);
  }

  #orgSignature() { return orgSignature(this.#query, this.#filters); }

  // Les outils que la barre de l'organigramme reçoit : « Filtres » (les mêmes que la liste), et « Personnes » quand c'est celui des structures.
  #paintOrgTools(model, mode, found) {
    const t = this.#o.t;
    const people = peopleToggle({ t, mode, found, max: PEOPLE_MAX, drawn: this.#orgPeople });
    this.#org.tools.replaceChildren(...[this.#menu.button(model, this.#filters), people,
      mailButton(this.#mailState(this.#matching()), t)].filter(Boolean));
    place(this.#org.filters, this.#menu.bar(model, this.#filters));
  }

  // L'organigramme : celui des structures (l'arbre des niveaux), ou celui des responsables quand l'annuaire dit qui est le responsable de chacun. Il montre
  // toujours tout l'annuaire (pas un nœud), réduit par la recherche et les filtres (les mêmes que la liste) ; déplié jusqu'au niveau le plus bas.
  #paintOrg() {
    const t = this.#o.t;
    const { current, data } = this.#show;
    const { mode, modes } = orgModes(data, this.#mode, t);
    const relations = relationsOf(data.config, t);
    const index = relationIndex(data.people, relations);
    const model = this.#filterModel(data.people);
    const { roots, lift, found, withPeople, signature, links, groups, shows } = orgData(
      { mode, data, query: this.#query, filters: this.#filters, wantPeople: this.#orgPeople,
      linesOf: person => cardLines(person, relations, index), relations, index, t });
    const person = this.#person === null ? '' : `p${this.#person}`;
    const selected = mode === 'managers' || (shows && person) ? person : this.#structId();
    this.#paintOrgTools(model, mode, found.length);
    this.#org.show(roots, { key: `${current.row}:${mode}`, expand: `${signature}|${withPeople}|${lift}`, selected, mode, lift,
      look: (data.config.look || {}).org, fieldLabel: orgFieldLabel(data.config), groups, links,
      empty: data.people.length ? t('an.list.none') : '', modes });
  }

  // L'identifiant de la carte de la structure dont la fiche est ouverte (« root » pour la racine), ou rien.
  #structId() { return this.#struct === null ? '' : (this.#struct || 'root'); }

  #paintSide() {
    const { current, data } = this.#show;
    const t = this.#o.t;
    const ctx = ficheCtx(data, current, { t, locale: this.#o.locale(), writeBlock: this.#writeBlock(), editBlock: person => this.#editBlock(person),
      guide: Boolean(this.#o.onGuide), presence: person => this.#presenceOf(person) });
    const person = this.#person === null ? null : data.people.find(each => each.row === this.#person);
    // la fiche d'une carte de l'organigramme parle des mêmes personnes que la carte
    const tree = this.#view === 'org' ? reducedTree(data, this.#matching(), this.#orgSignature()) : shownTree(data);
    const node = this.#struct === null ? null : findNode(tree, this.#struct) || findNode(shownTree(data), this.#struct);
    const body = person ? fiche(person, ctx) : (node ? nodeFiche(node, ctx, nodePeople(node, ctx)) : null);
    const closer = sideCloser(t);
    this.#refs.side.replaceChildren(...(body ? [closer, body] : []));
    // la fiche d'une autre personne ou d'une autre structure s'ouvre en haut du volet, pas là où la liste de la précédente avait défilé (la même fiche
    // redessinée garde sa place)
    const subject = person ? `p${person.row}` : (node ? `n${node.id}` : '');
    if (subject !== this.#sideFor) { this.#sideFor = subject; this.#refs.side.scrollTop = 0; }
  }

  // La ligne du bas : une phrase (la fiche enregistrée, pourquoi un bouton est grisé), ou combien de personnes passent la recherche et les filtres et, quand
  // des valeurs sont choisies, lesquelles, avec le moyen de les retirer d'un clic (« 10 sur 16 personnes · Titulaire, Siège · Réinitialiser » : la maquette du
  // porteur). Elle ne se voit que si elle ajoute quelque chose au nombre déjà écrit au-dessus de la liste (`data-quiet` ; un lecteur d'écran la lit toujours).
  #paintFoot() {
    const t = this.#o.t;
    const { state, data } = this.#show;
    const note = this.#refs.note;
    const ready = state === 'ready' && data;
    note.dataset.quiet = String(!this.#note);
    if (this.#note || !ready) { note.textContent = this.#note; return; }
    const wide = this.#wide();
    const total = data.people.length;
    const found = wide ? this.#matching().length : this.#scope().found.length;
    const chosen = this.#menu.summary(this.#filterModel(data.people), this.#filters);
    const merged = this.#merged();
    note.dataset.quiet = String(!chosen && !data.sub && !merged && (!wide || found === total));
    note.replaceChildren(...footNodes({ t, locale: this.#o.locale(), total, found, sub: data.sub, merged, chosen }));
  }

  // ---------- les gestes ----------

  #click(event) {
    const button = event.target.closest('[data-act]');
    if (!button || !this.#root.contains(button) || this.#org.element.contains(button)) return;
    const handler = ACTIONS[button.dataset.act];
    if (handler) handler(this, button.dataset, button);
  }

  // Les clics de l'organigramme : une carte de structure ouvre la fiche de la structure, une carte de personne celle de la personne.
  #orgPick(item) {
    if (!item) return;
    this.#note = '';
    if (item.pick.node !== undefined) { this.#struct = item.pick.node; this.#person = null; } else { this.#person = item.pick.person; this.#struct = null; }
    this.#paintBody();
    this.#paintFoot();
    this.#focus(`oc:${item.id}`, 'side-x');
  }

  // Le mode de l'organigramme (aussi appelé quand les niveaux viennent d'être posés par « Régler l'organigramme… » : la vue par structures s'ouvre).
  orgMode(id) {
    const { data } = this.#show;
    if (id === 'managers' && !data.config.manager) { this.#say(this.#o.t('an.org.noManager')); return; }
    // la phrase propose « Régler l'organigramme… »
    if (id === 'structures' && !data.config.levels.length) { this.callout('onLevels', this.#o.t('an.org.noLevels')); return; }
    this.#note = '';
    this.#mode = id;
    this.#person = null;
    this.#struct = null;
    this.#paintBody();
    this.#paintFoot();
  }

  #say(text) {
    this.#note = text;
    this.#paintFoot();
  }

  // Une phrase dans le pied (la fiche qu'on vient d'enregistrer) ; elle s'efface au geste suivant.
  say(text) { if (this.#root) this.#say(text); }


  // Choisit un nœud de la hiérarchie : lui et tout ce qui le porte se déplient, pour qu'il se voie.
  // Un geste que le contrôle fait (changer d'annuaire, en créer un, le régler).
  callout(name, arg) { this.#o[name](arg); }

  // Ce qui empêche d'écrire une fiche : une copie ne s'y modifie pas (la fiche se modifie dans l'annuaire d'origine), sinon ce que dit le document.
  #writeBlock() {
    const { data } = this.#show;
    if (data && data.merged) return this.#o.t('an.merge.noEdit');
    return data && data.sub ? this.#o.t('an.sub.noEdit') : (this.#o.writeBlock ? this.#o.writeBlock() : null);
  }

  // Ce qui empêche d'ajouter des personnes : le texte, ou rien (voir `addBlock`).
  #addBlock() { return addBlock(this.#show.data, this.#o.writeBlock ? this.#o.writeBlock() : null, this.#o.t); }

  // Ce qui empêche de modifier cette fiche : le texte, ou rien (voir `editBlock`).
  #editBlock(person) { return editBlock(person, this.#show.data, this.#writeBlock(), this.#o.t, this.#o.locale()); }

  // Le menu du sous-annuaire (actualiser, partager, supprimer), sous le cadenas de la barre.
  subTool() {
    const { data } = this.#show;
    const anchor = this.#refs.tools.querySelector('[data-act="sub"]');
    if (data && data.sub && anchor) openSubMenu({ anchor, host: this.#root, t: this.#o.t, locale: this.#o.locale(), state: data.sub,
      run: key => this.callout('onSub', key) });
  }

  // Le nom de l'annuaire, en haut : la liste des annuaires du document, ou, dans la vue fusionnée, le panneau « Annuaires affichés ».
  nameClick() {
    const merged = this.#merged();
    if (!merged) { this.callout('onSwitch'); return; }
    this.#merge.toggle(this.#refs.name, merged);
  }

  // Le bouton de réglage : celui d'un seul annuaire ; dans la vue fusionnée, le pied dit pourquoi il ne s'allume pas.
  configureClick() {
    if (this.#merged()) { this.#say(this.#o.t('an.merge.noConfig')); return; }
    this.callout('onConfigure');
  }

  // Une case du panneau « Annuaires affichés » : le contrôle relit la vue ; le dernier annuaire coché ne se décoche pas.
  async mergePick(row) {
    if (!(await this.#o.onMergePick(row))) this.#say(this.#o.t('an.merge.atLeast'));
  }

  // « Un seul annuaire… » : le panneau se ferme et la liste des annuaires s'ouvre.
  mergeOne() {
    this.#merge.close();
    this.callout('onSwitch');
  }

  // Le bouton « Modifier » de la fiche : grisé quand le document ne s'écrit pas (le pied dit pourquoi), sinon la fenêtre « Modifier » (le contrôle l'ouvre).
  editPerson(row) {
    const person = this.#show.data && this.#show.data.people.find(each => each.row === row);
    const blocked = person ? this.#editBlock(person) : this.#writeBlock();
    if (blocked) { this.#say(blocked); return; }
    void this.#o.onEdit(row);
  }

  // « Insérer dans… » et « Réserver » (js/annuaire/annuaire-link-tools.js) : une app s'ouvre avec la personne, ou avec la salle et le créneau.
  insertTool(row, anchor) { insertFrom(this.#linkEnv(), row, anchor); }
  reserveTool(row, anchor) { reserveFrom(this.#linkEnv(), row, anchor); }
  #linkEnv() { return { show: this.#show, root: this.#root, o: this.#o, say: text => this.#say(text), filters: this.#filters }; }

  // Ce que « Écrire » sait des personnes affichées : combien.
  #mailState(people) { return { count: people.length, why: mailBlock(this.#show.data, this.#o.t) }; }

  // La ligne « Apparaître dans l'annuaire » d'une fiche : rien quand l'option « Ma présence » est éteinte.
  #presenceOf(person) { return presenceState(this.#show.data, person, this.#o.writeBlock ? this.#o.writeBlock() : null); }

  // L'interrupteur de la fiche : la personne (ou l'administrateur) choisit d'apparaître ou non ; le contrôle écrit, la fenêtre le dit dans le pied.
  togglePresence(row) {
    const person = this.#show.data.people.find(each => each.row === row);
    const state = person ? this.#presenceOf(person) : null;
    if (!state) return;
    if (state.blocked || !state.can) { this.#say(state.blocked || this.#o.t('an.pres.noRight')); return; }
    void this.#o.onPresence(row, !state.on);
  }

  // La pastille « À vérifier » : réservée aux administrateurs (grisée, avec sa raison, pour les autres) ; sans contrôle allumé, le pied dit où les allumer.
  checkTool() {
    const { checks, admin } = this.#show.data;
    if (checks.sub || checks.merged) { this.#say(this.#o.t(checks.merged ? 'an.check.merged' : 'an.check.sub')); return; }
    if (!admin) { this.#say(this.#o.t('an.check.admin')); return; }
    if (!checks.on) { this.#say(this.#o.t('an.check.off')); return; }
    void this.#o.onCheck();
  }

  // Le bouton « Écrire » : « Listes de diffusion », sur les personnes affichées (celles du nœud, de la recherche et des filtres ; dans l'organigramme, tout
  // l'annuaire filtré). `view` : ce que « Enregistrer comme liste » garde, la structure vue et les filtres (jamais la recherche tapée : une recherche regarde
  // tout l'annuaire, la liste commence alors à la racine).
  mailTool() {
    if (this.#mailState([]).why) { this.#say(this.#mailState([]).why); return; } // un annuaire des lieux : rien à écrire
    const people = this.#wide() ? this.#matching() : this.#scope().found;
    const whole = this.#wide() || this.#query.trim() !== '';
    void this.#o.onMail(people, { node: whole ? '' : this.#scope().node.id, filters: this.#filters });
  }

  // « Ma fiche » : la fiche de la personne qui lit s'ouvre ; sinon la phrase dit pourquoi, et le clavier va à la recherche (un nom se cherche).
  mineClick() {
    const mine = mineState(this.#show.data);
    if (mine.row !== undefined) { this.showPerson(mine.row); return; }
    this.#say(this.#o.t(mine.why, { email: mine.email || '' }));
    this.#refs.search.focus();
  }

  // Une fiche qu'un autre écran demande (le bouton « Ouvrir la fiche » de « À vérifier ») : la fiche s'ouvre sur la liste, la recherche et le nœud remis à
  // zéro.
  showPerson(row) {
    this.#menu.close();
    this.#query = '';
    this.#refs.search.value = '';
    this.#node = '';
    this.#struct = null;
    this.#person = row;
    this.#cardAt = null;
    this.#note = '';
    if (this.#view === 'org') this.#view = 'list';
    this.#paint();
    this.#focus(`pe:${row}`, 'side-x');
  }

  pickNode(id) {
    this.#node = id;
    this.#query = '';
    this.#refs.search.value = '';
    this.#note = '';
    for (const each of pathIds(id)) this.#open.add(each);
    this.#paintBody();
    this.#paintFoot();
  }

  toggleNode(id) {
    if (!this.#open.delete(id)) this.#open.add(id);
    this.#paintTree();
    this.#focus(`tn:${id}`);
  }

  // Les vues qui montrent tout l'annuaire (réduit par la recherche et les filtres), pas un nœud de la hiérarchie : l'organigramme et le plan.
  #wide() { return this.#view === 'org' || this.#view === 'plan' || this.#view === 'map'; }

  setView(view) {
    const why = this.#viewWhy(view);
    if (why) { this.#say(this.#o.t(why)); return; }
    this.#menu.close();
    if (view !== 'org') this.#full.exit();
    this.#view = view;
    this.#note = '';
    this.#paint();
    this.#focus(`v:${view}`);
  }

  // Le plein écran de l'organigramme (js/annuaire/annuaire-org-full.js) : le bouton de la barre de l'organigramme.
  toggleFull() { this.#full.toggle(); }

  // Le plan descend ou remonte : le lieu choisi (0 : tous les lieux) ; le clavier revient au fil d'Ariane, qui dit où l'on est.
  goPlace(id) {
    if (!this.#plan.go(this.#show.data.plan, id)) return;
    this.#note = '';
    this.#paintBody();
    this.#paintFoot();
    this.#focus(`plan-at:${id}`, 'search');
  }

  // Un repère de la carte : la fiche du lieu s'ouvre (et reste ouverte si elle l'était déjà).
  openPlace(id) { if (this.#person !== id) this.pickPerson(id); }

  // « Voir sur le plan » (la section « Lieu » de la fiche) : le plan s'ouvre sur l'étage du bureau, le bureau repéré ; la fiche reste ouverte.
  showOnPlan(row) {
    const at = this.#plan.reveal(this.#show.data && this.#show.data.plan, row);
    if (!at) return;
    this.#menu.close();
    this.#view = 'plan';
    this.#note = '';
    this.#paint();
    this.#focus(`pl:${at.id}`, `plan-at:${at.parent}`);
  }

  pickPerson(row) {
    const key = `pe:${row}`;
    const closing = this.#person === row;
    const offset = closing ? this.#cardAt : cardOffset(this.#refs.list, key);
    this.#cardAt = closing ? null : offset;
    this.#person = closing ? null : row;
    this.#struct = null;
    this.#note = '';
    this.#paintBody();
    keepCardAt(this.#refs.list, key, offset);
    this.#focus(key, 'side-x');
  }

  // Un clic sur le titre d'une colonne : croissant, décroissant, puis plus de tri.
  sortBy(key) {
    this.#sort = nextSort(this.#sort, key);
    this.#paintBody();
    this.#focus(`sort:${key}`, 'search');
  }

  // Le bouton « Trier » : la liste des colonnes (js/ui/pick-window.js, ouverte par le contrôle) ; Entrée trie en croissant, le second geste en décroissant.
  pickSort() {
    const { data } = this.#show;
    void this.#o.onSortPick(sortKeys(data.config, this.#o.t), this.#sort).then(result => {
      if (result === null) return;
      this.#sort = result.value === '__none' ? null : { key: result.value, dir: result.alt ? 'desc' : 'asc' };
      this.#paintBody();
      this.#focus('sort-pick', 'search');
    });
  }

  // Le bouton « Personnes » de l'organigramme : dessiner ou non les personnes sous leur structure, sans clic de plus ; le choix est retenu sur le navigateur.
  // Au-delà de PEOPLE_MAX personnes, le bouton dit pourquoi il ne peut pas.
  toggleOrgPeople() {
    const found = this.#matching().length;
    if (found > PEOPLE_MAX) { this.#say(this.#o.t('an.org.peopleMany', { n: found })); return; }
    this.#orgPeople = !this.#orgPeople;
    this.#store.write(this.#orgPeople ? '1' : '0');
    this.#note = '';
    this.#paintBody();
    this.#paintFoot();
    this.#focus('org-people');
  }

  // De nouveaux filtres : la liste et la ligne du bas se redessinent ; le dernier message laisse la place aux valeurs choisies et à « Réinitialiser ».
  #refilter(filters) {
    this.#filters = filters;
    this.#note = '';
    this.#paintBody();
    this.#paintFoot();
  }

  async copy(value) {
    const t = this.#o.t;
    this.#say(await copyText(value, this.#root.ownerDocument) ? t('an.copied', { what: value }) : t('an.copyFailed'));
  }

  // La fiche se ferme : le clavier revient à la ligne ou à la carte qu'elle montrait (la recherche si elle n'est plus là).
  closeSide() {
    const row = this.#person;
    const back = row !== null ? (this.#view === 'org' ? `oc:p${row}` : `pe:${row}`) : (this.#struct !== null ? `oc:${this.#struct || 'root'}` : '');
    this.#person = null;
    this.#struct = null;
    this.#paintBody();
    this.#paintFoot();
    keepCardAt(this.#refs.list, back, this.#cardAt);
    this.#cardAt = null;
    this.#focus(back, 'search');
  }

  // Le clavier rendu à l'élément de clé `key` après un redessin ; `fallback` quand il n'est plus à l'écran (la fiche qui prend toute la place cache la liste).
  #focus(key, fallback = '') {
    const shown = [...this.#root.querySelectorAll('[data-fk]')].filter(node => node.getClientRects().length > 0);
    const target = shown.find(node => node.dataset.fk === key) || shown.find(node => node.dataset.fk === fallback);
    if (target) target.focus({ preventScroll: true });
  }

  // ---------- le clavier ----------

  #keydown(event) {
    if (isCovered(this.#root) || this.#root.closest('[inert]')) return; // une fenêtre est ouverte au-dessus : le clavier est à elle
    const doc = this.#root.ownerDocument;
    if (doc.activeElement && doc.activeElement.closest('[data-popover], .menu')) return; // un panneau (filtres) ou un menu garde Échap et Tab
    if (event.key === 'Escape') { this.#escape(event); return; }
    if (event.key === 'Tab') { this.#tab(event); return; }
    const active = doc.activeElement;
    if (!active || !active.closest) return;
    if (active.closest('.an-tn')) treeKeys(event, active, { tree: this.#refs.tree, root: shownTree(this.#show.data), open: this.#open,
      toggle: id => this.toggleNode(id) });
    else if (active.closest('.an-list')) listKeys(event, active, { list: this.#refs.list, view: this.#view, search: this.#refs.search });
    else if (active.closest(NODE_PEOPLE)) listKeys(event, active, { list: this.#refs.side, view: 'list', search: this.#refs.side.querySelector('.an-side-x') });
    else if (active === this.#refs.search) searchKeys(event, this.#refs.list);
  }

  // Échap : sort d'abord du plein écran, puis range le panneau des filtres quand il est ouvert (le clavier revient à son bouton), sinon ferme la fenêtre.
  #escape(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (this.#full.on) { this.#full.exit(); return; }
    if (this.#merge.isOpen) { this.#merge.close(); this.#focus('switch', 'search'); return; }
    if (!this.#menu.isOpen) {
      // sur le plan, Échap remonte d'un cran avant de fermer
      if (this.#view === 'plan' && !this.#plan.atTop) this.goPlace(this.#plan.parent(this.#show.data.plan));
      else this.close();
      return;
    }
    this.#menu.close();
    this.#focus('filters', 'search');
  }

  // Dans le cadre de l'explorateur, Tab passe aussi par la barre des modules ; en fenêtre, il y tourne.
  #tab(event) { if (!this.#mounted.framed) trapTab(event, this.#root, this.#refs.search); }
}
