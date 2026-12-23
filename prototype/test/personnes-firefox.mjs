// L'onglet « Personnes » de « Gérer les partages » sous Firefox (22/12 ; contrats 11.7, point 13.q ; règle du 03/11 : toute nouvelle interface ajoute ses mesures à test/interfaces-firefox.test.mjs).
// La vraie fenêtre (js/sharing/manage-window.js, js/sharing/people-window.js) sur des lignes comme Grist les rend, lues par le vrai modèle (js/sharing/people-model.js) : test/pages/explorateur.js,
// `window.__people(role)`. Deux rôles : 'owner' (tout se lit : groupes, espaces, partages reçus, ce qui est donné, règles écrites à la main) et 'space' (l'administrateur d'un espace : ses lignes seulement,
// la fenêtre dit ce qu'elle ne voit pas, sans le promettre). À chaque largeur de l'essai : la fenêtre s'ouvre sur « Personnes » avec six onglets, « Choisir une personne » est visible sans défiler,
// le clavier est dedans ; à la vraie souris, le choix lit la personne, ses sections tiennent dans la fenêtre (adresse et nom d'espace très longs), « Voir le détail » déplie ce qu'elle a donné, « Changer… »
// rouvre le choix, Échap ferme.
import { createI18n } from '../js/i18n/i18n.js';
import { Run } from './corbeille-firefox.mjs';

const LONG_PERSON = 'camille.laurent.de.la.direction.generale@exemple.fr';
const CAMILLE_LONG = LONG_PERSON;

// Ce que la page montre de la fenêtre (même fenêtre que `manageState` de test/partager-firefox.mjs, resserrée à ce que l'onglet doit tenir).
function peopleState() {
  const modal = document.querySelector('.mod.mg');
  const out = { modal: null, ask: null, acts: window.__peopleActs || [] };
  if (!modal) return out;
  const box = modal.getBoundingClientRect();
  const head = modal.querySelector('.mod-head').getBoundingClientRect();
  const foot = modal.querySelector('.mod-foot').getBoundingClientRect();
  const body = modal.querySelector('.sh-body');
  const active = document.activeElement;
  const text = node => (node ? node.textContent.replace(/\s+/g, ' ').trim() : '');
  const outside = node => { const at = node.getBoundingClientRect(); return at.width > 0 && (at.right > box.right + 1 || at.left < box.left - 1); };
  const seen = selector => { const node = modal.querySelector(selector); if (!node) return null; const at = node.getBoundingClientRect(); return at.top >= head.bottom - 1 && at.bottom <= foot.top + 1; };
  const askYes = document.querySelector('[data-fk="ask-yes"]');
  if (askYes) {
    const win = askYes.closest('.mod').getBoundingClientRect();
    out.ask = { text: text(askYes.closest('.mod')), inPage: win.left >= 0 && win.top >= 0 && win.right <= window.innerWidth + 1 && win.bottom <= window.innerHeight + 1,
      noSeen: Boolean(document.querySelector('[data-fk="ask-no"]')) };
  }
  out.modal = {
    foot: text(modal.querySelector('.mod-foot')),
    body: text(body), tabs: [...modal.querySelectorAll('.mg-tab')].map(node => [node.textContent, node.getAttribute('aria-selected')]),
    focus: active && active.dataset ? active.dataset.fk || null : null, inside: modal.contains(active),
    inPage: box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth + 1 && box.bottom <= window.innerHeight + 1,
    sticky: head.bottom <= foot.top + 1 && foot.bottom <= box.bottom + 1 && head.top >= box.top - 1,
    outside: [...modal.querySelectorAll('.sh-body *, .mod-foot *, .mod-head *')].filter(outside).map(node => node.className || node.tagName).slice(0, 5),
    keys: [...modal.querySelectorAll('[data-fk]')].map(node => node.dataset.fk), greyed: [...modal.querySelectorAll('[aria-disabled="true"]')].map(node => node.dataset.fk || node.className),
    chooseSeen: seen('[data-fk="people-choose"]'), changeSeen: seen('[data-fk="people-change"]'), footDown: Math.abs(foot.bottom - box.bottom) <= 2,
    pills: [...modal.querySelectorAll('.pp-head + .sg-members .an-pill')].map(text), rows: [...modal.querySelectorAll('.rr[data-fk]')].map(node => [node.dataset.fk, text(node)]),
    scrolls: body.scrollHeight > body.clientHeight + 1, expanded: (modal.querySelector('[data-fk="people-given-toggle"]') || { getAttribute: () => null }).getAttribute('aria-expanded'),
  };
  return out;
}

