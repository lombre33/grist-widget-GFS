// Les liens fonctionnels de l'organigramme de l'annuaire sous Firefox (demande du porteur du 08/12, d'après l'organigramme DIESE : « lien fonctionnel » en pointillés, appui en trait plein ;
// le lien relie une personne à une STRUCTURE et à une autre PERSONNE ; règle du 03/11 : toute nouvelle interface ajoute ses mesures à test/interfaces-firefox.test.mjs). La vraie fenêtre
// sur un faux Grist en mémoire (test/pages/annuaire.js, `?orglinks=1`), à 700 × 400, à la vraie souris. Dans l'organigramme des structures, avec puis sans le bouton « Personnes » : les cartes
// posées à côté des structures (sept), leur cadre en pointillés ou en trait plein, les traits (treize : sept vers les structures, six entre personnes, huit en pointillés et cinq pleins),
// aucune carte posée sur une autre, la légende (quatre traits, lisible, dans la page), un clic sur une carte posée qui la choisit, aucun repère en double, le contraste de chaque texte.
// Chez les responsables : les six traits entre personnes, sans carte posée. Puis le réglage de l'onglet « Relations » : le trait de chaque relation, « Ajouter un lien à une structure », la
// colonne choisie dans la liste, le trait, et l'enregistrement qui dessine les cartes.
import { Run, delay } from './corbeille-firefox.mjs';
import { snapshot, centre } from './annuaire-organigramme-firefox.mjs';
import { createI18n } from '../js/i18n/i18n.js';

const FAMILY = 'organigramme (liens fonctionnels)';
const PEOPLE = '[data-fk="people"], .an-org-tools [data-fk]:nth-child(2)';
const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;

