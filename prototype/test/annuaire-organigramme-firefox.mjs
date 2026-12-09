// L'apparence de l'organigramme de l'annuaire sous Firefox (demande du porteur du 08/12 : « laisser quelques options pour personnaliser l'affichage, choix couleur, style… » ;
// règle du 03/11 : toute nouvelle interface ajoute ses mesures à test/interfaces-firefox.test.mjs). La vraie fenêtre sur un faux Grist en mémoire (test/pages/annuaire.js,
// `?orglook=…`), à 700 × 400, à la vraie souris. Pour chaque apparence (celle d'aujourd'hui, le Bandeau d'une seule teinte, le Bandeau par branche en courbes, la Vitrine par étage en
// droits, la Compacte par branche) : la classe de style, l'épaisseur et la teinte des traits, aucune carte posée sur une autre, les personnes DANS le cadre de leur structure (Bandeau),
// le repli au bas du cadre, rien qui sorte de sa carte, le contraste de chaque texte (4,5:1), un clic sur une personne qui la choisit. Puis le réglage : les vignettes, les cases grisées
// avec leur raison, un clic qui choisit et dégrise, et l'enregistrement qui redessine l'organigramme. Lu de gauche à droite (09/12), quatre apparences de plus : les colonnes,
// le repli à droite de la carte, la racine au premier regard.
import { Run, delay } from './corbeille-firefox.mjs';
import { createI18n } from '../js/i18n/i18n.js';

const FAMILY = 'organigramme (apparence)';
const PEOPLE = '[data-fk="people"], .an-org-tools [data-fk]:nth-child(2)';
export const LOOKS = Object.freeze([
  { name: 'celle d\'aujourd\'hui', look: {}, style: 'classic', stroke: 1.5 },
  { name: 'Bandeau, une seule teinte, trait fin', look: { style: 'band', color: 'single', tint: 'teal', weight: 'thin', lineColor: true, nameInk: true }, style: 'band', stroke: 1, tint: 'teal' },
  { name: 'Bandeau par branche, courbes, trait épais', look: { style: 'band', color: 'branch', lines: 'curve', weight: 'thick', lineColor: true, nameInk: true }, style: 'band', stroke: 2.5, colors: 2 },
  { name: 'Vitrine par étage, droits', look: { style: 'vitrine', color: 'level', lines: 'straight', lineColor: true }, style: 'vitrine', stroke: 1.5, colors: 2 },
  { name: 'Compacte par branche, fond en points', look: { style: 'compact', color: 'branch', dots: true, lineColor: true }, style: 'compact', stroke: 1.5, colors: 2, dots: true },
  // Lu de gauche à droite (09/12) : une colonne par étage, le repli à droite de la carte (ou du cadre du Bandeau, à la hauteur de son bandeau).
  { name: 'de gauche à droite, apparence d\'aujourd\'hui', look: { flow: 'right' }, style: 'classic', stroke: 1.5, flow: 'right' },
  { name: 'de gauche à droite, Bandeau une seule teinte', look: { flow: 'right', style: 'band', color: 'single', tint: 'teal', lineColor: true, nameInk: true }, style: 'band', stroke: 1.5,
    tint: 'teal', flow: 'right' },
  { name: 'de gauche à droite, Vitrine par étage, courbes', look: { flow: 'right', style: 'vitrine', color: 'level', lines: 'curve', lineColor: true }, style: 'vitrine', stroke: 1.5, colors: 2,
    flow: 'right' },
  { name: 'de gauche à droite, Compacte par branche, droits', look: { flow: 'right', style: 'compact', color: 'branch', lines: 'straight', lineColor: true }, style: 'compact', stroke: 1.5,
    colors: 2, flow: 'right' },
]);

