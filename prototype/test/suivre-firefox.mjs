// « Suivre » un fichier et la cloche qui range les nouveautés d'un même fichier sous une ligne mère, sous Firefox (demande du porteur du 01/12 : « les notifs d'un même
// document apparaissent indentées et repliées : une notif mère « x modifications sur le document X », et en dessous, au clic, le détail » ; règle du 03/11 : toute
// nouvelle interface ajoute ses mesures à test/interfaces-firefox.test.mjs). Le vrai explorateur, le vrai menu (js/ui/menu.js) et la vraie cloche
// (js/sharing/notifications.js), le vrai `WatchGestures` sur un rangement de doublure qui tient les lignes `gfs-watch` (test/pages/explorateur.js), à 700 px, à la vraie
// souris et au vrai clavier :
//   « Suivre » : l'article est dans le menu d'un fichier, avec son œil ; son clic écrit la ligne, l'œil se montre dans la ligne du fichier (qui garde ses 28 px, sans
//   texte coupé), l'article dit « Ne plus suivre » ; Ctrl+Z défait ; l'article est grisé pendant un choix et sans notifications dans le document, son clic dit pourquoi ;
//   la cloche : la ligne mère compte les nouveautés d'un fichier et reste repliée, son clic déplie le détail en retrait sans fermer le menu, → et ← la déplient et la
//   replient, le détail tient dans 700 × 400 sans texte coupé, un clic sur un détail ouvre le fichier et marque lues toutes ses nouveautés (et elles seules).
// Ce que chaque geste écrit est dans test/watch-gestures.test.mjs, ce que Grist en retient dans labo/ (banc n13).
import { createI18n } from '../js/i18n/i18n.js';
import { Run, centerOfName, names } from './corbeille-firefox.mjs';
import { centerOfMenuItem, menuFits } from './copier-firefox.mjs';
import { measureRows } from '../labo/mesures-liste.mjs';

// ---------- ce qui s'exécute dans la page (rien du module n'y est visible) ----------

// Ce que la liste dit d'une ligne : l'œil de « Suivre » (et son nom pour un lecteur d'écran), sa hauteur ; null sans cette ligne.
function followFacts(name) {
  const row = [...document.querySelectorAll('.ls-row')].find(item => (item.querySelector('.t') || {}).textContent === name);
  if (!row) return null;
  const mark = row.querySelector('.wmark');
  const at = mark ? mark.getBoundingClientRect() : null;
  const cell = row.querySelector('.nm');
  return { mark: Boolean(mark), label: mark ? mark.getAttribute('aria-label') : null, size: at ? [Math.round(at.width), Math.round(at.height)] : null,
    inRow: at ? at.left >= row.getBoundingClientRect().left && at.right <= row.getBoundingClientRect().right : null, height: Math.round(row.getBoundingClientRect().height),
    cut: cell ? cell.scrollWidth > cell.clientWidth + 1 : null };
}

// La cloche telle qu'on la voit : ses lignes mères et leur détail (replié ou non, son retrait), où est le clavier, si le menu tient dans la page.
function bellFacts() {
  const menu = document.querySelector('.menu');
  if (!menu) return null;
  const text = node => (node ? node.textContent.replace(/\s+/g, ' ').trim() : null);
  const at = node => node.getBoundingClientRect();
  const shown = node => !node.closest('[hidden]') && at(node).height > 0;
  const lines = [...menu.querySelectorAll('.menu-item')].map(node => ({ label: text(node.querySelector('.menu-label')), hint: text(node.querySelector('.menu-hint')), mother: node.classList.contains('menu-fold'),
    child: node.classList.contains('menu-child'), expanded: node.getAttribute('aria-expanded'), shown: shown(node), left: Math.round(at(node.querySelector('.menu-label')).left),
    height: Math.round(at(node).height), title: node.getAttribute('title'), grey: node.getAttribute('aria-disabled') === 'true' }));
  const box = at(menu);
  const cut = [...menu.querySelectorAll('.menu-label')].filter(node => shown(node) && node.scrollWidth > node.clientWidth + 1).map(node => text(node));
  const active = document.activeElement;
  return { lines, box: { l: box.left, t: box.top, r: box.right, b: box.bottom }, page: { w: window.innerWidth, h: window.innerHeight }, cut,
    scrolls: menu.scrollHeight > menu.clientHeight + 1, focus: active ? text(active.querySelector && active.querySelector('.menu-label')) : null,
    notices: window.__notices.slice() };
}

