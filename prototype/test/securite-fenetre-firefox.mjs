// La fenêtre « Sécurité » (Réglages › Sécurité…) sous Firefox (règle du 03/11 : toute nouvelle interface ajoute ses mesures à test/interfaces-firefox.test.mjs). La vraie fenêtre, ouverte à la vraie souris
// (test/pages/explorateur.js : `window.__dependencies`, le vrai catalogue et le vrai relevé, ECharts avec l'avis des essais, `window.__carried` et `window.__security`). À mesurer à 700 × 400 : la
// fenêtre tient dans la page sans ascenseur horizontal ni bouton qui déborde ; l'aperçu d'abord ; les volets s'ouvrent et se ferment ; la recherche et « En retard » filtrent ; un détail s'ouvre en haut,
// son choix « En ligne | Figée » s'écrit, « Désactiver » puis « Annuler » rendent le document tel qu'il était, la copie se vérifie, le signalement s'enregistre ; le retour rend la ligne ; « Toutes les
// vérifications » s'ouvre ; Échap revient d'un détail puis ferme. « Audit » : la note, ses parties, un constat déplié, Échap. « Accès » : le bandeau, une carte ouverte à la fois ; « Accès d'une personne » ferme la fenêtre et ouvre son écran.
import { createI18n } from '../js/i18n/i18n.js';
import { Run, closeLeftOpen, delay } from './corbeille-firefox.mjs';
import { centerOfMenuItem } from './copier-firefox.mjs';

// Ce que la page montre de la fenêtre (`modal` null quand elle est fermée).
function state() {
  const text = node => (node ? node.textContent.replace(/\s+/g, ' ').trim() : null);
  const modal = document.querySelector('.mod.dp');
  if (!modal) return { modal: null, asked: window.__personAsked || 0 };
  const box = modal.getBoundingClientRect();
  const body = modal.querySelector('.dp-body');
  const shown = node => Boolean(node) && node.getBoundingClientRect().height > 0 && getComputedStyle(node).visibility !== 'hidden';
  const over = node => { const at = node.getBoundingClientRect(); return at.width > 0 && (at.right > box.right + 1 || at.left < box.left - 1); };
  const cut = node => node.scrollWidth > node.clientWidth + 1;
  const detail = [...modal.querySelectorAll('.sc-lib-view')].find(shown) || null;
  const active = document.activeElement;
  const memory = window.__dependencyMemory.value.publipostage || {};
  return { asked: window.__personAsked || 0, modal: {
    banner: text(modal.querySelector('.sc-banner')), cards: [...modal.querySelectorAll('.sc-acc-head')].filter(shown).map(head => [head.dataset.fk, head.getAttribute('aria-expanded')]),
    lines: [...modal.querySelectorAll('.sc-acc-lines li')].filter(shown).length, cardsOver: [...modal.querySelectorAll('.sc-acc-head, .sc-pill, .sc-acc-lines li')].filter(shown).some(over),
    person: shown(modal.querySelector('[data-fk="sc-person"]')), exporter: shown(modal.querySelector('[data-fk="dep-export"]')),
    audit: [...modal.querySelectorAll('.sc-aud-app')].filter(shown).map(app => [app.dataset.app, app.getAttribute('aria-current') === 'true']), sum: text(modal.querySelector('.sc-aud-sum')),
    parts: [...modal.querySelectorAll('.sc-aud-part')].filter(shown).length, finds: [...modal.querySelectorAll('.sc-aud-find')].filter(shown).map(head => head.getAttribute('aria-expanded')),
    said: [...modal.querySelectorAll('.sc-aud-text')].filter(shown).length, auditOver: [...modal.querySelectorAll('.sc-aud-app, .sc-aud-part, .sc-aud-find, .sc-aud-sum, .sc-aud-title')].filter(shown).some(over),
    moving: document.getAnimations().some(animation => animation.playState === 'running'), // une vue qui glisse fausse les mesures de place
    tab: (modal.querySelector('[role="tab"][aria-selected="true"]') || { dataset: {} }).dataset.fk || null,
    rows: [...modal.querySelectorAll('.sc-row')].filter(shown).map(row => ({ fk: row.dataset.fk, state: row.dataset.state || null, sub: text(row.querySelector('.sc-sub')),
      cut: [...row.querySelectorAll('strong, .sc-sub')].filter(cut).length, over: over(row) })),
    volets: [...modal.querySelectorAll('.sc-volet-head')].filter(shown).map(head => [head.dataset.fk, head.getAttribute('aria-expanded')]),
    detail: detail ? { title: text(detail.querySelector('h3')), source: (detail.querySelector('.dp-seg input:checked') || { dataset: {} }).dataset.source || null,
      integrity: text(detail.querySelector('.dp-integrity')), save: Boolean(detail.querySelector('[data-fk="sc-save"]')), wide: [...detail.querySelectorAll('button, .dp-seg, h3')].some(over) } : null,
    checks: [...modal.querySelectorAll('.dp-sec-app')].filter(shown).length, note: text(modal.querySelector('.mod-note')), undo: shown(modal.querySelector('[data-fk="sc-undo"]')),
    late: (modal.querySelector('[data-fk="dep-filter-late"]') || { getAttribute: () => null }).getAttribute('aria-pressed'),
    focus: active && modal.contains(active) ? (active.dataset.fk || active.id || null) : null, scrolled: Math.round(body.scrollTop),
    inPage: box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth + 1 && box.bottom <= window.innerHeight + 1, hscroll: body.scrollWidth > body.clientWidth + 1,
    outside: [...modal.querySelectorAll('.mod-head *, .mod-foot *')].filter(node => shown(node) && over(node)).map(node => node.className || node.tagName).slice(0, 5),
    extensions: memory.extensions || [], mode: (memory.modes || {}).graphique || null, saved: window.__saved.map(file => file.name),
  } };
}

