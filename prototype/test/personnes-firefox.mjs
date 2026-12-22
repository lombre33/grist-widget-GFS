// L'onglet « Personnes » de « Gérer les partages » sous Firefox (22/12 ; contrats 11.7, point 13.q ; règle du 03/11 : toute nouvelle interface ajoute ses mesures à test/interfaces-firefox.test.mjs).
// La vraie fenêtre (js/sharing/manage-window.js, js/sharing/people-window.js) sur des lignes comme Grist les rend, lues par le vrai modèle (js/sharing/people-model.js) : test/pages/explorateur.js,
// `window.__people(role)`. Deux rôles : 'owner' (tout se lit : groupes, espaces, partages reçus, ce qui est donné, règles écrites à la main) et 'space' (l'administrateur d'un espace : ses lignes seulement,
// la fenêtre dit ce qu'elle ne voit pas, sans le promettre). À chaque largeur de l'essai : la fenêtre s'ouvre sur « Personnes » avec six onglets, « Choisir une personne » est visible sans défiler,
// le clavier est dedans ; à la vraie souris, le choix lit la personne, ses sections tiennent dans la fenêtre (adresse et nom d'espace très longs), « Voir le détail » déplie ce qu'elle a donné, « Changer… »
// rouvre le choix, Échap ferme.
import { createI18n } from '../js/i18n/i18n.js';
import { Run } from './corbeille-firefox.mjs';

const LONG_PERSON = 'camille.laurent.de.la.direction.generale@exemple.fr';

// Ce que la page montre de la fenêtre (même fenêtre que `manageState` de test/partager-firefox.mjs, resserrée à ce que l'onglet doit tenir).
function peopleState() {
  const modal = document.querySelector('.mod.mg');
  const out = { modal: null, acts: window.__peopleActs || [] };
  if (!modal) return out;
  const box = modal.getBoundingClientRect();
  const head = modal.querySelector('.mod-head').getBoundingClientRect();
  const foot = modal.querySelector('.mod-foot').getBoundingClientRect();
  const body = modal.querySelector('.sh-body');
  const active = document.activeElement;
  const text = node => (node ? node.textContent.replace(/\s+/g, ' ').trim() : '');
  const outside = node => { const at = node.getBoundingClientRect(); return at.width > 0 && (at.right > box.right + 1 || at.left < box.left - 1); };
  const seen = selector => { const node = modal.querySelector(selector); if (!node) return null; const at = node.getBoundingClientRect(); return at.top >= head.bottom - 1 && at.bottom <= foot.top + 1; };
  out.modal = {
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

const centerOfKey = key => { const node = document.querySelector(`.mod.mg [data-fk="${key}"]`); if (!node) return null; node.scrollIntoView({ block: 'center', inline: 'nearest' }); const box = node.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; };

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
      const groups = read.modal.keys.filter(key => key.startsWith('people-group-'));
      if (role === 'owner' && groups.length !== 3) run.note(kind, `le propriétaire devait voir les trois groupes (il en voit ${groups.length})`);
      if (role === 'owner' && !read.modal.keys.includes('people-where-PUI Bordeaux, direction et dessous')) run.note(kind, 'le groupe de l\'organigramme devait proposer « Ouvrir l\'annuaire sur ce niveau »');
      if (role === 'space' && groups.length) run.note(kind, 'un administrateur d\'espace ne lit aucun groupe : la fenêtre ne devait pas en inventer');
      if (role === 'space' && !read.modal.body.includes(t('people.groups.hidden'))) run.note(kind, `la fenêtre devait dire « ${t('people.groups.hidden')} » là où elle ne lit pas`);
      if (role === 'owner' && !read.modal.body.includes('Salaires')) run.note(kind, 'le propriétaire devait lire les règles écrites à la main qui citent la personne');
      if (role === 'owner' && read.modal.greyed.length) run.note(kind, `rien n'est grisé pour le propriétaire dans cet onglet (grisé : ${read.modal.greyed.join(', ')})`);
      if (role === 'space' && !read.modal.body.includes(t('people.limits.spaces'))) run.note(kind, 'la fenêtre devait dire ce qu\'un administrateur d\'espace ne voit pas');
      // Ce qui a été donné : la ligne se déplie à la vraie souris, la fenêtre garde ses limites, le bouton dit l'état.
      if (role === 'owner') {
        if (!(await press('people-given-toggle'))) continue;
        const open2 = await seen(kind, '« Voir le détail » devait déplier les lignes données', s => s.modal && s.modal.expanded === 'true' && s.modal.keys.some(key => key.startsWith('people-given-') && key !== 'people-given-toggle'));
        fits(kind, 'le détail déplié', open2);
        if (!(await press('people-given-toggle'))) continue;
        await seen(kind, 'le même bouton devait replier les lignes', s => s.modal && s.modal.expanded === 'false');
      }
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
