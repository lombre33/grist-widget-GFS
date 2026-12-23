// Le texte tapé ne se perd jamais à la sortie d'une fenêtre (règle absolue du porteur, 03/12 ; audit du 15/12, défaut n° 1 : Échap fermait « Nouvel annuaire », « Modifier » une fiche et « Nouveau groupe » (Gérer les
// partages) sans rien demander, et le texte tapé partait avec). Chaque fenêtre est ouverte, on y tape, puis on en sort à la vraie touche et à la vraie souris : la question « Abandonner la saisie ? » doit venir (js/ui/leave-guard.js),
// le clavier y est sur « Continuer la saisie » (un Entrée distrait ne perd rien), Échap la referme sans rien perdre, et seul « Abandonner » laisse partir le texte. Sans texte tapé, la fenêtre se ferme sans question
// (test/sorties-firefox.mjs le mesure pour chaque fenêtre ; ici, une fois par fenêtre, pour que les deux essais ne se contredisent pas). Les fenêtres sont les vraies, sur les pages d'essai de test/pages/explorateur.js
// et de test/pages/annuaire.js.
import { createI18n } from '../js/i18n/i18n.js';
import { delay, centerOfName } from './corbeille-firefox.mjs';
import { centerOfMenuItem } from './copier-firefox.mjs';

// ---------- ce qui s'exécute dans la page ----------

// Les fenêtres ouvertes : leur nombre et le titre de celle du dessus (null quand il n'y en a plus).
function windows() {
  const all = [...document.querySelectorAll('.mod-scrim')];
  const top = all[all.length - 1];
  const heading = top ? top.querySelector('h2') : null;
  return { count: all.length, title: heading ? heading.textContent.trim() : null };
}

// Le centre, à l'écran, d'un élément de la fenêtre du dessus ; null quand il manque ou n'est pas visible.
function centerOf(selector) {
  const all = [...document.querySelectorAll('.mod-scrim')];
  const node = (all.length ? all[all.length - 1] : document).querySelector(selector);
  if (!node || !node.getClientRects().length) return null;
  node.scrollIntoView({ block: 'nearest' });
  const box = node.getBoundingClientRect();
  return [box.left + box.width / 2, box.top + box.height / 2];
}

// Ce que dit le champ du repère `fk` dans la fenêtre du dessous (celle où l'on tape), et qui a le clavier.
const valueOf = fk => { const node = document.querySelector(`[data-fk="${fk}"]`); return node ? node.value : null; };
const focused = () => (document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.fk || null : null);

// ---------- la conduite ----------

class Run {
  #page;
  #tag;
  #found;
  #t;

