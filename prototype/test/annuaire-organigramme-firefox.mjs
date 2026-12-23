// L'apparence de l'organigramme de l'annuaire sous Firefox (demandes du porteur du 08/12, « laisser quelques options pour personnaliser l'affichage, choix couleur, style… », et du 22/12,
// cinq cartes harmonisées ; règle du 03/11 : toute nouvelle interface ajoute ses mesures à test/interfaces-firefox.test.mjs). La vraie fenêtre sur un faux Grist en mémoire
// (test/pages/annuaire.js, `?orglook=…`), à 700 × 400, à la vraie souris. Pour chaque apparence (les cinq cartes, avec leurs options) : la classe de style, l'épaisseur et la teinte
// des traits, aucune carte posée sur une autre, les personnes DANS le cadre de leur structure (Vitrine, « personnes dans la carte »), le repli au bas du cadre, rien qui sorte de sa
// carte ni qui la recouvre, le contraste de chaque texte (4,5:1), un clic sur une personne qui la choisit. Puis le réglage : toutes les commandes, les cases grisées avec leur raison,
// un clic qui choisit et dégrise, et l'enregistrement qui redessine l'organigramme. Lu de gauche à droite (09/12), cinq apparences de plus : les colonnes, le repli à droite de la
// carte, la racine au premier regard.
import { Run, delay } from './corbeille-firefox.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { ORG_STYLES, ORG_FLOWS, ORG_COLORS, ORG_LINES, ORG_WEIGHTS, ORG_SIZES, ORG_CORNERS, ORG_RELIEFS, ORG_VISUALS, ORG_NUMBERS, ORG_FLAGS, ORG_AUTO } from '../js/annuaire/annuaire-org-look.js';
import { TINTS } from '../js/annuaire/annuaire-look.js';