// Ce que les liens montrent, mesuré dans la page.
function linksSnapshot() {
  const canvas = document.querySelector('.an-org-canvas');
  if (!canvas) return null;
  const box = node => { const r = node.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
  const rgb = value => (value.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
  const light = ([r, g, b]) => { const f = c => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const x = light(a); const y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const sides = [...canvas.querySelectorAll('.an-ocw.is-side')].map(wrap => ({ name: wrap.querySelector('.an-oc-title').textContent.trim(), line: wrap.dataset.line,
    border: getComputedStyle(wrap.querySelector('.an-oc')).borderTopStyle, box: box(wrap), fk: wrap.querySelector('.an-oc').dataset.fk, pressed: wrap.querySelector('.an-oc').getAttribute('aria-pressed') }));
  const wrappers = [...canvas.querySelectorAll('.an-ocw')].map(wrap => ({ side: wrap.classList.contains('is-side'), box: box(wrap), name: wrap.querySelector('.an-oc-title').textContent.trim() }));
  const paths = [...canvas.querySelectorAll('.an-lines path.an-fl')].map(path => ({ line: path.dataset.line, dash: getComputedStyle(path).strokeDasharray, width: getComputedStyle(path).strokeWidth }));
  const legend = document.querySelector('.an-org-legend');
  const surface = legend ? rgb(getComputedStyle(legend).backgroundColor) : [255, 255, 255];
  const items = legend && !legend.hidden ? [...legend.querySelectorAll('.an-lg')].map(item => ({ text: item.textContent.trim(), line: item.querySelector('path').dataset.line,
    dash: getComputedStyle(item.querySelector('path')).strokeDasharray, ratio: ratio(rgb(getComputedStyle(item).color), surface) })) : [];
  const fks = [...canvas.querySelectorAll('[data-fk]')].map(node => node.dataset.fk);
  return { sides, wrappers, paths, items, legend: legend && !legend.hidden ? box(legend) : null, scroll: box(document.querySelector('.an-org-scroll')), org: box(document.querySelector('.an-org')),
    doubles: fks.filter((fk, at) => fks.indexOf(fk) !== at), classes: canvas.className };
}

async function load(page, { language, width, mode, look, links = '1' }) {
  const base = await page.run(() => `${location.origin}${location.pathname}`);
  await page.goto(`${base}?${new URLSearchParams({ lang: language, orglinks: links, orglook: JSON.stringify(look) })}`);
  await page.run(() => window.__ready);
  await page.view({ width, scale: 1, mode });
  await page.run(() => { void window.__annuaire.open(); });
  await page.until(() => document.querySelector('.mod.an .an-person') !== null);
}

const clicker = (page, run) => async selector => {
  const at = await centre(page, selector);
  if (!at) { run.note('introuvable', `${selector} n'est pas dans la page`); return false; }
  await page.click(...at);
  await delay(250);
  return true;
};

// Ce que doivent montrer les liens, dans l'organigramme des structures.
function sideProblems(snap, texts, note) {
  if (snap.sides.length !== 7) note('cartes posées', `${snap.sides.length} cartes posées à côté des structures (sept attendues : cinq liens fonctionnels, deux appuis)`);
  for (const side of snap.sides) {
    const want = side.line === 'dashed' ? 'dashed' : 'solid';
    if (side.border !== want) note('cadre', `la carte posée de « ${side.name} » (${side.line}) a un cadre « ${side.border} » (${want} attendu)`);
  }
  if (snap.sides.filter(side => side.line === 'dashed').length !== 5 || snap.sides.filter(side => side.line === 'solid').length !== 2) note('cadre', 'cinq cartes en pointillés et deux pleines attendues');
  for (const side of snap.sides) for (const other of snap.wrappers) if (!(other.side && other.name === side.name && other.box.left === side.box.left && other.box.top === side.box.top) && overlap(side.box, other.box)) note('chevauchement', `la carte posée de « ${side.name} » recouvre « ${other.name} »`);
  const dashed = snap.paths.filter(path => path.line === 'dashed');
  const solid = snap.paths.filter(path => path.line === 'solid');
  if (snap.paths.length !== 13 || dashed.length !== 8 || solid.length !== 5) note('traits', `${snap.paths.length} traits de lien (${dashed.length} pointillés, ${solid.length} pleins ; treize, huit et cinq attendus)`);
  if (dashed.some(path => !/6px,? 4px/.test(path.dash))) note('traits', `un trait en pointillés n'a pas son tireté (${[...new Set(dashed.map(path => path.dash))].join(' / ')})`);
  if (solid.some(path => path.dash !== 'none')) note('traits', `un trait plein est tireté (${[...new Set(solid.map(path => path.dash))].join(' / ')})`);
  if (snap.doubles.length) note('repères', `des repères en double : ${[...new Set(snap.doubles)].slice(0, 3).join(', ')}`);
  for (const bad of texts.filter(each => each.ratio < 4.5)) note('contraste', `le texte « ${bad.text} » est trop pâle (contraste ${bad.ratio.toFixed(2)}, 4,5 attendu)`);
}

function legendProblems(snap, wanted, note) {
  const found = snap.items.map(item => item.text).sort();
  if (JSON.stringify(found) !== JSON.stringify([...wanted].sort())) note('légende', `la légende dit « ${found.join(' ; ')} » (« ${[...wanted].join(' ; ')} » attendu)`);
  for (const item of snap.items) {
    const dashed = /6px,? 4px/.test(item.dash);
    if (dashed !== (item.line === 'dashed')) note('légende', `le petit trait de « ${item.text} » ne dit pas son trait (${item.line}, tireté ${item.dash})`);
    if (item.ratio < 4.5) note('contraste', `le texte de la légende « ${item.text} » est trop pâle (${item.ratio.toFixed(2)})`);
  }
  if (!snap.legend) { if (wanted.length) note('légende', 'la légende ne se voit pas'); return; }
  if (snap.legend.left < snap.org.left - 1 || snap.legend.right > snap.org.right + 1 || snap.legend.bottom > snap.org.bottom + 1 || snap.legend.top < snap.scroll.top - 1) {
    note('légende', 'la légende sort de l\'organigramme');
  }
  if (snap.legend.top < snap.scroll.bottom - 1) note('légende', `la légende recouvre le bas du dessin (${(snap.scroll.bottom - snap.legend.top).toFixed(1)} px) : la dernière rangée serait cachée`);
}

// Les traits et les cartes de chaque organigramme, deux apparences : celle de départ, et la Vitrine à bandeau d'une seule teinte avec les personnes dans la carte.
async function drawingProblems(ctx, setup) {
  const { page } = ctx;
  for (const entry of [{ name: 'apparence d\'aujourd\'hui', look: {}, people: false }, { name: 'Vitrine à bandeau d\'une seule teinte, avec les personnes', look: { style: 'vitrine', banner: true, inside: true, color: 'single', tint: 'teal', lineColor: true }, people: true },
    { name: 'de gauche à droite', look: { flow: 'right' }, people: false },
    { name: 'de gauche à droite, Vitrine à bandeau, avec les personnes', look: { flow: 'right', style: 'vitrine', banner: true, inside: true, color: 'single', tint: 'teal', lineColor: true }, people: true }]) {
    const scoped = ctx.scope(entry.name);
    await load(page, { ...setup, look: entry.look });
    const click = clicker(page, scoped);
    if (!await click('[data-fk="v:org"]')) continue;
    if (entry.people) await click(PEOPLE);
    const snap = await page.run(linksSnapshot);
    if (!snap) { scoped.note('organigramme', 'ne s\'affiche pas'); continue; }
    sideProblems(snap, (await page.run(snapshot)).texts, (kind, text) => scoped.note(kind, text));
    legendProblems(snap, setup.legend, (kind, text) => scoped.note(kind, text));
    const target = snap.sides.find(side => side.name === 'Camille Durand');
    if (target && await click(`[data-fk="${target.fk}"]`)) {
      const after = await page.run(linksSnapshot);
      if (!after.sides.some(side => side.name === 'Camille Durand' && side.pressed === 'true')) scoped.note('clic', 'un clic sur la carte posée de « Camille Durand » ne la choisit pas');
      await click('[data-fk="side-x"]');
    }
  }
  for (const flow of ['down', 'right']) {
    const managers = ctx.scope(`chez les responsables${flow === 'right' ? ', de gauche à droite' : ''}`);
    await load(page, { ...setup, look: flow === 'right' ? { flow } : {} });
    const click = clicker(page, managers);
    if (!await click('[data-fk="v:org"]') || !await click('[data-fk="om:managers"]')) return;
    const snap = await page.run(linksSnapshot);
    if (snap.sides.length) managers.note('cartes posées', 'des cartes posées à côté de structures chez les responsables : il n\'y en a pas');
    if (snap.paths.length !== 6 || snap.paths.filter(path => path.line === 'solid').length !== 3) managers.note('traits', `${snap.paths.length} traits entre personnes (six attendus, dont trois pleins)`);
    legendProblems(snap, setup.managersLegend, (kind, text) => managers.note(kind, text));
  }
}

// Le réglage : le trait de chaque relation, « Ajouter un lien à une structure », la colonne dans la liste, le trait, l'enregistrement.
async function settingProblems(ctx, t, setup) {
  const { page } = ctx;
  const run = ctx.scope('réglage');
  await load(page, { ...setup, look: {}, links: 'doc' });
  const click = clicker(page, run);
  const state = () => page.run(() => {
    const read = fk => { const node = document.querySelector(`[data-fk="${fk}"]`); return node ? { pressed: node.getAttribute('aria-pressed'), off: node.getAttribute('aria-disabled') === 'true' } : null; };
    const modal = document.querySelector('.mod.an-set');
    return { rk: ['0', '1'].flatMap(at => ['none', 'dashed', 'solid'].map(line => [`rk:${at}:${line}`, read(`rk:${at}:${line}`)])), sk: ['dashed', 'solid'].map(line => [`sk:0:${line}`, read(`sk:0:${line}`)]),
      add: read('sl-add'), column: document.querySelector('[data-fk="sp:0"]') ? document.querySelector('[data-fk="sp:0"]').textContent.trim() : null, sideways: modal ? modal.scrollWidth - modal.clientWidth : 0 };
  });
  if (!await click('[data-fk="configure"]') || !await click('[data-fk="tab:relations"]')) return;
  let s = await state();
  if (s.rk.some(([, value]) => !value)) run.note('réglage', 'une relation n\'a pas ses trois boutons de trait (aucun, pointillés, trait plein)');
  if (!s.add || s.add.off) run.note('réglage', '« Ajouter un lien à une structure » est absent ou grisé alors que l\'annuaire a une hiérarchie');
  if (s.sideways > 1) run.note('place', `l'onglet « Relations » déborde de ${s.sideways} px sur le côté`);
  await click('[data-fk="rk:0:solid"]');
  await click('[data-fk="rk:1:dashed"]');
  s = await state();
  const pressed = fk => (s.rk.find(([key]) => key === fk) || [])[1];
  if (!pressed('rk:0:solid') || pressed('rk:0:solid').pressed !== 'true' || !pressed('rk:1:dashed') || pressed('rk:1:dashed').pressed !== 'true') run.note('réglage', 'un clic sur un trait de relation ne le choisit pas');
  await click('[data-fk="sl-add"]');
  await page.until(() => document.querySelector('[data-fk="pick-use:Site"]') !== null).catch(() => run.note('liste', 'la liste des colonnes ne s\'ouvre pas après « Ajouter un lien à une structure »'));
  const offered = await page.run(() => [...document.querySelectorAll('[data-fk^="pick-use:"]')].map(node => node.dataset.fk.slice(9)));
  if (offered.includes('Assistant') || offered.includes('Referents')) run.note('liste', `la liste offre la colonne d'une relation (${offered.join(', ')}) : elle ne sert qu'une fois`);
  if (!offered.includes('Site') || !offered.includes('Appui')) run.note('liste', `la liste n'offre pas les colonnes de texte « Site » et « Appui » (${offered.join(', ')})`);
  await click('[data-fk="pick-use:Site"]');
  await delay(300);
  s = await state();
  if (s.column === null || !s.column.includes('Site')) run.note('réglage', `la colonne choisie ne se voit pas sur la carte du lien (${s.column})`);
  await click('[data-fk="sn:0"]');
  const typed = 'Lien test';
  await page.press(...typed.split(''));
  await click('[data-fk="sk:0:solid"]');
  s = await state();
  if (s.sk.find(([fk]) => fk === 'sk:0:solid')[1].pressed !== 'true') run.note('réglage', 'un clic sur le trait du lien à une structure ne le choisit pas');
  await click('[data-fk="set-save"]');
  await delay(600);
  if (!await click('[data-fk="v:org"]')) return;
  const snap = await page.run(linksSnapshot);
  if (!snap || snap.sides.length !== 5 || snap.sides.some(side => side.border !== 'solid')) run.note('enregistrement', `après « Enregistrer », cinq cartes pleines attendues (${snap ? snap.sides.map(side => `${side.name}:${side.border}`).join(' ') : 'rien'})`);
  const names = snap ? snap.items.map(item => item.text) : [];
  if (!names.includes(typed)) run.note('légende', `la légende ne porte pas le nom du lien tapé (${names.join(' ; ')})`);
  // Dans l'organigramme des structures, une relation ne se dessine qu'entre deux cartes déjà là : « Assistant·e » n'en a aucune sans la colonne « Appui » (Inès et Louis n'y ont pas de carte) et la légende ne la dit pas.
  if (!names.includes('Référent·e') || names.includes('Assistant·e')) run.note('légende', `la légende dit « ${names.join(' ; ')} » (« Référent·e » et « ${typed} » seulement attendus : « Assistant·e » n'a aucun trait dessiné)`);
}

// La page doit être chargée (test/pages/annuaire.js) ; `{ width, mode, language }` dit où l'on est.
export async function liensProblems(page, language, tag, { width, mode }) {
  const found = [];
  const run = new Run(page, tag, found, FAMILY);
  const ctx = { page, scope: name => new Run(page, `${tag}, ${name}`, found, FAMILY) };
  const t = createI18n(language).t;
  // Les noms des relations viennent de la configuration (les mêmes dans les deux langues) ; seul « Appui » est un nom par défaut, dit dans la langue.
  const setup = { language, width, mode, legend: ['Assistant·e', 'Référent·e', 'Rattachement fonctionnel', t('an.org.link.support')], managersLegend: ['Assistant·e', 'Référent·e'] };
  try {
    await drawingProblems(ctx, setup);
    await settingProblems(ctx, t, setup);
  } catch (error) {
    run.note('exception', String(error && error.message ? error.message : error).slice(0, 300));
  }
  return found;
}