// Le centre d'un élément, amené à l'écran (null s'il n'existe pas).
const centerOf = selector => { const node = document.querySelector(selector); if (!node) return null; node.scrollIntoView({ block: 'nearest' }); const box = node.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; };
const settingsAt = () => { const box = document.querySelector('button use[href="#i-sliders"]').closest('button').getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; };

// Les gestes d'une mesure : attendre un état (au plus 4 s, sinon un écart), cliquer à la vraie souris (après la glissade des vues).
function gestures(page, run) {
  const snap = () => page.run(state);
  const expect = async (kind, what, test) => {
    const met = now => test(now) && !(now.modal && now.modal.moving);
    let now = await snap();
    for (let i = 0; i < 55 && !met(now); i += 1) { await delay(75); now = await snap(); }
    if (!met(now)) run.note(kind, `${what} (état : ${JSON.stringify(now).slice(0, 600)})`);
    return now;
  };
  const click = async selector => {
    await delay(280);
    const at = await page.run(centerOf, selector);
    if (!at) { run.note('élément introuvable', selector); return; }
    await page.click(...at);
  };
  return { expect, click };
}

// La liste : volets, recherche, « En retard ».
async function listSteps(page, run, { expect, click }) {
  await click('[data-fk="dep-view-tab-libs"]');
  const list = await expect('la liste', 'l\'onglet « Bibliothèques » devait montrer les lignes et les volets fermés, ECharts avec sa faille', s => s.modal && s.modal.tab === 'dep-view-tab-libs'
    && s.modal.rows.some(row => /echarts/.test(row.sub) && row.state === 'flaw') && s.modal.volets.length >= 3 && s.modal.volets.every(([, open]) => open === 'false'));
  if (!list.modal) return;
  if (list.modal.rows.some(row => row.cut || row.over) || list.modal.hscroll || list.modal.outside.length) run.note('déborde', `une ligne ou un bouton déborde (${JSON.stringify(list.modal.rows.filter(row => row.cut || row.over))} ${list.modal.outside.join(', ')})`);
  await click('[data-fk="sc-volet-onuse"]');
  await expect('le volet', '« Chargées à l\'usage » devait s\'ouvrir avec ses lignes', s => s.modal.volets.some(([fk, open]) => fk === 'sc-volet-onuse' && open === 'true') && s.modal.rows.length > list.modal.rows.length);
  await click('[data-fk="sc-volet-onuse"]');
  await expect('le volet', 'un second clic devait le refermer', s => s.modal.volets.some(([fk, open]) => fk === 'sc-volet-onuse' && open === 'false') && s.modal.rows.length === list.modal.rows.length);
  await click('[data-fk="dep-search"]');
  await page.press(...'echarts');
  await expect('la recherche', 'la recherche « echarts » ne devait laisser que sa ligne', s => s.modal.rows.length === 1 && /echarts/.test(s.modal.rows[0].sub));
  await page.press(...Array(7).fill('Backspace'));
  await click('[data-fk="dep-filter-late"]');
  await expect('« En retard »', '« En retard » ne devait montrer que des lignes en retard ou en faille', s => s.modal.late === 'true' && s.modal.rows.length > 0 && s.modal.rows.every(row => ['newer', 'flaw'].includes(row.state)));
  await click('[data-fk="dep-filter-all"]');
  await expect('« Toutes »', '« Toutes » devait rendre la liste entière', s => s.modal.late === 'false' && s.modal.rows.length === list.modal.rows.length);
}