// Ce qu'un clic sur un détail a fait : le menu est-il fermé, quel fichier s'est ouvert, quelles nouveautés se sont marquées lues.
const afterClick = () => ({ menu: Boolean(document.querySelector('.menu')), opened: window.__opened || null, marked: JSON.stringify(window.__noticeMarked || []) });

// ---------- la conduite ----------

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function until(page, check) {
  let facts = await page.run(bellFacts);
  for (let i = 0; i < 40 && !check(facts); i += 1) { await wait(60); facts = await page.run(bellFacts); }
  return facts;
}

// Le menu d'un fichier, ouvert à la vraie souris ; rend l'état une fois les articles là.
async function menuOf(run, name) {
  const at = await run.page.run(centerOfName, name);
  await run.page.rightClick(...at);
  return run.expect('menu', `le menu de « ${name} » devait s'ouvrir`, state => state.menu.length > 0);
}

// « Suivre » depuis le menu de « Convocation » : l'article, l'œil dans la ligne, la ligne écrite, la phrase ; puis « Ne plus suivre » et Ctrl+Z.
async function followFromMenu(run, t) {
  await run.reset();
  await run.page.run(() => { window.__watchingOn = true; });
  const state = await menuOf(run, 'Convocation');
  const entry = state.menu.find(item => item.label === t('wa.menu'));
  if (!entry || entry.greyed || entry.hint !== null) run.note('menu d\'un fichier', `« ${t('wa.menu')} » devait être dans le menu de « Convocation », dégrisé et sans touche (${JSON.stringify(entry)})`);
  const fits = await run.page.run(menuFits);
  if (fits.length) run.note('menu d\'un fichier', `le menu devait tenir dans la page (${fits.join(' ; ')})`);
  const before = await run.page.run(followFacts, 'Convocation');
  if (before && before.mark) run.note('ligne d\'un fichier', 'avant « Suivre », la ligne ne devait pas porter l\'œil');
  await run.page.click(...await run.page.run(centerOfMenuItem, t('wa.menu')));
  await run.expect('Suivre', '« Suivre » devait écrire la ligne et le dire', now => now.notices.at(-1) === t('wa.done', { name: 'Convocation' }));
  const lines = await run.page.run(() => window.__watchLines());
  const key = await run.page.run(() => window.__fileKey('Convocation'));
  if (lines.length !== 1 || lines[0].file !== key || lines[0].app !== 'gfs-watch') run.note('Suivre', `une ligne « gfs-watch » au nom du fichier devait être écrite (${JSON.stringify(lines)})`);
  const after = await run.page.run(followFacts, 'Convocation');
  if (!after || !after.mark || after.label !== t('wa.on')) run.note('ligne d\'un fichier', `la ligne devait porter l'œil, nommé « ${t('wa.on')} » (${JSON.stringify(after)})`);
  if (after && after.mark && (!after.inRow || after.size[0] > 20 || after.height !== 28 || after.cut)) run.note('ligne d\'un fichier', `l'œil devait tenir dans la ligne de 28 px, sans couper le nom (${JSON.stringify(after)})`);
  for (const row of (await run.page.run(measureRows)).filter(each => each.name === 'Convocation')) {
    if (Math.abs(row.height - 28) > 0.5 || row.off > 1 || row.out > 0.5) run.note('ligne d\'un fichier', `la ligne devait mesurer 28 px, son contenu centré (${JSON.stringify(row)})`);
  }
  const again = await menuOf(run, 'Convocation');
  if (!again.menu.some(item => item.label === t('wa.menuOff')) || again.menu.some(item => item.label === t('wa.menu'))) run.note('menu d\'un fichier suivi', `l'article devait dire « ${t('wa.menuOff')} »`);
  await run.page.click(...await run.page.run(centerOfMenuItem, t('wa.menuOff')));
  await run.expect('Ne plus suivre', '« Ne plus suivre » devait retirer la ligne et le dire', now => now.notices.at(-1) === t('wa.doneOff', { name: 'Convocation' }));
  const gone = await run.page.run(() => window.__watchLines());
  const eye = await run.page.run(followFacts, 'Convocation');
  if (gone.length !== 0 || (eye && eye.mark)) run.note('Ne plus suivre', `la ligne et l'œil devaient disparaître (${JSON.stringify(gone)} ; ${JSON.stringify(eye)})`);
  await run.page.chord('Control', 'z');
  await run.expect('Ctrl+Z', 'Ctrl+Z devait rendre le suivi, avec sa phrase', now => now.notices.at(-1) === t('undo.watchOff', { name: 'Convocation' }));
  const back = await run.page.run(followFacts, 'Convocation');
  if (!back || !back.mark) run.note('Ctrl+Z', 'l\'œil devait revenir');
}

