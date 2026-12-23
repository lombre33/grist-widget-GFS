// La console SQL de GFS sous Firefox (règle du 03/11 : toute nouvelle interface ajoute ses mesures ; lot 1 du 23/12, contrats 6.4 point 45), sur la page d'essai test/pages/console.js : la vraie fenêtre, les
// vraies feuilles de style, une réponse fixe de vingt-cinq lignes. À 700 × 400, à la vraie souris et au vrai clavier : la fenêtre tient dans la page et ses deux volets défilent dans leur cadre
// (le titre et le pied restent en place), la requête se tape et se lance au clavier (Ctrl+Entrée) comme à la souris, le résultat se montre en tableau dont l'en-tête reste en haut quand il défile,
// l'onglet Python grisé dit sa raison au clic, un nom de table écrit son nom dans la requête, Échap ferme la fenêtre et la requête tapée est encore là à la réouverture. Ce que Grist répond
// vraiment se mesure dans un vrai Grist (labo/run-console-sql.mjs).

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

// ---------- ce qui s'exécute dans la page ----------

const state = () => {
  const mod = document.querySelector('.mod.cs');
  if (!mod) return null;
  const box = mod.getBoundingClientRect();
  const inside = selector => { const node = mod.querySelector(selector); if (!node) return null; const at = node.getBoundingClientRect();
    return at.left >= box.left - 1 && at.right <= box.right + 1 && at.top >= box.top - 1 && at.bottom <= box.bottom + 1; };
  // Ce qui défile (le tableau, la liste des tables) déborde de son cadre par nature : seul ce qui est hors de ces deux volets compte.
  const overflowing = [...mod.querySelectorAll('*')].filter(node => !node.closest('.cs-scroll, .cs-tables') && node.getClientRects().length).filter(node => {
    const at = node.getBoundingClientRect();
    return at.width > 0 && (at.right > box.right + 1 || at.left < box.left - 1 || at.bottom > box.bottom + 1 || at.top < box.top - 1);
  }).map(node => node.getAttribute('class') || node.tagName).slice(0, 5);
  const grid = mod.querySelector('.cs-grid');
  const scroll = mod.querySelector('.cs-scroll');
  const editor = mod.querySelector('.cs-editor');
  return { inPage: box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth + 1 && box.bottom <= window.innerHeight + 1, overflowing, scrollers: [inside('.cs-scroll') !== false, inside('.cs-tables') !== false],
    head: mod.querySelector('.mod-head').getBoundingClientRect().bottom, foot: mod.querySelector('.mod-foot').getBoundingClientRect().top, rows: grid ? grid.querySelectorAll('tbody tr').length : 0,
    scrolls: scroll ? scroll.scrollHeight > scroll.clientHeight : false, query: editor ? editor.value : null, note: mod.querySelector('.cs-note').textContent, problem: Boolean(mod.querySelector('.cs-problem')),
    focus: document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.fk || document.activeElement.className : null,
    pythonOff: mod.querySelector('[data-act=python]').getAttribute('aria-disabled'), copyOff: mod.querySelector('[data-act=copy]').getAttribute('aria-disabled'), tables: mod.querySelectorAll('.cs-tn').length,
    statements: window.__statements.length };
};
const centerOf = selector => { const node = document.querySelector(`.mod.cs ${selector}`); if (!node || !node.getClientRects().length) return null; node.scrollIntoView({ block: 'nearest' });
  const box = node.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; };
// Le haut de la première rangée d'en-tête du tableau et celui de son cadre : l'en-tête reste collé en haut quand le tableau défile.
const headerGap = () => { const scroll = document.querySelector('.cs-scroll'); const th = scroll.querySelector('thead th'); return Math.round(th.getBoundingClientRect().top - scroll.getBoundingClientRect().top); };

// ---------- la conduite ----------