// Le détail d'ECharts : en haut, la source, désactiver puis annuler, vérifier, signaler, revenir.
async function detailSteps(page, t, run, { expect, click }) {
  const row = await page.run(state);
  const chart = row.modal.rows.find(each => /echarts/.test(each.sub));
  if (!chart) return;
  await click(`[data-fk="${chart.fk}"]`);
  const open = await expect('le détail', 'le détail d\'ECharts devait s\'ouvrir en haut, le clavier sur son titre, « En ligne » choisi', s => s.modal.detail && s.modal.scrolled === 0 && s.modal.focus === 'sc-point-title' && s.modal.detail.source === 'cdn' && s.modal.detail.save);
  if (!open.modal || !open.modal.detail) return;
  if (open.modal.detail.wide || open.modal.hscroll) run.note('déborde', 'le détail déborde de la fenêtre');
  await click('.sc-lib-view .dp-seg label:has([data-source="vendorise"])');
  await expect('« Figée »', 'choisir « Figée » devait écrire le mode', s => s.modal.mode === 'vendorise' && s.modal.detail.source === 'vendorise');
  await click('[data-fk^="sc-switch-publipostage-graphique"]');
  await expect('désactiver', '« Désactiver » devait retirer l\'extension et proposer « Annuler »', s => !s.modal.extensions.includes('graphique') && s.modal.undo);
  await click('[data-fk="sc-undo"]');
  await expect('annuler', '« Annuler » devait remettre l\'extension avec son choix', s => s.modal.extensions.includes('graphique') && s.modal.mode === 'vendorise');
  await click('.sc-lib-view .dp-seg label:has([data-source="cdn"])');
  await expect('« En ligne »', 'revenir « En ligne » devait retirer le mode écrit', s => s.modal.mode === null);
  await click('[data-fk="sc-audit"]');
  await click('[data-fk^="dep-verify-"]');
  await expect('vérifier la copie', `la copie devait être dite intacte`, s => s.modal.detail.integrity === t('dep.d.ok'));
  await click('[data-fk="sc-save"]');
  await expect('le signalement', 'le signalement de la faille devait s\'enregistrer', s => s.modal.saved.some(name => /^signalement-echarts-.*\.txt$/.test(name)));
  await click('[data-fk="sc-back"]');
  await expect('le retour', 'le retour devait rendre la liste, le clavier sur la ligne', s => !s.modal.detail && s.modal.focus === chart.fk);
}

// « Accès » : le bandeau et les cartes (Publipostage+ et GFS), une seule ouverte à la fois ; « Accès d'une personne » ferme et ouvre son écran (la page de mesure le compte).
async function accessSteps(page, t, run, { expect, click }) {
  const opened = (now, fk) => now.modal.cards.every(([key, open]) => open === String(key === fk));
  await click('[data-fk="dep-view-tab-access"]');
  const start = await expect('« Accès »', 'l\'onglet devait montrer le bandeau, deux cartes fermées, « Accès d\'une personne » et pas l\'export', s => s.modal && s.modal.banner && s.modal.banner.includes(t('secw.acc.all'))
    && s.modal.cards.length === 2 && opened(s, null) && s.modal.lines === 0 && s.modal.person && !s.modal.exporter);
  if (!start.modal) return;
  if (start.modal.cardsOver || start.modal.hscroll || start.modal.outside.length) run.note('déborde', `« Accès » déborde (${start.modal.outside.join(', ')})`);
  await click('[data-fk="sc-acc-publipostage"]');
  await expect('une carte', 'la carte de Publipostage+ devait s\'ouvrir avec ses phrases', s => opened(s, 'sc-acc-publipostage') && s.modal.lines >= 4 && !s.modal.cardsOver && !s.modal.hscroll);
  await click('[data-fk="sc-acc-gfs"]');
  await expect('une à la fois', 'ouvrir la carte de GFS devait refermer l\'autre, le clavier sur son titre', s => opened(s, 'sc-acc-gfs') && s.modal.focus === 'sc-acc-gfs');
  await click('[data-fk="sc-acc-gfs"]'); // le clavier sur une carte se mesure dans labo/run-dependances.mjs : ici, les touches envoyées n'activent pas un bouton
  await expect('refermer', 'un second clic devait refermer la carte', s => opened(s, null) && s.modal.lines === 0);
  await click('[data-fk="sc-person"]');
  await expect('« Accès d\'une personne »', 'la fenêtre devait se fermer et l\'écran des personnes s\'ouvrir, une fois', s => s.modal === null && s.asked === 1);
}

