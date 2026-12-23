// La console SQL de GFS sous Firefox (règle du 03/11 : toute nouvelle interface ajoute ses mesures ; lots 1 et 5 du 23/12, contrats 6.4 points 45 et 46), sur la page d'essai test/pages/console.js : la vraie fenêtre, les
// vraies feuilles de style, une réponse fixe de vingt-cinq lignes. À 700 × 400, à la vraie souris et au vrai clavier : la fenêtre tient dans la page et ses deux volets défilent dans leur cadre
// (le titre et le pied restent en place), la requête se tape et se lance au clavier (Ctrl+Entrée) comme à la souris, le résultat se montre en tableau dont l'en-tête reste en haut quand il défile,
// l'onglet Python grisé dit sa raison au clic, un UPDATE montre son aperçu sans rien écrire puis s'applique au clic « Appliquer » et s'annule par le journal, un nom de table écrit son nom dans la requête, Échap ferme la fenêtre et la requête tapée est encore là à la réouverture. Ce que Grist répond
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
  const overflowing = [...mod.querySelectorAll('*')].filter(node => !node.closest('.cs-scroll, .cs-tables, .cs-journal') && node.getClientRects().length).filter(node => {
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
    statements: window.__statements.length, actions: window.__actions.length, banner: mod.querySelector('.cs-banner p') ? mod.querySelector('.cs-banner p').textContent : null,
    applyOff: mod.querySelector('[data-act=apply]') ? mod.querySelector('[data-act=apply]').getAttribute('aria-disabled') : null, done: Boolean(mod.querySelector('.cs-done')),
    journalRows: mod.querySelectorAll('.cs-j-row').length };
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

  // Une modification : l'aperçu ne part qu'en lecture et n'écrit rien ; « Appliquer » (à la vraie souris) envoie UNE action ; le journal l'annule.
  const before = await page.run(state);
  await page.click(...await page.run(centerOf, '.cs-editor'));
  await page.chord('Control', 'a');
  await page.press(...'update Personnes set Age = Age + 1'.split(''));
  await page.chord('Control', 'Enter');
  s = await page.until(() => (document.querySelector('.mod.cs .cs-banner [data-act=apply]') ? { ok: true } : null), [], 5000).catch(() => null);
  if (!s) { note('aperçu', 'un UPDATE devait montrer son aperçu avec « Appliquer »'); return found; }
  s = await page.run(state);
  if (!/25/.test(s.banner || '')) note('aperçu', `le bandeau devait dire les 25 lignes (« ${s.banner} »)`);
  if (s.applyOff === 'true') note('aperçu', '« Appliquer » devait être actif');
  if (s.actions !== before.actions) note('aperçu', 'l\'aperçu ne devait rien écrire');
  if (s.statements !== before.statements + 1) note('aperçu', `l'aperçu devait envoyer une seule lecture (${s.statements - before.statements})`);
  if (s.overflowing.length) note('débordement', `ces éléments sortent de la fenêtre avec un aperçu : ${s.overflowing.join(', ')}`);
  if (s.rows !== 25) note('aperçu', `l'aperçu devait montrer 25 lignes (${s.rows})`);
  await page.click(...await page.run(centerOf, '[data-act=apply]'));
  s = await page.until(() => (document.querySelector('.mod.cs .cs-done') ? { ok: true } : null), [], 5000).catch(() => null);
  if (!s) { note('application', 'le clic sur « Appliquer » devait montrer la modification faite'); return found; }
  s = await page.run(state);
  if (s.actions !== before.actions + 1) note('application', `« Appliquer » devait envoyer une seule action (${s.actions - before.actions})`);
  await page.click(...await page.run(centerOf, '[data-act=journal]'));
  await page.until(() => (document.querySelector('.mod.cs .cs-j-row') ? { ok: true } : null), [], 3000).catch(() => null);
  s = await page.run(state);
  if (s.journalRows !== 1) note('journal', `le journal devait montrer une modification (${s.journalRows})`);
  if (s.overflowing.length) note('débordement', `ces éléments sortent de la fenêtre avec le journal : ${s.overflowing.join(', ')}`);
  const at = await page.run(centerOf, '.cs-j-row [data-act=undo]');
  const hit = await page.run((x, y) => { const node = document.elementFromPoint(x, y); return node ? (node.closest('[data-act]') ? node.closest('[data-act]').dataset.act : node.className) : null; }, ...at);
  if (hit !== 'undo') note('journal', `le bouton « Annuler » du journal devait se laisser cliquer (le clic tombe sur « ${hit} », à ${at} ; ${await page.run(() => JSON.stringify(['.cs-out', '.cs-journal', '.cs-j-row', '[data-act=undo]'].map(q => { const r = document.querySelector(`.mod.cs ${q}`).getBoundingClientRect(); return [q, Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)]; })))})`);
  await page.click(...at);
  await delay(400);
  s = await page.run(state);
  if (s.actions !== before.actions + 2) note('annulation', `l'annulation devait envoyer une action de retour (${s.actions - before.actions})`);

  // Un refus : ce que la console ne fait pas se dit, et rien ne part au serveur.
  const sent = (await page.run(state)).statements;
  await page.click(...await page.run(centerOf, '.cs-editor'));
  await page.chord('Control', 'a');
  await page.press(...'drop table Personnes'.split(''));
  await page.chord('Control', 'Enter');
  s = await page.until(() => (document.querySelector('.mod.cs .cs-problem') ? { ok: true } : null), [], 3000).catch(() => null);
  if (!s) note('refus', 'une requête DROP devait être refusée en toutes lettres');
  if ((await page.run(state)).statements !== sent) note('refus', 'une requête refusée ne devait pas partir au serveur');

  // Échap ferme ; rouverte, la requête tapée est là.
  await page.press('Escape');
  const closed = await page.until(() => !document.querySelector('.mod.cs'), [], 2000).catch(() => false);
  if (!closed) note('Échap', 'Échap devait fermer la fenêtre');
  await page.run(() => { window.__open(); return true; });
  await page.until(() => document.querySelector('.mod.cs .cs-editor'), [], 3000).catch(() => null);
  s = await page.run(state);
  if (!s || s.query !== 'drop table Personnes') note('requête gardée', `la requête tapée devait être là à la réouverture (« ${s && s.query} »)`);
  await filesProblems(page, note, width);
  return found;
}

