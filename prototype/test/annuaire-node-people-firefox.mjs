// Les personnes d'une structure sous Firefox (module Annuaire, retour du porteur du 22/12 : « le bouton "Voir les personnes" n'a pas de sens, les afficher par défaut »), à la vraie souris et
// au vrai clavier, sur le vrai contrôle et un faux Grist en mémoire (test/pages/annuaire.js). Suite de test/annuaire-firefox.mjs. Un clic sur une carte de structure de l'organigramme ouvre
// sa fiche ET la liste de ses personnes (celles de toutes les structures dessous : le nombre de la fiche) ; plus de bouton « Voir les personnes ». À mesurer : une ligne par personne, autant
// que le nombre de la fiche, rangées par nom ; chaque ligne tient dans le volet (rien ne défile de côté, la pastille du niveau n'est pas dessinée, le chemin est dans l'info-bulle) ; un seul arrêt de Tab ;
// les flèches vont d'une ligne à l'autre, ↑ sur la première rend « Fermer la fiche » ; un clic sur une ligne ouvre la fiche de la personne ; « Fermer la fiche » rend l'organigramme.
// Puis le volet de droite plus large (retour du porteur, 22/12 : « un peu plus large pour faciliter la lecture et éviter les retours à la ligne ») : à 700 px il garde ses 250 px au plus, à 1 400 px
// il en mesure 300 à 360 et les boutons de la fiche d'une personne tiennent sur une ligne.
import { delay } from './corbeille-firefox.mjs';

const inside = (inner, outer, slack = 1) => inner.left >= outer.left - slack && inner.right <= outer.right + slack;

// ---------- ce qui s'exécute dans la page ----------