// « Audit » : GFS d'abord avec son anneau et ses six parties ; une partie montre ses constats, un constat se déplie ; Échap rend la note ; une autre app montre la sienne.
async function auditSteps(page, t, run, { expect, click }) {
  await click('[data-fk="dep-view-tab-audit"]');
  const start = await expect('« Audit »', 'l\'onglet devait montrer GFS choisi, sa note et ses six parties, sans export', s => s.modal && s.modal.audit.length === 2 && s.modal.audit[0][0] === 'gfs' && s.modal.audit[0][1]
    && s.modal.parts === 6 && /\d{4}/.test(s.modal.sum) && !s.modal.exporter && !s.modal.person);
  if (!start.modal) return;
  if (start.modal.auditOver || start.modal.hscroll || start.modal.outside.length) run.note('déborde', `« Audit » déborde (${start.modal.outside.join(', ')})`);
  await click('[data-fk="sc-aud-part-C"]');
  const part = await expect('une partie', 'la « Sécurité du code » devait montrer ses constats fermés, le clavier sur le retour', s => s.modal.parts === 0 && s.modal.finds.length >= 3 && s.modal.finds.every(open => open === 'false')
    && s.modal.focus === 'sc-aud-back');
  if (!part.modal || !part.modal.finds.length) return;
  await click('[data-fk="sc-aud-find-C-GRIST-03"]');
  await expect('un constat', 'le constat devait se déplier avec sa phrase et l\'avis de GFS', s => s.modal.finds.filter(open => open === 'true').length === 1 && s.modal.said === 1 && !s.modal.auditOver && !s.modal.hscroll);
  await page.press('Escape');
  await expect('Échap dans une partie', 'Échap devait rendre la note sans fermer, le clavier sur la partie', s => s.modal && s.modal.parts === 6 && s.modal.focus === 'sc-aud-part-C');
  await click('[data-fk="sc-aud-app-publipostage"]');
  await expect('une app', 'Publipostage+ devait montrer sa note', s => s.modal.parts === 6 && s.modal.audit.some(([app, on]) => app === 'publipostage' && on));
}

export async function securiteFenetreProblems(page, language, tag) {
  const found = [];
  const { t } = createI18n(language);
  const run = new Run(page, tag, found, 'fenêtre « Sécurité »');
  const hands = gestures(page, run);
  const { expect, click } = hands;
  const openFromMenu = async () => {
    await page.click(...await page.run(settingsAt));
    await page.until(() => document.querySelector('.menu') !== null, [], 1500);
    await page.click(...await page.run(centerOfMenuItem, t('secw.menu')));
  };
  try {
    await page.run(() => { window.__resetSettings(); window.__saved = []; window.__personAsked = 0; window.__dependencyBlocked = null; window.__carried = true; window.__security = true; });
    await openFromMenu();
    const start = await expect('ouverture', 'la fenêtre devait s\'ouvrir sur l\'aperçu, le clavier sur son onglet', s => s.modal && s.modal.tab === 'dep-view-tab-overview' && s.modal.focus === 'dep-view-tab-overview');
    if (!start.modal) return found;
    if (!start.modal.inPage || start.modal.hscroll || start.modal.outside.length) run.note('déborde', `l'aperçu déborde (${start.modal.outside.join(', ')})`);
    await listSteps(page, run, hands);
    await detailSteps(page, t, run, hands);
    await click('[data-fk="dep-view-tab-overview"]');
    await click('[data-fk="dep-view-security"]');
    await expect('les vérifications', '« Toutes les vérifications » devait montrer les apps règle par règle', s => s.modal.checks >= 2);
    await page.press('Escape');
    await expect('Échap dans un détail', 'Échap devait revenir à l\'aperçu sans fermer', s => s.modal && s.modal.checks === 0 && s.modal.tab === 'dep-view-tab-overview');
    await page.press('Escape');
    await expect('Échap', 'Échap devait fermer la fenêtre', s => s.modal === null);
    await openFromMenu();
    await auditSteps(page, t, run, hands);
    await accessSteps(page, t, run, hands);
  } catch (error) {
    run.note('mesure interrompue', String(error.message).slice(0, 200));
  } finally {
    await closeLeftOpen(page);
    await page.run(() => { window.__carried = false; window.__security = false; window.__saved = []; }).catch(() => {});
  }
  return found;
}