  constructor(page, tag, found, language) { this.#page = page; this.#tag = tag; this.#found = found; this.#t = createI18n(language).t; }

  get page() { return this.#page; }

  get t() { return this.#t; }

  note(name, text) { this.#found.push({ kind: 'saisie et Échap', text: `${this.#tag}, ${name} : ${text}` }); }

  windows() { return this.#page.run(windows); }

  focused() { return this.#page.run(focused); }

  value(fk) { return this.#page.run(valueOf, fk); }

  async click(selector) {
    const at = await this.#page.run(centerOf, selector);
    if (!at) return false;
    await this.#page.click(...at);
    await delay(150);
    return true;
  }

  // Attend (au plus `wait` ms) qu'il y ait `count` fenêtres ; rend l'état trouvé.
  async count(count, wait = 1500) {
    const started = Date.now();
    for (;;) {
      const state = await this.windows();
      if (state.count === count || Date.now() - started > wait) return state;
      await delay(60);
    }
  }

  // Ferme tout par Échap ; ce qui reste (une sortie cassée) est retiré de force : l'essai suivant repart d'une page propre.
  async clear() {
    for (let at = 0; at < 6; at++) {
      if (!(await this.windows()).count) return;
      await this.#page.press('Escape');
      await delay(150);
    }
    await this.#page.run(() => { document.querySelectorAll('.mod-scrim').forEach(scrim => scrim.remove()); });
  }
}

const TYPED = 'Essai';

// Le clavier dans le champ : il y est dès l'ouverture pour la plupart des fenêtres ; sinon (« Types et champs » ouvre sur « Terminé »), un clic de souris l'y met.
async function reach(run, field) {
  if (await run.focused() === field) return true;
  return run.click(`[data-fk="${field}"]`);
}

// Une fenêtre : `open()` l'ouvre, `field` est le repère du champ où l'on tape (il a déjà le clavier à l'ouverture), `exit` le bouton qui la quitte, `after` ce que le bouton « Abandonner » doit donner : 'ferme' (une fenêtre de
// moins) ou 'revient' (la même fenêtre sans le formulaire : son titre ne change pas, le champ disparaît) ; `byEscape` : la même chose pour Échap puis « Abandonner ».
async function sweep(run, { name, open, field: given, exit, fresh, after = 'ferme', byEscape = 'ferme', keys = TYPED.split(''), moved = value => value.includes(TYPED) }) {
  const { t } = run;
  let field = given; // `open()` peut rendre le repère du champ quand il ne se connaît qu'à l'ouverture (un groupe qu'on vient d'ajouter)
  const check = (ok, text) => { if (!ok) run.note(name, text); return ok; };
  await fresh();
  try { const made = await open(); if (typeof made === 'string') field = made; } catch (error) { run.note(name, `la fenêtre ne s'ouvre pas (${String(error.message).slice(0, 120)})`); return; }
  await delay(200);
  const opened = await run.windows();
  if (!check(opened.count > 0, 'la fenêtre ne s\'ouvre pas')) return;
  if (!check(await reach(run, field), `le champ « ${field} » manque ou ne prend pas le clavier (il est sur « ${await run.focused()} »)`)) return;
  const before = await run.value(field);
  await run.page.press(...keys);
  await delay(150);
  const typed = await run.value(field);
  if (!check(typeof typed === 'string' && moved(typed, before), `le texte tapé n'arrive pas dans « ${field} » (« ${typed} »)`)) return;

  // 1. Échap : la fenêtre reste, la question vient, le clavier est sur « Continuer la saisie » (le bouton qui ne perd rien).
  await run.page.press('Escape');
  const asked = await run.count(opened.count + 1);
  if (!check(asked.count === opened.count + 1, `Échap sur du texte tapé ne pose pas la question (${asked.count} fenêtre(s), « ${asked.title} »)`)) return;
  check(asked.title === t('leave.title'), `la question dit « ${asked.title} », pas « ${t('leave.title')} »`);
  check(await run.focused() === 'ask-no', `le clavier de la question est sur « ${await run.focused()} » : un Entrée distrait abandonnerait la saisie`);
  check(await run.page.run(() => document.activeElement.textContent.trim()) === t('leave.no'), `le bouton qui a le clavier ne dit pas « ${t('leave.no')} »`);

  // 2. « Continuer la saisie » : la question part, le texte est là, le clavier est revenu dans le champ. (Firefox sans écran n'active pas un bouton à Entrée : `keypress` arrive, aucun `click` ; le bouton qui a
  // le clavier se clique donc à la souris, ce que ferait Entrée.)
  await run.click('[data-fk="ask-no"]');
  const stayed = await run.count(opened.count);
  check(stayed.count === opened.count, `« Continuer la saisie » ferme ${stayed.count < opened.count ? 'la fenêtre' : 'rien'} (${stayed.count} fenêtre(s))`);
  check(await run.value(field) === typed, `le texte tapé est perdu après « Continuer la saisie » (« ${await run.value(field)} »)`);
  check(await run.focused() === field, `le clavier n'est pas revenu dans « ${field} » (il est sur « ${await run.focused()} »)`);

  // 3. Échap, puis Échap dans la question : rien ne se perd.
  await run.page.press('Escape');
  await run.count(opened.count + 1);
  await run.page.press('Escape');
  const again = await run.count(opened.count);
  check(again.count === opened.count && await run.value(field) === typed, `Échap dans la question perd le texte tapé (${again.count} fenêtre(s), « ${await run.value(field)} »)`);

  // 4. Le bouton de sortie de la fenêtre pose la même question ; « Abandonner » laisse partir le texte.
  if (!check(await run.click(`[data-fk="${exit}"]`), `« ${exit } » manque dans la fenêtre`)) return;
  const byButton = await run.count(opened.count + 1);
  if (!check(byButton.count === opened.count + 1, `« ${exit} » sur du texte tapé ne pose pas la question (${byButton.count} fenêtre(s))`)) return;
  if (!check(await run.click('[data-fk="ask-yes"]'), '« Abandonner » manque dans la question')) return;
  const left = await run.count(after === 'ferme' ? opened.count - 1 : opened.count);
  if (after === 'ferme') check(left.count === opened.count - 1, `« Abandonner » ne ferme pas la fenêtre (${left.count} fenêtre(s))`);
  else check(left.count === opened.count && await run.value(field) === null, `« Abandonner » ne referme pas le formulaire (${left.count} fenêtre(s), champ : ${await run.value(field)})`);

  // 5. Échap sur du texte tapé, puis « Abandonner » : la fenêtre se ferme (pour la fenêtre à formulaire : toute la fenêtre).
  await fresh();
  try { const made = await open(); if (typeof made === 'string') field = made; } catch (error) { run.note(name, `la fenêtre ne se rouvre pas (${String(error.message).slice(0, 120)})`); return; }
  const second = await run.count(opened.count);
  await reach(run, field);
  await run.page.press(...keys);
  await delay(150);
  await run.page.press('Escape');
  await run.count(second.count + 1);
  await run.click('[data-fk="ask-yes"]');
  const closed = await run.count(byEscape === 'ferme' ? second.count - 1 : second.count);
  if (byEscape === 'ferme') check(closed.count === second.count - 1, `Échap puis « Abandonner » ne ferme pas la fenêtre (${closed.count} fenêtre(s))`);
  else check(closed.count === second.count && await run.value(field) === null, `Échap puis « Abandonner » ne referme pas le formulaire (${closed.count} fenêtre(s), champ : ${await run.value(field)})`);
}

// ---------- les fenêtres ----------

// Les fenêtres de l'annuaire (test/pages/annuaire.js) : `gesture(…)` ouvre l'annuaire, puis clique les éléments dans l'ordre.
export async function saisieAnnuaireProblems(page, language, tag, { base, width = 700, mode = 'light' }) {
  const found = [];
  const run = new Run(page, tag, found, language);
  const gesture = (...selectors) => async () => {
    await page.run(() => { void window.__annuaire.open(); });
    await page.until(() => document.querySelector('.mod.an .an-person') !== null);
    for (const selector of selectors) {
      if (!(await run.click(selector))) throw new Error(`${selector} manque`);
      await delay(300);
    }
  };
  let loaded = null;
  const freshFor = (query = '') => async () => {
    await run.clear();
    if (loaded === query) { await page.run(() => { if (window.__annuaire.isOpen) window.__annuaire.close(); }); return; }
    await page.goto(`${base}?lang=${language}${query ? `&${query}` : ''}`);
    await page.run(() => window.__ready);
    await page.view({ width, scale: 1, mode });
    loaded = query;
  };
  const edit = async () => { await gesture('.an-person')(); await delay(300); if (!(await run.click('.an-side [data-fk="edit"]'))) throw new Error('« Modifier » manque'); };
  // Les fenêtres posées sur le réglage de l'annuaire (« Nouveau niveau »…) ont le clavier dans leur champ dès l'ouverture ; « Abandonner » les ferme et le réglage reste dessous.
  const level = ['[data-fk="configure"]', '[data-fk="tab:hier"]', '[data-fk="level-add"]'];
  const newColumn = async () => {
    await gesture(...level)();
    await page.press(...'Essai'.split(''));
    await delay(150);
    await run.click('[data-fk="nl-ok"]');
    await delay(600);
    await run.click('[data-fk="pick-new:"]');
    await delay(300);
  };
  // « Groupes des valeurs » (« Modifier le champ » > « Régler… ») : « Ajouter un groupe » donne un champ de nom, au repère tiré au sort, que le clavier a déjà.
  const valueGroups = async () => {
    await gesture('[data-fk="configure"]', '[data-fk="tab:fields"]', '[data-fk="fe:0"]', '[data-fk="fw-groups"]', '[data-fk="vg-add"]')();
    return page.run(() => document.activeElement.dataset.fk);
  };
  const windowsToTry = [
    { name: '« Nouvel annuaire »', open: gesture('[data-fk="switch"]', '[data-fk="pick-__new__"]'), field: 'wz-name', exit: 'wz-cancel' },
    { name: '« Modifier la fiche »', open: edit, field: 'ef:name', exit: 'ed-cancel' },
    { name: '« Nouveau niveau »', open: gesture(...level), field: 'nl-name', exit: 'nl-cancel' },
    { name: '« Créer une colonne »', open: newColumn, field: 'nc-name', exit: 'nc-cancel', after: 'revient', byEscape: 'revient' },
    { name: '« Nouvelle relation »', open: gesture('[data-fk="configure"]', '[data-fk="tab:relations"]', '[data-fk="rt:other"]'), field: 'nr-name', exit: 'nr-cancel' },
    { name: '« Créer la table des personnes »', open: gesture('[data-fk="switch"]', '[data-fk="pick-__new__"]', '[data-fk="wz-advanced"]', '[data-fk="pt"]', '[data-fk="pick-new:"]'), field: 'nt-name', exit: 'nt-cancel', after: 'revient', byEscape: 'revient' },
    { name: '« Modifier le champ »', open: gesture('[data-fk="configure"]', '[data-fk="tab:fields"]', '[data-fk="fe:0"]'), field: 'fw-name', exit: 'fw-cancel' },
    { name: '« Groupes des valeurs »', open: valueGroups, field: 'vg-n', exit: 'vg-cancel' },
    { name: '« Nouveau sous-annuaire »', query: 'sub=1', open: async () => { await gesture('[data-fk="switch"]')(); await run.click('[data-fk="pick-__new_sub__"]'); }, field: 'sub-name',
      exit: 'sub-cancel' },
  ];
  for (const win of windowsToTry) {
    try { await sweep(run, { ...win, fresh: freshFor(win.query) }); } catch (error) { run.note(win.name, `essai interrompu : ${String(error.message).slice(0, 160)}`); }
  }
  await run.clear();
  return found;
}

// « Gérer les partages > Groupes > Nouveau groupe » (test/pages/explorateur.js `window.__manage`) : on tape le nom du groupe, puis on sort par Échap, par « Annuler » du formulaire, par un autre onglet et par « Terminé ».
export async function saisieGroupeProblems(page, language, tag, { base, width = 700, mode = 'light' }) {
  const found = [];
  const run = new Run(page, tag, found, language);
  const { t } = run;
  const fresh = async () => {
    await run.clear();
    await page.goto(`${base}?lang=${language}`);
    await page.run(() => window.__ready);
    await page.view({ width, scale: 1, mode });
  };
  const open = async () => {
    await page.run(() => { void window.__manage(); });
    await run.count(1, 3000);
    await delay(300);
    if (!(await run.click('[data-fk="manage-tab-groups"]'))) throw new Error('l\'onglet « Groupes » manque');
    await delay(300);
    if (!(await run.click('[data-fk="manage-group-new"]'))) throw new Error('« Nouveau groupe » manque');
    await delay(300);
  };
  // le formulaire d'abord : sorti par « Annuler », on revient à la liste des groupes (la fenêtre reste) ; puis la fenêtre entière.
  try {
    await sweep(run, { name: '« Nouveau groupe » : « Annuler » du formulaire', open, field: 'manage-group-name', exit: 'manage-group-cancel', fresh, after: 'revient' });
  } catch (error) { run.note('« Nouveau groupe »', `essai interrompu : ${String(error.message).slice(0, 160)}`); }
  try {
    await sweep(run, { name: '« Nouveau groupe » : « Terminé »', open, field: 'manage-group-name', exit: 'manage-close', fresh });
  } catch (error) { run.note('« Nouveau groupe »', `essai interrompu : ${String(error.message).slice(0, 160)}`); }

  // un autre onglet défait le formulaire : la question vient aussi, « Continuer la saisie » garde le formulaire et son texte.
  try {
    await fresh();
    await open();
    await page.press(...TYPED.split(''));
    await delay(150);
    await run.click('[data-fk="manage-tab-cats"]');
    const asked = await run.count(2);
    if (asked.count !== 2 || asked.title !== t('leave.title')) run.note('« Nouveau groupe » : un autre onglet', `changer d'onglet sur du texte tapé ne pose pas la question (${asked.count} fenêtre(s), « ${asked.title} »)`);
    else {
      await run.click('[data-fk="ask-no"]');
      const stayed = await run.count(1);
      if (stayed.count !== 1 || await run.value('manage-group-name') !== TYPED) run.note('« Nouveau groupe » : un autre onglet', `« Continuer la saisie » ne garde pas le formulaire (« ${await run.value('manage-group-name')} »)`);
    }
  } catch (error) { run.note('« Nouveau groupe » : un autre onglet', `essai interrompu : ${String(error.message).slice(0, 160)}`); }

  // une adresse en train d'être tapée (pas encore une pastille) compte aussi : un groupe sans nom, une adresse dans la ligne.
  try {
    await fresh();
    await open();
    await page.run(() => document.querySelector('[data-fk="manage-group-people"]').focus());
    await page.press(...'a@x'.split(''));
    await delay(150);
    await page.press('Escape');
    const asked = await run.count(2);
    if (asked.count !== 2) run.note('« Nouveau groupe » : une adresse tapée', `Échap sur une adresse en cours de frappe ne pose pas la question (${asked.count} fenêtre(s))`);
  } catch (error) { run.note('« Nouveau groupe » : une adresse tapée', `essai interrompu : ${String(error.message).slice(0, 160)}`); }

  // sans rien taper, « Annuler » du formulaire et Échap ne demandent rien.
  try {
    await fresh();
    await open();
    await run.click('[data-fk="manage-group-cancel"]');
    const back = await run.count(1);
    if (back.count !== 1 || await run.value('manage-group-name') !== null) run.note('« Nouveau groupe » : rien de tapé', `« Annuler » sans rien taper demande ou ne revient pas à la liste (${back.count} fenêtre(s))`);
    await fresh();
    await open();
    await run.page.press('Escape');
    const closed = await run.count(0);
    if (closed.count !== 0) run.note('« Nouveau groupe » : rien de tapé', `Échap sans rien taper ne ferme pas la fenêtre (${closed.count} fenêtre(s), « ${closed.title} »)`);
  } catch (error) { run.note('« Nouveau groupe » : rien de tapé', `essai interrompu : ${String(error.message).slice(0, 160)}`); }
  await run.clear();
  return found;
}

// Les fenêtres de l'explorateur (test/pages/explorateur.js) où l'on tape un nom : « Nouveau dossier » (le menu « Nouveau », puis son article).
export async function saisieExplorateurProblems(page, language, tag, { base, width = 700, mode = 'light' }) {
  const found = [];
  const run = new Run(page, tag, found, language);
  const { t } = run;
  const fresh = async () => {
    await run.clear();
    await page.goto(`${base}?lang=${language}`);
    await page.run(() => window.__ready);
    await page.view({ width, scale: 1, mode });
  };
  const newFolder = async () => {
    if (!(await run.click('.ex-nav-row .btn.primary'))) throw new Error('« Nouveau » manque');
    await delay(200);
    await page.click(...await page.run(centerOfMenuItem, t('ex.newFolder')));
    await delay(200);
  };
  // « Apparence… » du menu d'un dossier : l'émoji se tape ; les fenêtres à étapes du partage entre deux documents : le code collé de l'autre document.
  const look = async () => {
    await page.run(() => { window.__looksOn = true; });
    await page.rightClick(...await page.run(centerOfName, 'Formation'));
    await delay(250);
    await page.click(...await page.run(centerOfMenuItem, t('lk.menu')));
    await delay(300);
  };
  const present = fk => page.until(key => document.querySelector(`[data-fk="${key}"]`) !== null, [fk]);
  const steps = (start, field, first = null) => async () => {
    await page.run(start);
    if (first) { await present(first); await run.click(`[data-fk="${first}"]`); }
    await present(field);
  };
  const windowsToTry = [
    { name: '« Nouveau dossier »', open: newFolder, field: 'name-input', exit: 'name-cancel' },
    { name: '« Apparence du dossier »', open: look, field: 'look-emoji', exit: 'look-cancel' },
    { name: '« Envoyer à un autre document »', open: steps(() => { void window.__sendOther('ok'); }, 'so-reply', 'so-continue'), field: 'so-reply', exit: 'so-cancel' },
    { name: '« Recevoir d\'un autre document »', open: steps(() => { void window.__receive('ok'); }, 'sr-invite'), field: 'sr-invite', exit: 'so-cancel' },
  ];
  for (const win of windowsToTry) {
    try { await sweep(run, { ...win, fresh }); } catch (error) { run.note(win.name, `essai interrompu : ${String(error.message).slice(0, 160)}`); }
  }
  await shareTyped(run, page, t, fresh);
  await run.clear();
  return found;
}

// « Partager » (window.__share) : une adresse tapée dans « Ajouter » et pas choisie est une saisie : Échap pose la question (avant le 17/12, il fermait la fenêtre et l'adresse partait) ;
// sans rien taper, Échap ferme sans question. « Terminé » garde sa phrase (il ne ferme rien tant que l'adresse n'est pas ajoutée).
async function shareTyped(run, page, t, fresh) {
  const name = '« Partager » : une adresse tapée';
  const note = text => run.note(name, text);
  try {
    await fresh();
    await page.run(() => { void window.__share('actif'); });
    if ((await run.count(1, 3000)).count !== 1) { note('la fenêtre ne s\'ouvre pas'); return; }
    await delay(300);
    await page.press('Escape');
    if ((await run.count(0)).count !== 0) note('rien de tapé : Échap ne ferme pas la fenêtre');
    await fresh();
    await page.run(() => { void window.__share('actif'); });
    await run.count(1, 3000);
    await delay(300);
    if (!(await run.click('[data-fk="share-add"]'))) { note('le champ « Ajouter » manque'); return; }
    await page.press(...'dupont@x.fr'.split(''));
    await delay(150);
    await page.press('Escape');
    const asked = await run.count(2);
    if (asked.count !== 2 || asked.title !== t('leave.title')) { note(`Échap sur une adresse tapée ne pose pas la question (${asked.count} fenêtre(s), « ${asked.title} »)`); return; }
    if (await run.focused() !== 'ask-no') note(`le clavier de la question est sur « ${await run.focused()} » : un Entrée distrait abandonnerait la saisie`);
    await run.click('[data-fk="ask-no"]');
    const stayed = await run.count(1);
    if (stayed.count !== 1 || await run.value('share-add') !== 'dupont@x.fr') note(`« Continuer la saisie » ne garde pas l'adresse (${stayed.count} fenêtre(s), « ${await run.value('share-add')} »)`);
    await page.press('Escape');
    await run.count(2);
    await run.click('[data-fk="ask-yes"]');
    if ((await run.count(0)).count !== 0) note('« Abandonner » ne ferme pas la fenêtre');
  } catch (error) { note(`essai interrompu : ${String(error.message).slice(0, 160)}`); }
}

// Les fenêtres du guide des démarches (test/pages/guide.js : le vrai contrôle sur un faux Grist) : l'assistant « Nouveau guide », le réglage du guide et « Types et champs ».
export async function saisieGuideProblems(page, language, tag, { base, width = 700, mode = 'light' }) {
  const found = [];
  const run = new Run(page, tag, found, language);
  let loaded = null;
  const freshFor = (query = '') => async () => {
    await run.clear();
    if (loaded === query && await page.run(() => !window.__guide.isOpen)) return;
    await page.goto(`${base}?lang=${language}${query ? `&${query}` : ''}`);
    await page.run(() => window.__ready);
    await page.view({ width, scale: 1, mode });
    loaded = query;
  };
  const guide = async (...selectors) => {
    await page.run(() => { void window.__guide.open(); });
    await page.until(() => document.querySelector('.mod.gd') !== null);
    await delay(500);
    for (const selector of selectors) {
      if (!(await run.click(selector))) throw new Error(`${selector} manque`);
      await delay(500);
    }
  };
  const windowsToTry = [
    { name: '« Nouveau guide »', query: 'none=1', open: () => guide('[data-fk="new"]'), field: 'wz-name', exit: 'wz-cancel' },
    { name: '« Régler le guide »', open: () => guide('[data-fk="configure"]'), field: 'set-name', exit: 'set-cancel' },
    { name: '« Types et champs »', open: () => guide('[data-fk="configure"]', '[data-fk="set-types"]'), field: 'new-field', exit: 'types-cancel' },
  ];
  for (const win of windowsToTry) {
    try { await sweep(run, { ...win, fresh: freshFor(win.query) }); } catch (error) { run.note(win.name, `essai interrompu : ${String(error.message).slice(0, 160)}`); }
  }
  await run.clear();
  return found;
}

// Les fenêtres de l'annuaire qui ne s'ouvrent que depuis un plan, un filtre ou un organigramme (test/pages/saisie-fenetres.js) : « Nouveau groupe depuis l'organigramme » (le nom), « Nouveau local » (le nom) et
// « Un créneau précis » (le jour : la flèche haut change ce que la date dit, ce qui compte comme une saisie).
export async function saisiePlanProblems(page, language, tag, { base, width = 700, mode = 'light' }) {
  const found = [];
  const run = new Run(page, tag, found, language);
  const fresh = async () => {
    await run.clear();
    await page.goto(`${base}?lang=${language}`);
    await page.run(() => window.__ready);
    await page.view({ width, scale: 1, mode });
  };
  const hook = start => async () => { await page.run(start); await page.until(() => document.querySelector('.mod-scrim') !== null); };
  const windowsToTry = [
    { name: '« Nouveau groupe depuis l\'organigramme »', open: hook(() => { void window.__group(); }), field: 'grp-name', exit: 'grp-cancel' },
    { name: '« Nouveau local »', open: hook(() => { void window.__room(); }), field: 'trn-name', exit: 'trn-cancel' },
    { name: '« Un créneau précis »', open: hook(() => { void window.__slot(); }), field: 'slot-day', exit: 'slot-cancel', keys: ['ArrowUp'],
      moved: (now, before) => typeof now === 'string' && now !== before },
  ];
  for (const win of windowsToTry) {
    try { await sweep(run, { ...win, fresh }); } catch (error) { run.note(win.name, `essai interrompu : ${String(error.message).slice(0, 160)}`); }
  }
  await run.clear();
  return found;
}