// Grisé, jamais masqué : pendant un choix, et sans les notifications du document ; le clic dit pourquoi et n'écrit rien.
async function greyed(run, t) {
  await run.reset();
  await run.page.run(() => { window.__watchingOn = true; window.__watchReady = false; });
  const state = await menuOf(run, 'Convocation');
  const entry = state.menu.find(item => item.label === t('wa.menu'));
  if (!entry || !entry.greyed) run.note('sans notifications', `« ${t('wa.menu')} » devait être grisé sans la table des notifications (${JSON.stringify(entry)})`);
  await run.page.click(...await run.page.run(centerOfMenuItem, t('wa.menu')));
  await run.expect('sans notifications', 'le clic devait dire pourquoi', now => now.notices.at(-1) === t('wa.why.noTable'));
  const none = await run.page.run(() => window.__watchLines());
  if (none.length) run.note('sans notifications', 'rien ne devait être écrit');
  await run.reset();
  await run.page.run(() => { window.__watchingOn = true; });
  await run.page.run(() => window.__explorer.enterChoice({ title: 'Choisir', accept: () => true, onPick: () => {}, onCancel: () => {} }));
  const choosing = await menuOf(run, 'Convocation');
  const grey = choosing.menu.find(item => item.label === t('wa.menu'));
  if (!grey || !grey.greyed) run.note('pendant un choix', `« ${t('wa.menu')} » devait être grisé pendant un choix (${JSON.stringify(grey)})`);
  await run.page.click(...await run.page.run(centerOfMenuItem, t('wa.menu')));
  await run.expect('pendant un choix', 'le clic devait dire pourquoi', now => now.notices.at(-1) === t('ex.choose.newOff'));
  await run.page.press('Escape');
  await run.page.run(() => window.__explorer.exitChoice());
}

// Les nouveautés que la cloche range : trois modifications de « Convocation », un commentaire d'« Émargement ».
const news = (keys, at) => [
  { cle: `modifie|${keys.a}|3`, type: 'modifie', cible: keys.a, nom: 'Convocation', par: 'camille.durand@example.com', quand: at - 60, lu: false },
  { cle: `modifie|${keys.a}|2`, type: 'modifie', cible: keys.a, nom: 'Convocation', par: 'marc@example.com', quand: at - 3600, lu: false },
  { cle: `modifie|${keys.a}|1`, type: 'modifie', cible: keys.a, nom: 'Convocation', par: 'camille.durand@example.com', quand: at - 90000, lu: false },
  { cle: `commentaire|${keys.b}|5`, type: 'commentaire', cible: keys.b, nom: 'Émargement', par: 'marc@example.com', quand: at - 7200, lu: false },
];