// ---------- le volet « Fichiers » (lot 4) ----------

const shellState = () => {
  const mod = document.querySelector('.mod.cs');
  if (!mod) return null;
  const box = mod.getBoundingClientRect();
  const shell = mod.querySelector('.cs-shell');
  const visible = node => Boolean(node && node.getClientRects().length);
  // ce qui défile (le journal, le résultat d'une requête : un refus long y défile à 360 px) déborde de son cadre par nature
  const overflowing = [...mod.querySelectorAll('*')].filter(node => !node.closest('.cs-log, .cs-out') && node.getClientRects().length).filter(node => {
    const at = node.getBoundingClientRect();
    return at.width > 0 && (at.right > box.right + 1 || at.left < box.left - 1 || at.bottom > box.bottom + 1 || at.top < box.top - 1);
  }).map(node => node.getAttribute('class') || node.tagName).slice(0, 5);
  const input = mod.querySelector('.cs-cmd');
  const run = mod.querySelector('.cs-promptbar .btn');
  const log = mod.querySelector('.cs-log');
  return { shown: visible(shell), editorShown: visible(mod.querySelector('.cs-editor')), filesPressed: mod.querySelector('[data-act=files]').getAttribute('aria-pressed'),
    sqlPressed: mod.querySelector('[data-act=sql]').getAttribute('aria-pressed'), prompt: mod.querySelector('.cs-ps1').textContent, input: input ? input.value : null,
    inputWidth: input ? Math.round(input.getBoundingClientRect().width) : 0, runShown: visible(run), runInside: run ? run.getBoundingClientRect().right <= box.right + 1 : false,
    focus: document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.fk || document.activeElement.className : null, overflowing,
    lines: [...mod.querySelectorAll('.cs-log .cs-line')].map(node => node.textContent), logScrolls: log ? log.scrollHeight > log.clientHeight : false,
    logAtBottom: log ? log.scrollHeight - log.scrollTop - log.clientHeight < 3 : false, head: mod.querySelector('.mod-head').getBoundingClientRect().bottom,
    foot: mod.querySelector('.mod-foot').getBoundingClientRect().top, calls: window.__door.state.calls.length, busyOff: run ? run.getAttribute('aria-disabled') : null };
};