export function nodeSnap() {
  const box = node => { const r = node.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
  const text = node => node.textContent.replace(/\s+/g, ' ').trim();
  const side = document.querySelector('.an-side');
  if (!side || side.hidden || !side.getClientRects().length) return null;
  const list = side.querySelector('.an-node-people');
  const count = side.querySelector('.an-fiche-levels .an-pill');
  const rows = list ? [...list.querySelectorAll('.an-person')].map(row => ({ name: text(row.querySelector('.an-pe-name')), row: row.dataset.row, fk: row.dataset.fk, tabindex: row.getAttribute('tabindex'),
    box: box(row), title: row.title, pill: row.querySelector('.an-pe-pills') ? getComputedStyle(row.querySelector('.an-pe-pills')).display : 'none',
    nameCut: row.querySelector('.an-pe-name').scrollWidth > row.querySelector('.an-pe-name').clientWidth + 1,
    nameEllipsis: getComputedStyle(row.querySelector('.an-pe-name')).textOverflow === 'ellipsis' })) : [];
  return { scrollTop: side.scrollTop, side: box(side), sideways: side.scrollWidth - side.clientWidth, head: side.querySelector('h3') ? text(side.querySelector('h3')) : '', count: count ? text(count) : '',
    old: side.querySelectorAll('[data-act="node-list"]').length, list: list ? { box: box(list), label: list.getAttribute('aria-label'), role: list.getAttribute('role') } : null, rows,
    close: side.querySelector('.an-side-x') ? box(side.querySelector('.an-side-x')) : null, focused: document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.fk || '' : '',
    foot: text(document.querySelector('.an-foot')), org: Boolean(document.querySelector('.an-org') && document.querySelector('.an-org').getClientRects().length),
    fiche: side.querySelector('.an-fiche-card h3') ? text(side.querySelector('.an-fiche-card h3')) : '' };
}

const centerOf = selector => { const node = document.querySelector(selector); if (!node) return null; const r = node.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

// ---------- les mesures ----------

export async function nodePeopleProblems(page, note, click, frame, { width, mode }) {
  const where = 'la fiche d\'une structure';
  await click('[data-fk="v:org"]');
  await click('[data-fk="om:structures"]');
  await click('[data-fk="org-fit"]');
  const cards = await page.run(() => [...document.querySelectorAll('.an-oc:not(.is-person)')].map(card => ({ id: card.dataset.id, title: card.querySelector('.an-oc-title').textContent.trim(),
    count: Number.parseInt((card.querySelector('.an-pill') || { textContent: '' }).textContent, 10) })));
  const card = cards.find(each => each.title === 'Pôle Ressources');
  if (!card) { note('structure', `${where} : la carte « Pôle Ressources » manque (${cards.map(each => each.title).join(', ')})`); return; }
  await click(`[data-fk="oc:${card.id}"]`);
  await delay(120);
  let snap = await page.run(nodeSnap);
  if (!snap) { note('structure', `${where} : un clic sur « ${card.title} » n'ouvre aucune fiche`); return; }
  if (snap.old) note('structure', `${where} : le bouton « Voir les personnes » est encore là (${snap.old})`);
  if (!snap.list) { note('structure', `${where} : la fiche de « ${card.title} » n'a pas sa liste de personnes`); return; }
  const shown = Number.parseInt(snap.count, 10);
  if (snap.rows.length !== shown || shown !== card.count) note('structure', `${where} : « ${card.title} » dit ${snap.count} et sa carte ${card.count}, la liste montre ${snap.rows.length} lignes`);
  if (snap.list.role !== 'group' || snap.list.label !== snap.count) note('accessibilité', `${where} : la liste n'est pas un groupe nommé par son nombre (« ${snap.list.label} », « ${snap.count} » attendu)`);
  const names = snap.rows.map(row => row.name);
  if (names.join() !== [...names].sort((a, b) => a.localeCompare(b, 'fr')).join()) note('structure', `${where} : les personnes ne sont pas par ordre de nom (${names.join(' | ')})`);
  if (snap.sideways > 1) note('défile de côté', `${where} : le volet défile de côté de ${snap.sideways} px`);
  for (const row of snap.rows) {
    if (!inside(row.box, snap.side, 2)) note('structure', `${where} : la ligne de « ${row.name} » sort du volet (${Math.round(row.box.left)}-${Math.round(row.box.right)} pour ${Math.round(snap.side.left)}-${Math.round(snap.side.right)})`);
    if (row.box.height < 32) note('ligne basse', `${where} : la ligne de « ${row.name} » ne mesure que ${Math.round(row.box.height)} px`);
    if (row.pill !== 'none') note('structure', `${where} : la pastille du niveau de « ${row.name} » est dessinée (${row.pill}) : elle prendrait la place du nom`);
    if (row.nameCut && !row.nameEllipsis) note('structure', `${where} : le nom de « ${row.name} » est coupé sans « … »`);
    if (!row.title) note('structure', `${where} : la ligne de « ${row.name} » n'a pas son chemin en info-bulle`);
  }
  const stops = snap.rows.filter(row => row.tabindex === '0').length;
  if (stops !== 1 || snap.rows[0].tabindex !== '0') note('clavier', `${where} : ${stops} arrêts de Tab dans la liste (un seul attendu, sur la première ligne)`);
  await frame(`${where}, avec ses personnes`);

  // Les flèches : ↓ d'une ligne à l'autre, ↑ de la première rend « Fermer la fiche ».
  if (snap.rows.length > 1) {
    await page.run(fk => document.querySelector(`.an-node-people [data-fk="${fk}"]`).focus(), snap.rows[0].fk);
    await page.press('ArrowDown');
    await delay(60);
    snap = await page.run(nodeSnap);
    if (snap.focused !== snap.rows[1].fk) note('clavier', `${where} : ↓ sur la première ligne met le clavier sur « ${snap.focused} » (« ${snap.rows[1].fk} » attendu)`);
    await page.press('ArrowUp', 'ArrowUp');
    await delay(60);
    snap = await page.run(nodeSnap);
    if (snap.focused !== 'side-x') note('clavier', `${where} : ↑ sur la première ligne met le clavier sur « ${snap.focused} » (« Fermer la fiche » attendu)`);
  }

  // Un clic sur une ligne : la fiche de la personne.
  const second = snap.rows[snap.rows.length > 1 ? 1 : 0];
  // le volet défile : la ligne est d'abord amenée sous la souris, comme le ferait la personne
  await page.run(fk => document.querySelector(`.an-node-people [data-fk="${fk}"]`).scrollIntoView({ block: 'nearest' }), second.fk);
  const at = await page.run(centerOf, `.an-node-people [data-fk="${second.fk}"]`);
  await page.click(...at);
  await delay(150);
  snap = await page.run(nodeSnap);
  if (!snap || snap.fiche !== second.name) note('structure', `${where} : un clic sur « ${second.name} » ouvre « ${snap ? snap.fiche : 'rien'} »`);
  else if (snap.list) note('structure', `${where} : la liste de la structure reste sous la fiche de « ${second.name} »`);
  else if (snap.scrollTop !== 0) note('structure', `${where} : la fiche de « ${second.name} » s'ouvre défilée de ${snap.scrollTop} px (là où la liste avait défilé) : elle doit s'ouvrir en haut du volet`);
  await click('[data-fk="side-x"]');
  snap = await page.run(nodeSnap);
  if (snap || !(await page.run(() => Boolean(document.querySelector('.an-org') && document.querySelector('.an-org').getClientRects().length)))) note('structure', `${where} : « Fermer la fiche » ne rend pas l'organigramme`);

  // La racine : toutes les personnes de l'annuaire, et le volet défile (le cadre ne grandit pas).
  const root = cards.find(each => each.id === 'root');
  if (root) {
    await click('[data-fk="oc:root"]');
    snap = await page.run(nodeSnap);
    if (!snap || !snap.list || snap.rows.length !== root.count) note('structure', `${where} : la racine dit ${root.count} personnes, la liste en montre ${snap && snap.list ? snap.rows.length : 'aucune'}`);
    else await frame(`${where}, la racine`);
    await click('[data-fk="side-x"]');
  }
  if (width === 700) await wideProblems(page, note, click, mode);
}

// Le volet de droite suit la largeur du cadre : 250 px au plus à 700 px, jusqu'à 360 px au-delà de 1 000 px.
async function wideProblems(page, note, click, mode) {
  const sideWidth = () => page.run(() => { const side = document.querySelector('.an-side'); return side && side.getClientRects().length ? side.getBoundingClientRect().width : 0; });
  await click('[data-fk="v:list"]');
  await click('.an-list .an-person');
  const narrow = await sideWidth();
  if (!narrow || narrow > 251) note('volet', `la fiche à 700 px : le volet de droite mesure ${Math.round(narrow)} px (250 au plus : la liste ne s'écrase pas)`);
  await page.view({ width: 1400, scale: 1, mode });
  await delay(250);
  const snap = await page.run(() => {
    const side = document.querySelector('.an-side');
    const acts = [...side.querySelectorAll('.an-fiche-acts > *')].filter(node => node.getClientRects().length > 0).map(node => ({ text: node.textContent.trim(), top: Math.round(node.getBoundingClientRect().top) }));
    const rows = [...side.querySelectorAll('.an-fiche-rows')].filter(node => node.scrollWidth > node.clientWidth + 1).length;
    return { width: side.getBoundingClientRect().width, acts, sideways: side.scrollWidth - side.clientWidth, rows, main: document.querySelector('.an-main').getBoundingClientRect().width };
  });
  if (snap.width < 300 || snap.width > 361) note('volet', `la fiche à 1 400 px : le volet de droite mesure ${Math.round(snap.width)} px (300 à 360 attendus)`);
  if (snap.acts.length < 3) note('volet', `la fiche à 1 400 px : ${snap.acts.length} boutons d'action (« Écrire », « Modifier », « Insérer dans… » attendus)`);
  else if (new Set(snap.acts.map(each => each.top)).size > 1) note('volet', `la fiche à 1 400 px : les boutons « ${snap.acts.map(each => each.text).join(' », « ')} » passent sur ${new Set(snap.acts.map(each => each.top)).size} lignes`);
  if (snap.sideways > 1 || snap.rows) note('défile de côté', `la fiche à 1 400 px : le volet défile de côté de ${snap.sideways} px`);
  if (snap.main < 500) note('volet', `la fiche à 1 400 px : la liste du milieu ne mesure que ${Math.round(snap.main)} px (le volet a pris trop de place)`);
  await page.view({ width: 700, scale: 1, mode });
  await delay(150);
  await click('[data-fk="side-x"]');
}