const centerOfKey = key => { const node = document.querySelector(key.startsWith('ask-') ? `[data-fk="${key}"]` : `.mod.mg [data-fk="${key}"]`); if (!node) return null; node.scrollIntoView({ block: 'center', inline: 'nearest' }); const box = node.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; };

export async function personnesProblems(page, language, tag) {
  const found = [];
  const t = createI18n(language).t;
  const run = new Run(page, tag, found, 'personnes');
  const seen = async (kind, what, test) => {
    let now = await page.run(peopleState);
    for (let i = 0; i < 40 && !test(now); i += 1) { await new Promise(resolve => setTimeout(resolve, 75)); now = await page.run(peopleState); }
    if (!test(now)) run.note(kind, `${what} (état : ${JSON.stringify({ ...now, modal: now.modal && { ...now.modal, body: String(now.modal.body).slice(0, 120), keys: undefined, rows: undefined } }).slice(0, 700)})`);
    return now;
  };
  const press = async key => {
    const at = await page.run(centerOfKey, key);
    if (!at) { run.note('bouton introuvable', `« ${key} » n'est pas dans la fenêtre`); return false; }
    await page.click(...at);
    return true;
  };
  const fits = (kind, what, now) => {
    if (!now.modal) return;
    if (!now.modal.inPage) run.note(kind, `${what} : la fenêtre devait tenir dans la page`);
    if (!now.modal.sticky || !now.modal.footDown) run.note(kind, `${what} : le titre et le pied devaient rester en place`);
    if (now.modal.outside.length) run.note(kind, `${what} : rien ne devait sortir de la fenêtre (sort : ${now.modal.outside.join(', ')})`);
  };
  // Le geste d'une ligne à la vraie souris : le bouton, la question du widget (dans la page, avec son texte), « Oui » ou « Annuler », puis ce qui s'est écrit.
  const gestureOf = async (kind, key, { title, answer, wrote }) => {
    if (!(await press(key))) return;
    const asked = await seen(kind, `« ${key} » devait poser sa question`, s => s.ask && s.ask.text.includes(title));
    if (!asked.ask) return;
    if (!asked.ask.inPage) run.note(kind, `la question de « ${key} » devait tenir dans la page`);
    const before = asked.acts.length;
    if (!(await press(answer ? 'ask-yes' : 'ask-no'))) return;
    const done = await seen(kind, `la question de « ${key} » devait se fermer`, s => s.ask === null && (answer ? s.acts.length > before : true));
    const added = done.acts.slice(before);
    const wrote2 = added.filter(act => act[0] === 'write');
    if (answer && JSON.stringify(wrote2.map(act => act[1].map(a => a.join(':')))) !== JSON.stringify([wrote])) run.note(kind, `« Oui » à « ${key} » devait écrire ${JSON.stringify(wrote)} (écrit : ${JSON.stringify(wrote2)})`);
    if (!answer && wrote2.length) run.note(kind, `« Annuler » à « ${key} » ne devait rien écrire (écrit : ${JSON.stringify(wrote2)})`);
    fits(kind, `après « ${key} »`, done);
    if (done.modal && done.modal.foot !== undefined && answer && !done.modal.foot.includes(t('share.foot'))) run.note(kind, `après « ${key} », le pied devait dire « ${t('share.foot')} » (il dit « ${done.modal.foot.slice(0, 120)} »)`);
  };
  const lotTwoOwner = async () => {
    const kind = 'personnes, propriétaire, gestes';
    // Une ligne d'espace donnée à l'adresse : Retirer (question, Annuler puis Oui) et Remplacer par… (choix, question, écrit).
    await gestureOf(kind, 'people-space-achats-remove', { title: t('people.remove.title'), answer: false, wrote: null });
    await gestureOf(kind, 'people-space-achats-remove', { title: t('people.remove.title'), answer: true, wrote: [['RemoveRecord', 'GFS_Shares'].join(':')] });
    await gestureOf(kind, 'people-space-achats-replace', { title: t('people.replace.title', { person: CAMILLE_LONG, to: 'lea.moreau@exemple.fr', what: 'Achats' }), answer: true, wrote: [['UpdateRecord', 'GFS_Shares'].join(':')] });
    // Un groupe tapé : Retirer du groupe (écrit la liste des adresses du groupe).
    await gestureOf(kind, 'people-group-Direction-remove', { title: t('people.group.remove.title', { name: 'Direction', person: CAMILLE_LONG }), answer: true, wrote: [['UpdateRecord', 'GFS_Groups'].join(':')] });
    // Un groupe lu d'une table : le bouton est grisé, un clic dit pourquoi dans le pied, rien n'est écrit.
    const before = (await page.run(peopleState)).acts.length;
    if (await press('people-group-Référents RH-remove')) {
      const said = await seen(kind, 'le bouton grisé devait dire sa raison dans le pied de la fenêtre', s => s.modal && s.modal.foot.includes(t('people.group.why.table', { table: 'Equipes' })));
      if (said.acts.length !== before) run.note(kind, 'le bouton grisé ne devait rien écrire ni rien demander');
    }
    // « Comment retirer ? » (accès par un groupe) : le panneau se déplie dans la fenêtre, avec trois façons ; le même bouton le replie.
    if (await press('people-space-direction-how')) {
      const open = await seen(kind, '« Comment retirer ? » devait déplier le panneau des trois façons', s => s.modal && s.modal.keys.includes('people-space-direction-how-panel'));
      fits(kind, 'le panneau « Comment retirer ? »', open);
      if (await press('people-space-direction-how')) await seen(kind, 'le même bouton devait replier le panneau', s => s.modal && !s.modal.keys.includes('people-space-direction-how-panel'));
    }
  };
  const lotTwoSpace = async () => {
    const kind = 'personnes, administrateur d\'un espace, gestes';
    // L'administrateur d'un espace ne lit pas les groupes : une exception est déjà posée (la ligne `aucun` du décor), donc « Exception : aucun accès ici » est grisé, avec sa raison
    // dans le pied ; « Retirer l'exception » demande puis écrit ; « Demander à un propriétaire… » est un lien prêt, rien n'est écrit.
    const before = (await page.run(peopleState)).acts.length;
    if (await press('people-space-direction-exception')) {
      const said = await seen(kind, 'le geste grisé devait dire sa raison dans le pied', s => s.modal && s.modal.foot.includes(t('people.why.exceptionExists')));
      if (said.acts.length !== before) run.note(kind, 'le geste grisé ne devait rien écrire ni rien demander');
    }
    await gestureOf(kind, 'people-space-direction-exception-remove', { title: t('people.exception.remove.title'), answer: true, wrote: [['RemoveRecord', 'GFS_Shares'].join(':')] });
    // Le dossier « Budget » de son espace (23/12, js/sharing/admins-step.js) : la ligne s'affiche et « Retirer » demande puis écrit (avant, la ligne n'était pas lisible de lui).
    await gestureOf(kind, 'people-folder-3-remove', { title: t('people.remove.title'), answer: true, wrote: [['RemoveRecord', 'GFS_Shares'].join(':')] });
  };
  for (const role of ['owner', 'space']) {
    const kind = role === 'owner' ? 'personnes, propriétaire' : 'personnes, administrateur d\'un espace';
    try {
      await run.reset();
      await page.run(name => { window.__people(name); }, role);
      const open = await seen(kind, 'la fenêtre devait s\'ouvrir sur « Personnes » (six onglets pour un propriétaire, aucun pour un administrateur d\'espace), le clavier dedans', s => s.modal && (role === 'space' ? s.modal.tabs.length === 0 : s.modal.tabs.length === 6 && s.modal.tabs.some(([, on]) => on === 'true')) && s.modal.inside);
      if (!open.modal) continue;
      fits(kind, 'avant le choix', open);
      const selected = open.modal.tabs.find(([, on]) => on === 'true');
      if (role === 'owner' && selected && selected[0] !== t('manage.tab.people')) run.note(kind, `l'onglet choisi devait être « ${t('manage.tab.people')} » (il est sur « ${selected[0]} »)`);
      if (!open.modal.keys.includes('people-choose') || open.modal.chooseSeen !== true) run.note(kind, '« Choisir une personne » devait être visible sans défiler');
      if (role === 'space' && !open.modal.body.includes('« Direction »')) run.note(kind, 'l\'administrateur d\'un espace devait lire en haut le nom de son espace');
      if (!(await press('people-choose'))) continue;
      const read = await seen(kind, 'le choix devait lire la personne : son adresse, ses badges, ses espaces', s => s.modal && s.modal.keys.includes('people-person') && s.modal.keys.includes('people-space-direction'));
      if (!read.modal) continue;
      fits(kind, 'après le choix', read);
      if (!read.modal.body.includes(LONG_PERSON)) run.note(kind, 'l\'adresse très longue devait se lire en entier dans l\'en-tête');
      if (read.modal.changeSeen === false) run.note(kind, '« Changer… » devait rester visible à l\'ouverture de la lecture');
      for (const key of ['people-space-direction', 'people-space-achats', 'people-received-4', 'people-created', 'people-given']) {
        if (role === 'space' && ['people-space-achats', 'people-received-4', 'people-given'].includes(key)) continue;
        if (!read.modal.keys.includes(key)) run.note(kind, `la lecture devait montrer « ${key} »`);
      }
      const groups = read.modal.keys.filter(key => key.startsWith('people-group-') && !/-(remove|replace)$/.test(key));
      if (role === 'owner' && groups.length !== 3) run.note(kind, `le propriétaire devait voir les trois groupes (il en voit ${groups.length})`);
      if (role === 'owner' && !read.modal.keys.includes('people-where-PUI Bordeaux, direction et dessous')) run.note(kind, 'le groupe de l\'organigramme devait proposer « Ouvrir l\'annuaire sur ce niveau »');
      if (role === 'space' && groups.length) run.note(kind, 'un administrateur d\'espace ne lit aucun groupe : la fenêtre ne devait pas en inventer');
      if (role === 'space' && !read.modal.body.includes(t('people.groups.hidden'))) run.note(kind, `la fenêtre devait dire « ${t('people.groups.hidden')} » là où elle ne lit pas`);
      if (role === 'owner' && !read.modal.body.includes('Salaires')) run.note(kind, 'le propriétaire devait lire les règles écrites à la main qui citent la personne');
      // « Dernières reprises » (lot 3) est grisé tant qu'aucune reprise n'est gardée : il ne compte pas ici.
      if (role === 'owner' && read.modal.greyed.filter(key => key !== 'people-reprises').join('|') !== 'people-group-Référents RH-remove') {
        run.note(kind, `seul « Retirer du groupe » du groupe lu d'une table est grisé pour le propriétaire (grisé : ${read.modal.greyed.join(', ')})`);
      }
      if (role === 'space' && !read.modal.body.includes(t('people.limits.spaces'))) run.note(kind, 'la fenêtre devait dire ce qu\'un administrateur d\'espace ne voit pas');
      // Ce qui a été donné : la ligne se déplie à la vraie souris, la fenêtre garde ses limites, le bouton dit l'état.
      if (role === 'owner') {
        if (!(await press('people-given-toggle'))) continue;
        const open2 = await seen(kind, '« Voir le détail » devait déplier les lignes données', s => s.modal && s.modal.expanded === 'true' && s.modal.keys.some(key => key.startsWith('people-given-') && key !== 'people-given-toggle'));
        fits(kind, 'le détail déplié', open2);
        if (!(await press('people-given-toggle'))) continue;
        await seen(kind, 'le même bouton devait replier les lignes', s => s.modal && s.modal.expanded === 'false');
      }
      if (role === 'owner') await lotTwoOwner(read);
      if (role === 'space') await lotTwoSpace(read);
      // « Changer… » rouvre le choix (la doublure répond la même personne), sans fermer la fenêtre.
      if (!(await press('people-change'))) continue;
      await seen(kind, '« Changer… » devait redemander une personne', s => s.acts.filter(act => act[0] === 'choose').length >= 2);
    } finally {
      await page.press('Escape');
      await seen(kind, 'Échap devait fermer la fenêtre', s => s.modal === null);
    }
  }
  return found;
}