const FAMILY = 'organigramme (apparence)';
const ROOT = 'Annuaire principal'; // la carte de l'annuaire de la page d'essai : la racine de l'arbre des structures
const PEOPLE = '[data-fk="people"], .an-org-tools [data-fk]:nth-child(2)';
const PLEIN = Object.freeze({ style: 'vitrine', banner: true, inside: true, lineColor: true, nameInk: true });
export const LOOKS = Object.freeze([
  { name: 'la carte de départ', look: {}, style: 'classic', stroke: 1.5, view: true },
  { name: 'Vitrine à bandeau plein, une seule teinte, trait fin', look: { ...PLEIN, color: 'single', tint: 'teal', weight: 'thin' }, style: 'vitrine', stroke: 1, tint: 'teal', inside: true },
  { name: 'Vitrine à bandeau plein par branche, courbes, trait épais', look: { ...PLEIN, color: 'branch', lines: 'curve', weight: 'thick' }, style: 'vitrine', stroke: 2.5, colors: 2, inside: true },
  { name: 'Vitrine par étage, droits', look: { style: 'vitrine', color: 'level', lines: 'straight', lineColor: true }, style: 'vitrine', stroke: 1.5, colors: 2 },
  { name: 'Étiquette par branche, fond en points', look: { style: 'label', color: 'branch', dots: true, lineColor: true }, style: 'label', stroke: 1.5, colors: 2, dots: true },
  { name: 'Détaillée', look: { style: 'detail' }, style: 'detail', stroke: 1.5 },
  { name: 'Profil par branche, à plat', look: { style: 'profile', color: 'branch', relief: 'flat', lineColor: true }, style: 'profile', stroke: 1.5, colors: 2 },
  { name: 'Classique en grand, jauge, coins très arrondis, noms entiers', look: { size: 'l', number: 'gauge', corners: 'soft', names: true, visual: 'face' }, style: 'classic', stroke: 1.5 },
  // Lu de gauche à droite (09/12) : une colonne par étage, le repli à droite de la carte (ou du cadre de la Vitrine, à la hauteur de sa tête).
  { name: 'de gauche à droite, la carte de départ', look: { flow: 'right' }, style: 'classic', stroke: 1.5, flow: 'right', view: true },
  { name: 'de gauche à droite, Vitrine à bandeau plein, une seule teinte', look: { ...PLEIN, flow: 'right', color: 'single', tint: 'teal' }, style: 'vitrine', stroke: 1.5, tint: 'teal', flow: 'right', inside: true },
  { name: 'de gauche à droite, Vitrine par étage, courbes', look: { flow: 'right', style: 'vitrine', color: 'level', lines: 'curve', lineColor: true }, style: 'vitrine', stroke: 1.5, colors: 2, flow: 'right' },
  { name: 'de gauche à droite, Étiquette par branche, droits', look: { flow: 'right', style: 'label', color: 'branch', lines: 'straight', lineColor: true }, style: 'label', stroke: 1.5, colors: 2, flow: 'right' },
  { name: 'de gauche à droite, Détaillée', look: { flow: 'right', style: 'detail' }, style: 'detail', stroke: 1.5, flow: 'right' },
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
  // Le fond derrière un texte : ce qui est entre lui et la carte, puis la carte (ou son `::before` : la carte « Profil »), puis le cadre qui la contient, puis le premier fond.
  const backdrop = node => {
    for (let at = node; at && at.nodeType === 1; at = at.parentElement) { const bg = getComputedStyle(at).backgroundColor; if (alpha(bg) > 0.99) return rgb(bg); }
    return [255, 255, 255];
  };
  const behind = (node, wrapper) => {
    const button = wrapper.wrap.querySelector('.an-oc');
    for (let at = node; at && at !== wrapper.wrap && at !== button; at = at.parentElement) { const bg = getComputedStyle(at).backgroundColor; if (alpha(bg) > 0.99) return rgb(bg); }
    const own = [getComputedStyle(button).backgroundColor, getComputedStyle(button, '::before').backgroundColor].find(bg => alpha(bg) > 0.99);
    if (own) return rgb(own);
    const frame = frames.find(each => each.wrap !== wrapper.wrap && each.box.left <= wrapper.box.left + 1 && each.box.right >= wrapper.box.right - 1 && each.box.top <= wrapper.box.top + 1 && each.box.bottom >= wrapper.box.bottom - 1);
    const pseudo = frame ? getComputedStyle(frame.wrap, '::before').backgroundColor : '';
    return pseudo && alpha(pseudo) > 0.99 ? rgb(pseudo) : backdrop(wrapper.wrap);
  };
  const texts = [];
  const words = '.an-oc-title, .an-oc-sub, .an-oc-resp, .an-oc-line, .an-oc-field, .an-oc-num, .an-pill, .an-oc-act';
  for (const each of wrappers) {
    if (each.wrap.querySelector('.an-oc').getAttribute('aria-pressed') === 'true') continue;
    for (const node of each.wrap.querySelectorAll(words)) {
      if (!node.getClientRects().length || !node.textContent.trim()) continue;
      texts.push({ text: node.textContent.trim().slice(0, 30), ratio: ratio(rgb(getComputedStyle(node).color), behind(node, each)) });
    }
  }
  const covered = [];
  const leaks = wrappers.flatMap(each => {
    const button = each.wrap.querySelector('.an-oc');
    const outer = box(button);
    const title = button.querySelector('.an-oc-title') ? button.querySelector('.an-oc-title').textContent.trim() : '?';
    // les liens d'écriture et d'appel sont posés sur la carte : ni en dehors d'elle, ni sur un de ses textes
    const links = [...each.wrap.querySelectorAll('.an-oc-act')];
    const written = [...button.querySelectorAll(words)].filter(node => node.getClientRects().length && node.textContent.trim()).map(node => ({ node, r: box(node) }));
    for (const link of links) {
      const r = box(link);
      for (const each_ of written) if (Math.min(r.right, each_.r.right) - Math.max(r.left, each_.r.left) > 1 && Math.min(r.bottom, each_.r.bottom) - Math.max(r.top, each_.r.top) > 1) covered.push(`${title} (${each_.node.className})`);
    }
    return [...button.children, ...links].filter(child => child.getClientRects().length).map(child => ({ child, r: box(child) })).filter(({ r }) => r.right > outer.right + 1 || r.left < outer.left - 1 || r.bottom > outer.bottom + 1)
      .map(({ child }) => `${title} (${child.className})`);
  });
  const cards = wrappers.filter(each => !each.person).map(each => ({ title: each.wrap.querySelector('.an-oc-title').textContent.trim(), box: each.crew ? each.box : box(each.wrap.querySelector('.an-oc')), tint: each.wrap.dataset.tint || '' }));
  const people = wrappers.filter(each => each.person).map(each => ({ name: each.wrap.querySelector('.an-oc-title').textContent.trim(), box: each.box, id: each.wrap.querySelector('.an-oc').dataset.fk }));
  const paths = [...canvas.querySelectorAll('.an-lines path')].map(path => ({ width: Number(getComputedStyle(path).strokeWidth.replace('px', '')), stroke: getComputedStyle(path).stroke, tint: path.dataset.tint || '', d: path.getAttribute('d') }));
  const folds = [...canvas.querySelectorAll('.an-fold')].map(fold => ({ box: box(fold), id: fold.dataset.id, owner: box(fold.closest('.an-ocw')), card: box(fold.closest('.an-ocw').querySelector('.an-oc')) }));
  const scroll = document.querySelector('.an-org-scroll');
  return { view: box(document.querySelector('.an-org-scroll')), classes: canvas.className, tint: canvas.dataset.tint || '', frames: frames.map(each => ({ ...each.box, fold: each.wrap.querySelector('.an-fold') ? box(each.wrap.querySelector('.an-fold')) : null })), cards, people, paths, folds, texts, leaks, covered, zoom: getComputedStyle(canvas).transform, dots: scroll.classList.contains('is-dots'),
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
  if (snap.covered.length) note('recouvrement', `un lien posé sur un texte de la carte : ${[...new Set(snap.covered)].slice(0, 3).join(' ; ')}`);
  for (const bad of snap.texts.filter(each => each.ratio < 4.5)) note('contraste', `le texte « ${bad.text} » est trop pâle (contraste ${bad.ratio.toFixed(2)}, 4,5 attendu)`);
  rootProblems(snap, entry, note);
  if (entry.flow === 'right') flowProblems(snap, entry, note);
  if (!entry.inside) return;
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

// La carte de l'annuaire (22/12, « quand j'ai un seul annuaire, le retirer pour gagner de la place en hauteur ») : sans personne rangée sous elle, elle n'est pas dessinée, et la première
// rangée de structures (la première colonne de gauche à droite) est tout en haut (à gauche) du dessin, au premier regard.
function rootProblems(snap, entry, note) {
  if (snap.cards.some(card => card.title === ROOT)) note('racine', `la carte de l'annuaire (« ${ROOT} ») est encore dessinée : elle ne porte que ses structures`);
  const first = snap.cards.reduce((one, card) => (card.box[entry.flow === 'right' ? 'left' : 'top'] < one.box[entry.flow === 'right' ? 'left' : 'top'] ? card : one), snap.cards[0]);
  const gap = entry.flow === 'right' ? first.box.left - snap.view.left : first.box.top - snap.view.top;
  if (gap > 30) note('racine', `la première carte (« ${first.title} ») est à ${Math.round(gap)} px du bord du dessin : de la place perdue en ${entry.flow === 'right' ? 'largeur' : 'hauteur'}`);
}

// De gauche à droite : la classe, des colonnes (les étages), le repli sur le bord droit de la carte (du cadre) à la hauteur de la carte (du bandeau), des traits qui partent à
// l'horizontale, et la première colonne visible au premier regard (à gauche).
function flowProblems(snap, entry, note) {
  if (!snap.classes.split(/\s+/).includes('flow-right')) note('sens', `la classe « flow-right » manque (${snap.classes})`);
  const lefts = new Set(snap.cards.map(card => Math.round(card.box.left)));
  if (lefts.size < 3) note('colonnes', `${lefts.size} colonne(s) seulement : les étages devraient être des colonnes (trois au moins)`);
  if (!snap.folds.length) note('repli', 'aucun bouton de repli');
  for (const fold of snap.folds) {
    const middle = fold.box.left + fold.box.width / 2;
    if (Math.abs(middle - fold.owner.right) > 3) note('repli', `le bouton de repli n'est pas sur le bord droit de sa carte (${middle.toFixed(1)} au lieu de ${fold.owner.right.toFixed(1)})`);
    const at = fold.box.top + fold.box.height / 2;
    if (at < fold.card.top - 1 || at > fold.card.top + fold.card.height + 1 || (entry.inside && Math.abs(at - (fold.card.top + fold.card.height / 2)) > 6)) {
      note('repli', 'le bouton de repli n\'est pas à la hauteur de sa carte (de la tête du cadre pour les personnes dans la carte)');
    }
  }
  if (!snap.paths.some(path => /H/.test(path.d) || /C/.test(path.d) || /L/.test(path.d))) note('traits', 'aucun trait ne part à l\'horizontale');
  const column = Math.min(...snap.cards.map(card => card.box.left));
  const first = snap.cards.filter(card => card.box.left - column < 2); // les cartes de la première colonne
  if (!first.some(card => inside(card.box, snap.view, 2))) note('premier regard', 'aucune carte de la première colonne ne se voit au premier regard (à gauche du dessin)');
  else if (column - snap.view.left > 30) note('premier regard', 'la première colonne n\'est pas calée à gauche');
}

// La vue (22/12 : « revenir au centre quand on déplie et pas à tout à gauche », « un niveau à la fois », « un zoom plus adaptatif ») : le dessin au milieu de la zone à
// l'ouverture (la feuille centrée quand elle est plus petite, le défilement au milieu quand elle est plus grande ; de gauche à droite : au milieu en hauteur), un zoom qui
// n'est pas sous 67 % tout seul, replier puis déplier une carte qui a deux étages dessous ne rouvre qu'un étage, et la carte dépliée se voit avec ses enfants.
const readView = page => page.run(() => {
  const zone = document.querySelector('.an-org-scroll');
  const box = node => { const r = node.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
  return { view: box(zone), x: zone.scrollLeft, y: zone.scrollTop, maxX: zone.scrollWidth - zone.clientWidth, maxY: zone.scrollHeight - zone.clientHeight,
    sheet: box(document.querySelector('.an-org-sheet')), zoom: document.querySelector('.an-zoom').textContent,
    cards: [...document.querySelectorAll('.an-org-canvas .an-ocw:not(.is-person)')].map(wrap => { const fold = wrap.querySelector('.an-fold');
      return { title: wrap.querySelector('.an-oc-title').textContent.trim(), box: box(wrap.querySelector('.an-oc')), fold: fold ? { id: fold.dataset.id, open: fold.getAttribute('aria-expanded') === 'true' } : null }; }) };
});

async function viewProblems(page, run, entry, { click }) {
  const right = entry.flow === 'right';
  let now = await readView(page);
  const zoom = Number(now.zoom.replace(/\D/g, ''));
  if (zoom < 67) run.note('zoom', `le zoom d'ouverture est ${now.zoom} : il ne descend pas sous 67 % tout seul`);
  if (now.y > 2) run.note('centrage', `le dessin ne commence pas en haut de la zone à l'ouverture (défilement ${Math.round(now.y)} px)`);
  if (right) {
    if (now.x > 2) run.note('centrage', `de gauche à droite, le dessin ne commence pas à gauche à l'ouverture (défilement ${Math.round(now.x)} px)`);
    if (now.maxY <= 4 && Math.abs((now.sheet.top - now.view.top) - (now.view.bottom - now.sheet.bottom)) > 3) run.note('centrage', 'de gauche à droite, un dessin plus petit que la zone n\'est pas centré en hauteur');
  } else if (now.maxX > 4) {
    if (Math.abs(now.x - now.maxX / 2) > 3) run.note('centrage', `le dessin n'est pas au milieu de la zone à l'ouverture (défilement ${Math.round(now.x)} sur ${Math.round(now.maxX)})`);
  } else if (Math.abs((now.sheet.left - now.view.left) - (now.view.right - now.sheet.right)) > 3) {
    run.note('centrage', `le dessin n'est pas centré dans la zone (${Math.round(now.sheet.left - now.view.left)} px à gauche, ${Math.round(now.view.right - now.sheet.right)} px à droite)`);
  }
  const parent = now.cards.find(card => card.title === 'Pôle Ressources');
  if (!parent || !parent.fold) { run.note('repli', 'la carte « Pôle Ressources » (deux étages dessous) manque ou n\'a pas de repli'); return; }
  const count = now.cards.length;
  if (!await click(`[data-fk="of:${parent.fold.id}"]`)) return;
  now = await readView(page);
  const folded = now.cards.find(card => card.title === 'Pôle Ressources');
  if (!folded || !inside(folded.box, now.view, 2)) run.note('repli', 'après un repli, la carte repliée sort de la zone visible');
  if (now.cards.length >= count) run.note('repli', 'replier « Pôle Ressources » ne retire aucune carte');
  if (!await click(`[data-fk="of:${parent.fold.id}"]`)) return;
  now = await readView(page);
  const titles = now.cards.map(card => card.title);
  if (!titles.includes('Direction des finances')) run.note('dépliage', 'déplier « Pôle Ressources » ne montre pas son étage du dessous');
  if (titles.includes('Budget')) run.note('dépliage', 'déplier « Pôle Ressources » rouvre aussi l\'étage d\'en dessous (« Budget ») : un seul étage à la fois');
  const opened = now.cards.find(card => card.title === 'Pôle Ressources');
  const kid = now.cards.find(card => card.title === 'Direction des finances');
  if (opened && !inside(opened.box, now.view, 2)) run.note('dépliage', 'après un dépliage, la carte dépliée sort de la zone visible');
  if (!opened || !kid) return;
  // Avec les personnes sous la carte, la rangée du dessous peut ne pas tenir dans la zone (160 px à 700 × 400) : la carte dépliée est alors montée tout en haut, pour en voir le plus possible.
  if (kid.box.bottom - opened.box.top <= now.view.bottom - now.view.top - 8) {
    if (!inside(kid.box, now.view, 2)) run.note('dépliage', 'après un dépliage, la carte de l\'étage ouvert (« Direction des finances ») n\'est pas dans la zone visible');
  } else if (opened.box.top - now.view.top > 12 && now.y < now.maxY - 2) {
    run.note('dépliage', 'après un dépliage trop haut pour la zone, la carte dépliée n\'est pas montée en haut');
  }
}

// Le plein écran (22/12 : « l'organigramme en plein écran, au moins à 100 % de l'iframe ») : un bouton à lui (ni « Tout voir » ni « Tout déplier »), qui allume le plein écran :
// la fenêtre remplit tout le cadre (700 × 400), sans son en-tête ni son pied, la zone de l'organigramme gagne de la hauteur, le bouton dit « Quitter le plein écran » ;
// Échap en sort d'abord (la fenêtre reste ouverte), de même qu'un second clic. Le plein écran du navigateur est éteint ici (Grist le refuse à GFS : contrats 1.3 point 1).
async function fullProblems(page, run, entry, { click }, t) {
  const read = () => page.run(() => {
    const box = node => { if (!node) return null; const r = node.getBoundingClientRect(); return { width: r.width, height: r.height, left: r.left, top: r.top }; };
    const button = document.querySelector('[data-fk="org-full"]');
    const shown = node => Boolean(node && node.getClientRects().length);
    return { full: document.querySelector('.an-scrim').dataset.full || '', win: box(document.querySelector('.mod.an')), zone: box(document.querySelector('.an-org-scroll')),
      head: shown(document.querySelector('.an-head')), foot: shown(document.querySelector('.an-scrim .mod-foot')), open: Boolean(document.querySelector('.mod.an')),
      label: button ? button.getAttribute('aria-label') : null, pressed: button ? button.getAttribute('aria-pressed') : null, text: button ? button.textContent.trim() : null,
      same: button ? [...document.querySelectorAll('.an-zoombar .an-ib')].filter(each => each.innerHTML === button.innerHTML).length : 0,
      view: { width: innerWidth, height: innerHeight } };
  });
  await page.run(() => Object.defineProperty(document, 'fullscreenEnabled', { value: false, configurable: true })); // comme dans Grist : le navigateur ne passe pas la page en plein écran
  const before = await read();
  const right = entry.flow === 'right';
  const small = await readView(page);
  if (before.label !== t('an.org.full') || before.pressed !== 'false') run.note('plein écran', `le bouton dit « ${before.label} » (« ${t('an.org.full')} » attendu, éteint)`);
  if (before.same !== 1) run.note('plein écran', 'l\'icône du plein écran ressemble à celle d\'un autre bouton de la barre');
  if (!await click('[data-fk="org-full"]')) return;
  let now = await read();
  if (now.full !== 'true') run.note('plein écran', 'un clic sur le bouton n\'allume pas le plein écran');
  if (now.head || now.foot) run.note('plein écran', 'l\'en-tête ou le pied de la fenêtre se voit encore en plein écran');
  if (Math.abs(now.win.width - now.view.width) > 1 || Math.abs(now.win.height - now.view.height) > 1) {
    run.note('plein écran', `la fenêtre mesure ${Math.round(now.win.width)} × ${Math.round(now.win.height)} dans un cadre de ${now.view.width} × ${now.view.height}`);
  }
  const large = await readView(page);
  if (large[right ? 'x' : 'y'] > 2) run.note('plein écran', `en plein écran le dessin a quitté son bord de départ (défilement ${Math.round(large[right ? 'x' : 'y'])} px)`);
  const percent = view => Number(view.zoom.replace(/\D/g, ''));
  if (percent(large) < percent(small) || (!right && percent(large) === percent(small))) run.note('plein écran', `le zoom ne s'adapte pas à la place gagnée (${small.zoom} puis ${large.zoom})`);
  if (now.zone.height < before.zone.height + 60) run.note('plein écran', `la zone de l'organigramme ne gagne que ${Math.round(now.zone.height - before.zone.height)} px de haut (60 au moins attendus)`);
  if (now.label !== t('an.org.fullExit') || now.pressed !== 'true' || now.text !== t('an.org.fullExit')) run.note('plein écran', `allumé, le bouton dit « ${now.text} » (« ${t('an.org.fullExit')} » attendu, écrit en toutes lettres)`);
  await page.press('Escape');
  await delay(200);
  now = await read();
  if (!now.open) run.note('plein écran', 'Échap en plein écran ferme la fenêtre : il devait seulement en sortir');
  else if (now.full || !now.head || !now.foot) run.note('plein écran', 'Échap ne sort pas du plein écran');
  else if ((await readView(page)).zoom !== small.zoom) run.note('plein écran', `après la sortie le zoom n'est pas revenu à ${small.zoom}`);
  if (!await click('[data-fk="org-full"]')) return;
  if (!await click('[data-fk="org-full"]')) return;
  now = await read();
  if (now.full || !now.head) run.note('plein écran', 'un second clic sur le bouton ne sort pas du plein écran');
}

// Ctrl + molette : le zoom change autour de la souris (le point sous elle reste), la page ne zoome pas ; la molette seule ne le change pas.
async function wheelProblems(page, run) {
  const look = () => page.run(() => {
    const zone = document.querySelector('.an-org-scroll').getBoundingClientRect();
    const cards = [...document.querySelectorAll('.an-org-canvas .an-ocw:not(.is-person) .an-oc')].map(node => node.getBoundingClientRect());
    const scroll = document.querySelector('.an-org-scroll');
    return { zoom: Number(document.querySelector('.an-zoom').textContent.replace(/\D/g, '')), prevented: window.__wheel, over: { x: scroll.scrollWidth - scroll.clientWidth > 2, y: scroll.scrollHeight - scroll.clientHeight > 2 },
      middle: { x: zone.left + zone.width / 2, y: zone.top + zone.height / 2 }, cards: cards.map(box => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 })) };
  });
  await page.run(() => { document.addEventListener('wheel', event => { window.__wheel = event.defaultPrevented; }); });
  let now = await look();
  const roll = async (at, dy, held) => { await page.wheel(at.x, at.y, dy, held); await delay(150); now = await look(); };
  const start = now.zoom;
  await roll(now.middle, -100, ['Control']);
  await roll(now.middle, -100, ['Control']);
  await roll(now.middle, -100, ['Control']);
  if (now.zoom <= start) run.note('molette', `Ctrl + molette vers l'avant n'agrandit pas (${start} % puis ${now.zoom} %)`);
  if (now.prevented !== true) run.note('molette', 'Ctrl + molette laisse le navigateur zoomer la page');
  const nearest = list => list.reduce((best, card) => (Math.hypot(card.x - now.middle.x, card.y - now.middle.y) < Math.hypot(best.x - now.middle.x, best.y - now.middle.y) ? card : best));
  const held = nearest(now.cards);
  const before = now.zoom;
  const over = now.over; // un dessin plus petit que la zone reste centré : la place ne se garde que dans le sens où il dépasse
  await roll(held, -60, ['Control']);
  const moved = Math.min(...now.cards.map(card => Math.hypot(over.x ? card.x - held.x : 0, over.y ? card.y - held.y : 0)));
  if (now.zoom <= before || (!over.x && !over.y) || moved > 3) run.note('molette', `le point sous la souris ne reste pas en place (${before} % puis ${now.zoom} %, à ${Math.round(moved)} px, dépasse ${over.x}/${over.y})`);
  const high = now.zoom;
  await roll(now.middle, 100, ['Control']);
  if (now.zoom >= high) run.note('molette', `Ctrl + molette vers soi ne rétrécit pas (${high} % puis ${now.zoom} %)`);
  for (let i = 0; i < 12; i++) await roll(now.middle, -200, ['Control']);
  if (now.zoom !== 150) run.note('molette', `le zoom monte à ${now.zoom} % (150 % au plus)`);
  for (let i = 0; i < 14; i++) await roll(now.middle, 200, ['Control']);
  if (now.zoom !== 25) run.note('molette', `le zoom descend à ${now.zoom} % (25 % au moins)`);
  await page.run(() => { window.__wheel = null; });
  await roll(now.middle, 100, []);
  if (now.zoom !== 25 || now.prevented !== false) run.note('molette', 'la molette seule change le zoom ou n\'est plus laissée à la zone');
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

// Les barres de défilement (retour du porteur du 22/12 : « le glisser-déposer de la barre de défilement est inversé »), tirées à la vraie souris : la barre verticale vers le bas puis vers le haut,
// la barre horizontale vers la droite, font défiler dans le sens où on les tire, sans que le glissé de la main (le dessin suit la main, donc l'inverse) se lance avec elles ; et ce glissé reste là
// où il n'y a pas de barre : le dessin suit la main, et la classe `is-pan` ne reste pas posée. Contre-épreuve : sans la garde de js/annuaire/annuaire-org-pan.js, trois écarts (Firefox 162, barres
// discrètes et barres qui prennent leur place).
export async function scrollbarProblems(page, run, entry, where) {
  const shown = await drawing(page, run, entry, where);
  if (!shown || !shown.snap) return;
  for (let i = 0; i < 3; i++) await shown.click('[data-fk="org-in"]'); // le zoom s'adapte tout seul : à la main, le dessin dépasse et les barres se voient
  const read = () => page.run(() => {
    const zone = document.querySelector('.an-org-scroll');
    const box = zone.getBoundingClientRect();
    return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, x: zone.scrollLeft, y: zone.scrollTop, maxX: zone.scrollWidth - zone.clientWidth,
      maxY: zone.scrollHeight - zone.clientHeight, pan: zone.classList.contains('is-pan') };
  });
  const put = (x, y) => page.run((left, top) => { const zone = document.querySelector('.an-org-scroll'); zone.scrollLeft = left; zone.scrollTop = top; }, x, y);
  const start = await read();
  if (start.maxY < 60 || start.maxX < 10) { run.note('barres', `le dessin ne dépasse pas assez pour avoir ses barres (${start.maxX} px de large, ${start.maxY} px de haut en plus)`); return; }
  const bar = start.right - 6; // au milieu de la barre verticale (12 px) ; celle du bas, à 6 px du bas
  await put(0, 0);
  await page.drag([bar, start.top + 30], [bar, start.top + 90], 6);
  let now = await read();
  if (now.y <= 10) run.note('barre verticale', `tirer la barre verticale vers le bas devait faire défiler vers le bas (défilement ${now.y} px sur ${now.maxY}${now.y === 0 ? ' : le glissé de la main l\'a ramené en haut' : ''})`);
  if (now.pan) run.note('barre verticale', 'le glissé de la main reste lancé après un geste sur la barre verticale');
  await put(0, start.maxY);
  await page.drag([bar, start.bottom - 40], [bar, start.bottom - 90], 6);
  now = await read();
  if (now.y >= start.maxY - 10) run.note('barre verticale', `tirer la barre verticale vers le haut devait faire défiler vers le haut (défilement ${now.y} px sur ${now.maxY})`);
  await put(0, 0);
  await page.drag([start.left + 30, start.bottom - 6], [start.left + 60, start.bottom - 6], 6);
  now = await read();
  if (now.x <= 0) run.note('barre horizontale', `tirer la barre horizontale vers la droite devait faire défiler vers la droite (défilement ${now.x} px sur ${now.maxX})`);
  await put(0, 100);
  // Un point du fond du dessin (ni carte ni bouton : sur une carte, le glissé ne part pas), dans la zone visible et loin des barres.
  const free = await page.run(() => {
    const box = document.querySelector('.an-org-scroll').getBoundingClientRect();
    for (let y = box.top + 20; y < box.bottom - 40; y += 10) {
      for (let x = box.left + 40; x < box.right - 40; x += 10) { const node = document.elementFromPoint(x, y); if (node && !node.closest('button')) return [x, y]; }
    }
    return null;
  });
  if (!free) { run.note('glissé de la main', 'aucun point du fond du dessin, sans carte, pour y poser la main'); return; }
  await page.drag(free, [free[0], free[1] + 30], 6);
  now = await read();
  if (Math.abs(now.y - 70) > 2) run.note('glissé de la main', `tirer le dessin de 30 px vers le bas devait le faire suivre la main (défilement de 100 à ${now.y} px, 70 attendus)`);
  if (now.pan) run.note('glissé de la main', 'le glissé de la main reste lancé après le lâcher');
}

// Les vignettes de style montrent la carte de chaque style (23/12) : rien n'y dépasse ni n'est coupé, l'Étiquette en montre trois, les autres une.
const vignetteCards = () => [...document.querySelectorAll('[data-fk^="ox:style:"]')].map(button => {
  const view = button.querySelector('.an-look-pv').getBoundingClientRect();
  const parts = [...button.querySelectorAll('.an-ocw, .an-oc-title, .an-oc-sub, .an-oc-resp, .an-oc-act span, .an-pill')];
  const out = parts.filter(node => { const r = node.getBoundingClientRect(); return r.right > view.right + 0.5 || r.left < view.left - 0.5 || r.bottom > view.bottom + 0.5 || r.top < view.top - 0.5; });
  const cut = parts.filter(node => node.clientWidth && node.scrollWidth > node.clientWidth + 1);
  return { style: button.dataset.fk.split(':')[2], cards: button.querySelectorAll('.an-oc').length, out: out.map(node => node.className), cut: cut.map(node => node.textContent) };
});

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
  const choices = [ORG_STYLES, ORG_FLOWS, ORG_COLORS, ORG_LINES, ORG_WEIGHTS, TINTS, ORG_SIZES, ORG_CORNERS, ORG_RELIEFS, ORG_VISUALS, ORG_NUMBERS].reduce((sum, list) => sum + list.length, 0);
  const wanted = choices + ORG_FLAGS.length + ORG_AUTO.length + 1; // le dernier : « Champ au choix » (`ox:field`), sans compter son bouton « Champs de la fiche »
  const count = s.fks.filter(fk => fk !== 'ox:field:need').length;
  if (count !== wanted) run.note('réglage', `le groupe « Organigramme » a ${count} commandes (${wanted} attendues)`);
  const off = key => s.read[`ox:flag:${key}`];
  for (const key of ['lineColor', 'nameInk', 'banner', 'inside', 'center']) if (!off(key) || !off(key).off || !off(key).title) run.note('grisé', `la case « ${key} » devrait être grisée avec sa raison, au départ`);
  if (!s.read['ox:tint:blue'].off) run.note('grisé', 'les teintes devraient être grisées tant que « Une seule teinte » n\'est pas choisi');
  if (s.sideways > 1) run.note('place', `le réglage déborde de ${s.sideways} px sur le côté`);
  const vignettes = await page.run(vignetteCards);
  if (vignettes.length !== ORG_STYLES.length) run.note('vignettes', `${vignettes.length} vignettes de style (${ORG_STYLES.length} attendues)`);
  for (const { style, cards, out, cut } of vignettes) {
    if (cards !== (style === 'label' ? 3 : 1)) run.note('vignettes', `la vignette « ${style} » montre ${cards} carte(s)`);
    if (out.length) run.note('vignettes', `la vignette « ${style} » laisse dépasser ${out.join(', ')}`);
    if (cut.length) run.note('vignettes', `la vignette « ${style} » coupe ${cut.join(' | ')}`);
  }
  await click('[data-fk="ox:style:vitrine"]');
  await click('[data-fk="ox:flag:banner"]');
  await click('[data-fk="ox:flag:inside"]');
  await click('[data-fk="ox:color:single"]');
  await click('[data-fk="ox:tint:green"]');
  await click('[data-fk="ox:flow:right"]');
  s = await state();
  if (s.read['ox:flow:right'].pressed !== 'true' || s.read['ox:flow:down'].pressed !== 'false') run.note('réglage', 'un clic sur « De gauche à droite » ne le choisit pas');
  if (s.read['ox:style:vitrine'].pressed !== 'true' || s.read['ox:color:single'].pressed !== 'true' || s.read['ox:tint:green'].pressed !== 'true') run.note('réglage', 'un clic sur une vignette ne la choisit pas');
  if (s.read['ox:flag:banner'].checked !== 'true' || s.read['ox:flag:inside'].checked !== 'true') run.note('réglage', 'les options de la Vitrine ne s\'allument pas');
  for (const key of ['lineColor', 'nameInk', 'banner', 'inside', 'center']) if (s.read[`ox:flag:${key}`].off) run.note('grisé', `la case « ${key} » reste grisée alors que la Vitrine à bandeau et une teinte sont choisies`);
  await click('[data-fk="ox:style:label"]');
  s = await state();
  for (const key of ['resp', 'contact', 'type']) if (!s.read[`ox:flag:${key}`].off || !s.read[`ox:flag:${key}`].title) run.note('grisé', `« ${key} » devrait être grisé avec sa raison avec l'Étiquette`);
  if (!s.read['ox:number:gauge'].off) run.note('grisé', 'la jauge devrait être grisée avec l\'Étiquette');
  await click('[data-fk="ox:style:vitrine"]');
  await click('[data-fk="set-save"]');
  await delay(500);
  await click('[data-fk="v:org"]');
  const drawn = await page.run(snapshot);
  if (!drawn || !['is-vitrine', 'has-banner', 'has-inside'].every(name => drawn.classes.includes(name)) || drawn.tint !== 'green') run.note('enregistrement', `après « Enregistrer », l'organigramme n'est pas en Vitrine à bandeau en vert (${drawn && drawn.classes} / ${drawn && drawn.tint})`);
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
      if (entry.view) await viewProblems(page, scoped, entry, shown);
      if (entry.view) await fullProblems(page, scoped, entry, shown, t);
      if (entry.view) await wheelProblems(page, scoped);
      await interactionProblems(page, scoped, entry, shown);
    }
    await scrollbarProblems(page, new Run(page, `${tag}, barres de défilement`, found, FAMILY), LOOKS[0], { language, width, mode });
    await settingProblems(page, run, t, { language, width, mode });
  } catch (error) {
    run.note('exception', String(error && error.message ? error.message : error).slice(0, 300));
  }
  return found;
}