// Ce que l'organigramme montre, mesuré dans la page.
export function snapshot() {
  const canvas = document.querySelector('.an-org-canvas');
  if (!canvas) return null;
  const box = node => { const r = node.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
  const rgb = value => (value.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
  const alpha = value => { const parts = value.match(/[\d.]+/g) || []; return parts.length > 3 ? Number(parts[3]) : 1; };
  const light = ([r, g, b]) => { const f = c => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const x = light(a); const y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const wrappers = [...canvas.querySelectorAll('.an-ocw')].map(wrap => ({ wrap, person: wrap.classList.contains('is-person'), crew: wrap.classList.contains('has-crew'), box: box(wrap) }));
  const frames = wrappers.filter(each => each.crew);
  // Le fond derrière un texte : celui de la carte, sinon celui du cadre qui la contient (le `::before` du Bandeau), sinon le premier fond d'un ancêtre.
  const backdrop = node => {
    for (let at = node; at && at.nodeType === 1; at = at.parentElement) { const bg = getComputedStyle(at).backgroundColor; if (alpha(bg) > 0.99) return rgb(bg); }
    return [255, 255, 255];
  };
  const behind = (node, wrapper) => {
    const own = getComputedStyle(node.closest('.an-oc')).backgroundColor;
    if (alpha(own) > 0.99) return rgb(own);
    const frame = frames.find(each => each.wrap !== wrapper.wrap && each.box.left <= wrapper.box.left + 1 && each.box.right >= wrapper.box.right - 1 && each.box.top <= wrapper.box.top + 1 && each.box.bottom >= wrapper.box.bottom - 1);
    const pseudo = frame ? getComputedStyle(frame.wrap, '::before').backgroundColor : '';
    return pseudo && alpha(pseudo) > 0.99 ? rgb(pseudo) : backdrop(node);
  };
  const texts = [];
  for (const each of wrappers) {
    const button = each.wrap.querySelector('.an-oc');
    if (button.getAttribute('aria-pressed') === 'true') continue;
    for (const node of button.querySelectorAll('.an-oc-title, .an-oc-sub, .an-oc-head, .an-oc-line, .an-pill')) {
      if (!node.getClientRects().length) continue;
      const bg = alpha(getComputedStyle(node).backgroundColor) > 0.99 ? rgb(getComputedStyle(node).backgroundColor) : behind(node, each);
      texts.push({ text: node.textContent.trim().slice(0, 30), ratio: ratio(rgb(getComputedStyle(node).color), bg) });
    }
  }
  const leaks = wrappers.flatMap(each => {
    const button = each.wrap.querySelector('.an-oc');
    const outer = box(button);
    return [...button.children].filter(child => child.getClientRects().length).map(child => ({ child, r: box(child) })).filter(({ r }) => r.right > outer.right + 1 || r.left < outer.left - 1 || r.bottom > outer.bottom + 1)
      .map(({ child }) => `${button.querySelector('.an-oc-title') ? button.querySelector('.an-oc-title').textContent.trim() : '?'} (${child.className})`);
  });
  const cards = wrappers.filter(each => !each.person).map(each => ({ title: each.wrap.querySelector('.an-oc-title').textContent.trim(), box: each.crew ? each.box : box(each.wrap.querySelector('.an-oc')), tint: each.wrap.dataset.tint || '' }));
  const people = wrappers.filter(each => each.person).map(each => ({ name: each.wrap.querySelector('.an-oc-title').textContent.trim(), box: each.box, id: each.wrap.querySelector('.an-oc').dataset.fk }));
  const paths = [...canvas.querySelectorAll('.an-lines path')].map(path => ({ width: Number(getComputedStyle(path).strokeWidth.replace('px', '')), stroke: getComputedStyle(path).stroke, tint: path.dataset.tint || '', d: path.getAttribute('d') }));
  const folds = [...canvas.querySelectorAll('.an-fold')].map(fold => ({ box: box(fold), id: fold.dataset.id, owner: box(fold.closest('.an-ocw')), card: box(fold.closest('.an-ocw').querySelector('.an-oc')) }));
  const scroll = document.querySelector('.an-org-scroll');
  return { view: box(document.querySelector('.an-org-scroll')), classes: canvas.className, tint: canvas.dataset.tint || '', frames: frames.map(each => ({ ...each.box, fold: each.wrap.querySelector('.an-fold') ? box(each.wrap.querySelector('.an-fold')) : null })), cards, people, paths, folds, texts, leaks, zoom: getComputedStyle(canvas).transform, dots: scroll.classList.contains('is-dots'),
    dotsImage: getComputedStyle(scroll).backgroundImage !== 'none', pressed: [...canvas.querySelectorAll('.an-oc[aria-pressed="true"]')].map(node => node.dataset.fk) };
}

const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
const inside = (inner, outer, slack = 1) => inner.left >= outer.left - slack && inner.right <= outer.right + slack && inner.top >= outer.top - slack && inner.bottom <= outer.bottom + slack;

export async function centre(page, selector) {
  return page.run(sel => { const node = document.querySelector(sel); if (!node) return null; node.scrollIntoView({ block: 'nearest' }); const r = node.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, selector);
}

// Le dessin d'une apparence : la page est rechargée avec elle, l'organigramme des structures s'ouvre avec ses personnes.
async function drawing(page, run, entry, { language, width, mode }) {
  const base = await page.run(() => `${location.origin}${location.pathname}`);
  await page.goto(`${base}?${new URLSearchParams({ lang: language, orglook: JSON.stringify(entry.look) })}`);
  await page.run(() => window.__ready);
  await page.view({ width, scale: 1, mode });
  await page.run(() => { void window.__annuaire.open(); });
  await page.until(() => document.querySelector('.mod.an .an-person') !== null);
  const click = async selector => { const at = await centre(page, selector); if (!at) { run.note('introuvable', `${selector} n'est pas dans la page`); return false; } await page.click(...at); await delay(250); return true; };
  if (!await click('[data-fk="v:org"]')) return null;
  await click(PEOPLE);
  const snap = await page.run(snapshot);
  if (!snap) run.note('organigramme', 'ne s\'affiche pas');
  return { snap, click };
}

function lookProblems(snap, entry, note) {
  if (!snap.classes.split(/\s+/).includes(`is-${entry.style}`)) note('style', `la classe « is-${entry.style} » manque (${snap.classes})`);
  if (!snap.cards.length) { note('organigramme', 'aucune carte'); return; }
  if (entry.tint && snap.tint !== entry.tint) note('teinte', `tout est d'une seule teinte (« ${entry.tint} ») et le dessin porte « ${snap.tint} »`);
  const widths = new Set(snap.paths.map(path => path.width));
  if (widths.size !== 1 || !widths.has(entry.stroke)) note('traits', `l'épaisseur du trait est ${[...widths].join(' / ')} (${entry.stroke} attendu)`);
  if (entry.colors && new Set(snap.paths.map(path => path.stroke)).size < entry.colors) note('traits', `les traits devraient prendre ${entry.colors} teintes au moins, ils en ont ${new Set(snap.paths.map(path => path.stroke)).size}`);
  if (entry.dots !== undefined && snap.dots !== Boolean(entry.dots)) note('fond', 'le fond en points ne suit pas la case');
  if (entry.dots && !snap.dotsImage) note('fond', 'le fond en points n\'a pas d\'image : les points ne se voient pas');
  for (let i = 0; i < snap.cards.length; i++) for (let j = i + 1; j < snap.cards.length; j++) if (overlap(snap.cards[i].box, snap.cards[j].box)) note('chevauchement', `« ${snap.cards[i].title} » et « ${snap.cards[j].title} » se recouvrent`);
  if (snap.leaks.length) note('débordement', `ce qui sort de sa carte : ${[...new Set(snap.leaks)].slice(0, 3).join(' ; ')}`);
  for (const bad of snap.texts.filter(each => each.ratio < 4.5)) note('contraste', `le texte « ${bad.text} » est trop pâle (contraste ${bad.ratio.toFixed(2)}, 4,5 attendu)`);
  if (entry.flow === 'right') flowProblems(snap, entry, note);
  if (entry.style !== 'band') return;
  if (!snap.frames.length) note('cadre', 'aucune structure ne montre ses personnes dans un cadre');
  for (const person of snap.people) {
    const frame = snap.frames.find(each => inside(person.box, each, 3));
    if (!frame) note('cadre', `« ${person.name} » n'est pas dans le cadre de sa structure`);
  }
  for (const frame of snap.frames) {
    if (entry.flow === 'right') continue; // de gauche à droite, le repli est à droite du cadre (`flowProblems`)
    if (frame.fold && (Math.abs(frame.fold.left + frame.fold.width / 2 - (frame.left + frame.width / 2)) > 2 || Math.abs(frame.fold.top + frame.fold.height / 2 - frame.bottom) > 4)) {
      note('repli', 'le bouton de repli n\'est pas au bas du cadre');
    }
  }
}

// De gauche à droite : la classe, des colonnes (les étages), le repli sur le bord droit de la carte (du cadre) à la hauteur de la carte (du bandeau), des traits qui partent à
// l'horizontale, et la racine visible au premier regard (à gauche, centrée en hauteur).
function flowProblems(snap, entry, note) {
  if (!snap.classes.split(/\s+/).includes('flow-right')) note('sens', `la classe « flow-right » manque (${snap.classes})`);
  const lefts = new Set(snap.cards.map(card => Math.round(card.box.left)));
  if (lefts.size < 3) note('colonnes', `${lefts.size} colonne(s) seulement : les étages devraient être des colonnes (trois au moins)`);
  if (!snap.folds.length) note('repli', 'aucun bouton de repli');
  for (const fold of snap.folds) {
    const middle = fold.box.left + fold.box.width / 2;
    if (Math.abs(middle - fold.owner.right) > 3) note('repli', `le bouton de repli n'est pas sur le bord droit de sa carte (${middle.toFixed(1)} au lieu de ${fold.owner.right.toFixed(1)})`);
    const head = fold.card.top + Math.min(fold.card.height, 34 * 1) / 2;
    const at = fold.box.top + fold.box.height / 2;
    if (at < fold.card.top - 1 || at > fold.card.top + fold.card.height + 1 || (entry.style === 'band' && Math.abs(at - head) > 14)) {
      note('repli', 'le bouton de repli n\'est pas à la hauteur de sa carte (de son bandeau pour le style Bandeau)');
    }
  }
  if (!snap.paths.some(path => /H/.test(path.d) || /C/.test(path.d) || /L/.test(path.d))) note('traits', 'aucun trait ne part à l\'horizontale');
  const root = snap.cards.find(card => card.title === 'Annuaire principal');
  if (!root || !inside(root.box, snap.view, 2)) note('premier regard', 'la racine ne se voit pas au premier regard (à gauche du dessin)');
  else if (root.box.left - snap.view.left > 30) note('premier regard', 'la racine n\'est pas calée à gauche');
}

async function interactionProblems(page, run, entry, { snap, click }) {
  const person = snap.people[0];
  if (person) {
    await click(`[data-fk="${person.id}"]`);
    const after = await page.run(snapshot);
    if (!after.pressed.includes(person.id)) run.note('clic', `un clic sur « ${person.name} » ne la choisit pas`);
    await click('[data-fk="side-x"]');
  }
  const count = (await page.run(snapshot)).cards.length;
  const fold = (await page.run(snapshot)).folds[0];
  if (fold && await click(`[data-fk="of:${fold.id}"]`)) {
    const folded = (await page.run(snapshot)).cards.length;
    if (folded >= count) run.note('repli', `replier une branche ne retire aucune carte (${count} → ${folded})`);
    await click(`[data-fk="of:${fold.id}"]`);
  }
}

// Le réglage : les vignettes, les cases grisées, un clic qui choisit, l'enregistrement qui redessine.
async function settingProblems(page, run, t, { language, width, mode }) {
  const base = await page.run(() => `${location.origin}${location.pathname}`);
  await page.goto(`${base}?lang=${language}`);
  await page.run(() => window.__ready);
  await page.view({ width, scale: 1, mode });
  await page.run(() => { void window.__annuaire.open(); });
  await page.until(() => document.querySelector('.mod.an .an-person') !== null);
  const click = async selector => { const at = await centre(page, selector); if (!at) { run.note('introuvable', `${selector} n'est pas dans le réglage`); return false; } await page.click(...at); await delay(200); return true; };
  const state = () => page.run(() => {
    const read = fk => { const node = document.querySelector(`[data-fk="${fk}"]`); return node ? { pressed: node.getAttribute('aria-pressed'), checked: node.getAttribute('aria-checked'), off: node.getAttribute('aria-disabled') === 'true', title: node.title } : null; };
    const modal = document.querySelector('.mod.an-set');
    return { fks: [...document.querySelectorAll('[data-fk^="ox:"]')].map(node => node.dataset.fk), read: Object.fromEntries([...document.querySelectorAll('[data-fk^="ox:"]')].map(node => [node.dataset.fk, read(node.dataset.fk)])),
      sideways: modal ? modal.scrollWidth - modal.clientWidth : 0 };
  });
  if (!await click('[data-fk="configure"]') || !await click('[data-fk="tab:look"]')) return;
  let s = await state();
  const wanted = 4 + 2 + 4 + 3 + 3 + 7 + 7; // quatre styles, deux sens de lecture, quatre couleurs, trois traits, trois épaisseurs, sept teintes, sept cases
  if (s.fks.length !== wanted) run.note('réglage', `le groupe « Organigramme » a ${s.fks.length} commandes (${wanted} attendues)`);
  const off = key => s.read[`ox:flag:${key}`];
  for (const key of ['lineColor', 'nameInk', 'center']) if (!off(key) || !off(key).off || !off(key).title) run.note('grisé', `la case « ${key} » devrait être grisée avec sa raison, sans couleur ni style Bandeau`);
  if (!s.read['ox:tint:blue'].off) run.note('grisé', 'les teintes devraient être grisées tant que « Une seule teinte » n\'est pas choisi');
  if (s.sideways > 1) run.note('place', `le réglage déborde de ${s.sideways} px sur le côté`);
  await click('[data-fk="ox:style:band"]');
  await click('[data-fk="ox:color:single"]');
  await click('[data-fk="ox:tint:green"]');
  await click('[data-fk="ox:flow:right"]');
  s = await state();
  if (s.read['ox:flow:right'].pressed !== 'true' || s.read['ox:flow:down'].pressed !== 'false') run.note('réglage', 'un clic sur « De gauche à droite » ne le choisit pas');
  if (s.read['ox:style:band'].pressed !== 'true' || s.read['ox:color:single'].pressed !== 'true' || s.read['ox:tint:green'].pressed !== 'true') run.note('réglage', 'un clic sur une vignette ne la choisit pas');
  for (const key of ['lineColor', 'nameInk', 'center']) if (s.read[`ox:flag:${key}`].off) run.note('grisé', `la case « ${key} » reste grisée alors que le style Bandeau et une teinte sont choisis`);
  if (!s.read['ox:flag:avatar'].off) run.note('grisé', 'la photo devrait se griser avec le style Bandeau');
  await click('[data-fk="set-save"]');
  await delay(500);
  await click('[data-fk="v:org"]');
  const drawn = await page.run(snapshot);
  if (!drawn || !drawn.classes.includes('is-band') || drawn.tint !== 'green') run.note('enregistrement', `après « Enregistrer », l'organigramme n'est pas au style Bandeau en vert (${drawn && drawn.classes} / ${drawn && drawn.tint})`);
  if (!drawn || !drawn.classes.includes('flow-right')) run.note('enregistrement', 'après « Enregistrer », l\'organigramme n\'est pas lu de gauche à droite');
}

// La page doit être chargée (test/pages/annuaire.js) ; `{ width, mode, language }` dit où l'on est.
export async function organigrammeProblems(page, language, tag, { width, mode }) {
  const found = [];
  const run = new Run(page, tag, found, FAMILY);
  const t = createI18n(language).t;
  try {
    for (const entry of LOOKS) {
      const scoped = new Run(page, `${tag}, ${entry.name}`, found, FAMILY);
      const shown = await drawing(page, scoped, entry, { language, width, mode });
      if (!shown || !shown.snap) continue;
      lookProblems(shown.snap, entry, (kind, text) => scoped.note(kind, text));
      await interactionProblems(page, scoped, entry, shown);
    }
    await settingProblems(page, run, t, { language, width, mode });
  } catch (error) {
    run.note('exception', String(error && error.message ? error.message : error).slice(0, 300));
  }
  return found;
}