// L'onglet « Fichiers » à la vraie souris et au vrai clavier : il remplace la requête, l'invite et le champ tiennent dans la fenêtre à toute largeur, une commande tapée part à Entrée comme à
// « Exécuter », le journal défile en restant au bas, la ligne tapée n'est jamais perdue, l'onglet se retrouve à la réouverture.
async function filesProblems(page, note, width) {
  await page.click(...await page.run(centerOf, '[data-act=files]'));
  let s = await page.until(() => (document.querySelector('.mod.cs .cs-cmd') && document.querySelector('.mod.cs .cs-cmd').getClientRects().length ? true : null), [], 3000).catch(() => null);
  if (!s) { note('Fichiers', 'un clic sur « Fichiers » devait montrer le volet des commandes'); return; }
  s = await page.run(shellState);
  if (!s.shown || s.editorShown) note('Fichiers', 'le volet « Fichiers » devait remplacer la requête SQL');
  if (s.filesPressed !== 'true' || s.sqlPressed !== 'false') note('Fichiers', 'l\'onglet « Fichiers » devait être celui qui est enfoncé');
  if (s.prompt.trim() !== '/ $') note('Fichiers', `l'invite devait dire la racine (« ${s.prompt} »)`);
  if (s.focus !== 'shell-cmd') note('Fichiers', `le clavier devait être dans la ligne de commande (il est sur « ${s.focus} »)`);
  if (!s.runShown || !s.runInside) note('Fichiers', '« Exécuter » devait se voir dans la fenêtre');
  if (s.inputWidth < 90) note('Fichiers', `le champ de la commande devait rester assez large (${s.inputWidth} px)`);
  if (s.overflowing.length) note('débordement', `ces éléments sortent de la fenêtre avec le volet « Fichiers » : ${s.overflowing.join(', ')}`);
  if (!(s.head < s.foot)) note('titre et pied', 'le titre et le pied devaient rester en place dans le volet « Fichiers »');

  // une commande tapée, lancée à Entrée
  await page.click(...await page.run(centerOf, '.cs-cmd'));
  await page.press(...'ls -l'.split(''));
  await page.press('Enter');
  s = await page.until(() => { const lines = document.querySelectorAll('.mod.cs .cs-log .cs-line').length; return lines > 1 ? { lines } : null; }, [], 4000).catch(() => null);
  if (!s) { note('Fichiers', 'Entrée devait lancer « ls -l » et en montrer la réponse'); return; }
  s = await page.run(shellState);
  if (s.input !== '') note('Fichiers', `le champ devait se vider une fois la ligne partie (« ${s.input} »)`);
  if (!s.lines.some(line => /Facturess?\//.test(line) || /Factures/.test(line))) note('Fichiers', `« ls -l » devait lister le dossier Factures (${s.lines.join(' | ')})`);

  // « Exécuter » à la souris, jusqu'à ce que le journal défile : il reste au bas
  for (const line of ['mkdir Neuf', 'mkdir -p A/B/C', 'cd Factures', 'ls -l', 'cd /', 'help']) {
    await page.click(...await page.run(centerOf, '.cs-cmd'));
    await page.press(...line.split(''));
    await page.click(...await page.run(centerOf, '.cs-promptbar .btn'));
    await page.until(() => (document.querySelector('.mod.cs .cs-promptbar .btn').getAttribute('aria-disabled') !== 'true' ? true : null), [], 3000).catch(() => null);
    await delay(120);
  }
  s = await page.run(shellState);
  if (!s.lines.some(line => /\/Neuf/.test(line))) note('Fichiers', `« mkdir Neuf » devait dire le dossier créé (${s.lines.slice(-6).join(' | ')})`);
  if (!s.logScrolls) note('Fichiers', 'le journal devait défiler après plusieurs commandes à 400 px de haut');
  if (!s.logAtBottom) note('Fichiers', 'le journal devait rester au bas, là où la dernière réponse s\'écrit');
  if (s.overflowing.length) note('débordement', `ces éléments sortent de la fenêtre avec un journal plein : ${s.overflowing.join(', ')}`);
  if (s.calls < 4) note('Fichiers', `les commandes devaient arriver à l'explorateur (${s.calls} gestes)`);

  // la ligne tapée et pas lancée se garde quand la fenêtre se ferme
  await page.click(...await page.run(centerOf, '.cs-cmd'));
  await page.press(...'mv Contrat Vi'.split(''));
  await page.press('Escape');
  const closed = await page.until(() => !document.querySelector('.mod.cs'), [], 2000).catch(() => false);
  if (!closed) note('Échap', 'Échap devait fermer la fenêtre, dans le volet « Fichiers » aussi');
  await page.run(() => { window.__open(); return true; });
  await page.until(() => document.querySelector('.mod.cs .cs-cmd'), [], 3000).catch(() => null);
  s = await page.run(shellState);
  if (!s || s.filesPressed !== 'true') note('onglet gardé', 'la console devait se rouvrir sur l\'onglet « Fichiers »');
  else if (s.input !== 'mv Contrat Vi') note('ligne gardée', `la ligne tapée devait être là à la réouverture (« ${s.input} »)`);
  else if (s.lines.length < 5) note('journal gardé', 'le journal devait être là à la réouverture');
  // ↑ rappelle la dernière ligne lancée, ↓ revient à ce qu'on tapait
  await page.press('ArrowUp');
  s = await page.run(shellState);
  if (s.input !== 'help') note('historique', `↑ devait rappeler la dernière commande (« ${s.input} »)`);
  await page.press('ArrowDown');
  s = await page.run(shellState);
  if (s.input !== 'mv Contrat Vi') note('historique', `↓ devait rendre la ligne tapée (« ${s.input} »)`);
  // l'onglet SQL redonne la requête tapée
  await page.click(...await page.run(centerOf, '[data-act=sql]'));
  await delay(150);
  s = await page.run(shellState);
  if (!s.editorShown || s.shown) note('Fichiers', 'un clic sur « SQL » devait rendre la requête et cacher le volet des commandes');
  if (width < 400 && s.overflowing.length) note('débordement', `ces éléments sortent de la fenêtre dans l'onglet SQL : ${s.overflowing.join(', ')}`);
}