async function bellFold(run, t) {
  await run.reset();
  const keys = await run.page.run(() => ({ a: window.__fileKey('Convocation'), b: window.__fileKey('Émargement') }));
  const items = news(keys, Math.floor(Date.now() / 1000));
  await run.page.run(list => window.__given(list), items);
  await run.clickSelector('.tb-bell');
  const opened = await until(run.page, facts => facts && facts.lines.length > 0);
  if (!opened) { run.note('la cloche', 'le menu de la cloche devait s\'ouvrir'); return; }
  const mothers = opened.lines.filter(line => line.mother);
  const wanted = t('nt.group.modifie', { n: 3, name: 'Convocation' });
  if (mothers.length !== 1 || mothers[0].label !== wanted || mothers[0].expanded !== 'false') run.note('ligne mère', `une ligne mère « ${wanted} », repliée, devait être là (${JSON.stringify(mothers)})`);
  const single = opened.lines.find(line => line.label === t('nt.ev.commentaire', { name: 'Émargement', by: 'marc@example.com' }));
  if (!single || single.mother) run.note('une seule nouveauté', 'une seule nouveauté d\'un fichier devait rester une ligne simple, sans repli');
  const details = opened.lines.filter(line => line.child);
  if (details.length !== 3 || details.some(line => line.shown)) run.note('détail replié', `les trois détails devaient exister et rester cachés tant que la ligne mère est repliée (${JSON.stringify(details)})`);
  if (!mothers[0] || !mothers[0].title) run.note('ligne mère', 'la ligne mère devait dire par une infobulle qu\'un clic montre le détail');

  // Un clic déplie, sans fermer le menu.
  await run.page.click(...await run.page.run(centerOfMenuItem, wanted));
  const open = await until(run.page, facts => facts && facts.lines.some(line => line.child && line.shown));
  const shown = open ? open.lines.filter(line => line.child && line.shown) : [];
  const mother = open && open.lines.find(line => line.mother);
  if (shown.length !== 3 || !mother || mother.expanded !== 'true') run.note('déplier', `un clic sur la ligne mère devait montrer les trois détails et la dire dépliée (${JSON.stringify(open && open.lines.filter(line => line.mother || line.child))})`);
  if (mother && shown.some(line => line.left < mother.left + 8)) run.note('déplier', `le détail devait être en retrait de la ligne mère (${JSON.stringify([mother.left, shown.map(line => line.left)])})`);
  if (shown.some(line => !line.hint || line.height < 24)) run.note('déplier', `chaque détail devait dire quand, sur une ligne d'au moins 24 px (${JSON.stringify(shown)})`);
  if (shown.length && shown[0].label !== t('nt.child.modifie', { by: 'camille.durand@example.com' })) run.note('déplier', `le détail devait dire qui a modifié, le plus récent d'abord (${shown[0].label})`);
  if (open && (open.box.l < 0 || open.box.t < 0 || open.box.r > open.page.w + 1 || open.box.b > open.page.h + 1)) run.note('déplier', `le menu déplié devait tenir dans la page (${JSON.stringify(open.box)})`);
  if (open && open.cut.length) run.note('déplier', `aucun texte ne devait être coupé (${open.cut.join(' ; ')})`);
  if (open && open.scrolls && open.box.b < open.page.h - 4) run.note('déplier', 'le menu ne devait défiler que s\'il remplit la page');
  const fits = await run.page.run(menuFits);
  if (fits.length) run.note('déplier', `le menu devait tenir dans la page, le nom sans toucher l'heure (${fits.join(' ; ')})`);

  // Au clavier : ← replie, → déplie.
  await run.page.press('ArrowLeft');
  const folded = await until(run.page, facts => facts && facts.lines.every(line => !line.child || !line.shown));
  if (!folded || folded.lines.some(line => line.child && line.shown)) run.note('au clavier', '← sur la ligne mère devait replier le détail');
  await run.page.press('ArrowRight');
  const unfolded = await until(run.page, facts => facts && facts.lines.filter(line => line.child && line.shown).length === 3);
  if (!unfolded || unfolded.lines.filter(line => line.child && line.shown).length !== 3) run.note('au clavier', '→ sur la ligne mère devait déplier le détail');
  await run.page.press('ArrowDown');
  const inside = await until(run.page, facts => facts && facts.focus === t('nt.child.modifie', { by: 'camille.durand@example.com' }));
  if (!inside || inside.focus !== t('nt.child.modifie', { by: 'camille.durand@example.com' })) run.note('au clavier', `↓ devait entrer dans le détail (le clavier est sur « ${inside && inside.focus} »)`);

  // Un clic sur un détail : le fichier s'ouvre, toutes ses nouveautés (et elles seules) se marquent lues, le menu se ferme.
  const second = unfolded ? unfolded.lines.filter(line => line.child)[1] : null;
  if (second) await run.page.click(...await run.page.run(centerOfMenuItem, second.label));
  const done = await run.page.run(afterClick);
  const marked = JSON.parse(done.marked).flat().sort();
  const expected = items.filter(item => item.cible === keys.a).map(item => item.cle).sort();
  if (JSON.stringify(marked) !== JSON.stringify(expected)) run.note('un clic sur un détail', `les trois nouveautés de « Convocation », et elles seules, devaient être marquées lues (${JSON.stringify(marked)})`);
  if (done.opened !== 'Convocation') run.note('un clic sur un détail', `« Convocation » devait s'ouvrir (${done.opened})`);
  if (done.menu) run.note('un clic sur un détail', 'le menu devait se fermer après le clic');
}

// Les mesures de « Suivre » et de la cloche repliable, dans la langue de la page ; rend les écarts { kind, text }.
export async function suivreProblems(page, language, tag) {
  const found = [];
  const t = createI18n(language).t;
  const run = new Run(page, tag, found, 'suivre et cloche repliable');
  for (const step of [followFromMenu, greyed, bellFold]) {
    try {
      await step(run, t);
    } catch (error) {
      run.note('geste impossible', `${step.name} : ${String(error.message).slice(0, 200)}`);
      await page.press('Escape').catch(() => {});
    }
    await run.reset();
  }
  return found;
}