export async function consoleProblems(page, language, tag, { base, width = 700, mode = 'light' } = {}) {
  const found = [];
  const note = (kind, text) => found.push({ kind: `console SQL : ${kind}`, text: `${tag} : ${text}` });
  await page.goto(`${base}?lang=${language}`);
  await page.view({ width, height: 400, mode });
  await page.until(() => window.__ready, [], 10000);
  await page.activate();
  await page.run(() => { window.__open(); return true; });
  const open = await page.until(() => (document.querySelectorAll('.mod.cs .cs-tn').length ? true : null), [], 5000).catch(() => null);
  if (!open) { note('fenêtre absente', 'la fenêtre ne s\'ouvre pas ou ne liste pas les tables'); return found; }
  let s = await page.run(state);
  if (!s.inPage) note('tient dans la page', `la fenêtre sort de la page à ${width} × 400`);
  if (s.overflowing.length) note('débordement', `ces éléments sortent de la fenêtre : ${s.overflowing.join(', ')}`);
  if (!s.scrollers.every(Boolean)) note('volets', 'un volet (la liste des tables ou le tableau) sort de la fenêtre');
  if (s.tables !== 3) note('tables', `trois tables devaient être listées (${s.tables})`);
  if (s.pythonOff !== 'true') note('Python', 'l\'onglet Python devait être grisé');
  if (s.copyOff !== 'true') note('Copier', '« Copier » devait être grisé avant tout résultat');
  if (s.focus !== 'editor') note('focus', `le clavier devait être dans la requête (il est sur « ${s.focus} »)`);

  // Python grisé : un clic à la vraie souris en dit la raison, sans rien ouvrir.
  const python = await page.run(centerOf, '[data-act=python]');
  if (python) { await page.click(...python); await delay(150); }
  s = await page.run(state);
  if (!/Python/.test(s.note)) note('Python', `un clic sur Python devait dire pourquoi (pied : « ${s.note} »)`);

  // Un clic sur une table écrit son nom dans la requête (vide au départ : le nom seul).
  const table = await page.run(centerOf, '.cs-tn[data-table=Personnes]');
  if (table) { await page.click(...table); await delay(150); }
  s = await page.run(state);
  if (s.query.trim() !== 'Personnes') note('nom de table', `un clic sur « Personnes » devait écrire son nom dans la requête (requête : « ${s.query} »)`);

  // Taper, lancer au clavier (Ctrl+Entrée).
  const editor = await page.run(centerOf, '.cs-editor');
  await page.click(...editor);
  await page.chord('Control', 'a');
  await page.press('Delete');
  await page.press(...'select * from Personnes'.split(''));
  s = await page.run(state);
  if (s.query !== 'select * from Personnes') note('saisie', `la requête tapée devait être « select * from Personnes » (« ${s.query} »)`);
  await page.chord('Control', 'Enter');
  s = await page.until(() => { const st = document.querySelectorAll('.mod.cs .cs-grid tbody tr').length; return st ? { rows: st } : null; }, [], 5000).catch(() => null);
  if (!s) { note('résultat', 'Ctrl+Entrée ne montre aucun tableau'); return found; }
  s = await page.run(state);
  if (s.rows !== 25) note('résultat', `vingt-cinq lignes devaient se montrer (${s.rows})`);
  if (!/25/.test(s.note)) note('compte', `le pied devait dire le compte (« ${s.note} »)`);
  if (s.copyOff !== 'false') note('Copier', '« Copier » devait être dégrisé après un résultat');
  if (!s.scrolls) note('défilement', 'le tableau de vingt-cinq lignes devait défiler dans son cadre à 400 px de haut');
  if (!(s.head < s.foot)) note('titre et pied', 'le titre et le pied devaient rester en place');
  if (s.overflowing.length) note('débordement', `ces éléments sortent de la fenêtre avec un résultat : ${s.overflowing.join(', ')}`);

  // Le tableau défile (molette) : l'en-tête reste en haut.
  const grid = await page.run(centerOf, '.cs-scroll');
  await page.wheel(grid[0], grid[1], 200);
  await delay(250);
  const gap = await page.run(headerGap);
  if (Math.abs(gap) > 2) note('en-tête collé', `l'en-tête devait rester en haut du tableau qui défile (écart ${gap} px)`);

  // Un refus : la console lit seulement ; rien ne part au serveur.
  const sent = (await page.run(state)).statements;
  await page.click(...await page.run(centerOf, '.cs-editor'));
  await page.chord('Control', 'a');
  await page.press(...'update Personnes set Age = 0'.split(''));
  await page.chord('Control', 'Enter');
  s = await page.until(() => (document.querySelector('.mod.cs .cs-problem') ? { ok: true } : null), [], 3000).catch(() => null);
  if (!s) note('refus', 'une requête UPDATE devait être refusée en toutes lettres');
  if ((await page.run(state)).statements !== sent) note('refus', 'une requête refusée ne devait pas partir au serveur');

  // Échap ferme ; rouverte, la requête tapée est là.
  await page.press('Escape');
  const closed = await page.until(() => !document.querySelector('.mod.cs'), [], 2000).catch(() => false);
  if (!closed) note('Échap', 'Échap devait fermer la fenêtre');
  await page.run(() => { window.__open(); return true; });
  await page.until(() => document.querySelector('.mod.cs .cs-editor'), [], 3000).catch(() => null);
  s = await page.run(state);
  if (!s || s.query !== 'update Personnes set Age = 0') note('requête gardée', `la requête tapée devait être là à la réouverture (« ${s && s.query} »)`);
  return found;
}
