// La console SQL de GFS sous Firefox (règle du 03/11 : toute nouvelle interface ajoute ses mesures ; lots 1 et 5 du 23/12, contrats 6.4 points 45 et 46), sur la page d'essai test/pages/console.js : la vraie fenêtre, les
// vraies feuilles de style, une réponse fixe de vingt-cinq lignes. À 700 × 400, à la vraie souris et au vrai clavier : la fenêtre tient dans la page et ses deux volets défilent dans leur cadre
// (le titre et le pied restent en place), la requête se tape et se lance au clavier (Ctrl+Entrée) comme à la souris, le résultat se montre en tableau dont l'en-tête reste en haut quand il défile,
// le volet Python (script, sortie, aperçu, « Appliquer »), un UPDATE montre son aperçu sans rien écrire puis s'applique au clic « Appliquer » et s'annule par le journal, un nom de table écrit son nom dans la requête, Échap ferme la fenêtre et la requête tapée est encore là à la réouverture. Ce que Grist répond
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
  const overflowing = [...mod.querySelectorAll('*')].filter(node => !node.closest('.cs-scroll, .cs-tables, .cs-journal, .cs-py-out') && node.getClientRects().length).filter(node => {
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
  if (s.pythonOff === 'true') note('Python', 'l\'onglet Python devait être libre');
  if (s.copyOff !== 'true') note('Copier', '« Copier » devait être grisé avant tout résultat');
  if (s.focus !== 'editor') note('focus', `le clavier devait être dans la requête (il est sur « ${s.focus} »)`);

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
  await pythonProblems(page, note);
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
  await completionProblems(page, note);
  // l'onglet SQL redonne la requête tapée
  await page.click(...await page.run(centerOf, '[data-act=sql]'));
  await delay(150);
  s = await page.run(shellState);
  if (!s.editorShown || s.shown) note('Fichiers', 'un clic sur « SQL » devait rendre la requête et cacher le volet des commandes');
  if (width < 400 && s.overflowing.length) note('débordement', `ces éléments sortent de la fenêtre dans l'onglet SQL : ${s.overflowing.join(', ')}`);
  await sqlCompletionProblems(page, note);
  await dockProblems(page, note, width);
}

// ---------- Tab et la couleur (retours du 23/12) ----------

const colorState = () => {
  const log = document.querySelector('.cs-log');
  const span = log && log.querySelector('[data-fam]');
  if (!span) return null;
  const rgb = value => value.match(/[\d.]+/g).slice(0, 3).map(Number);
  const lum = ([r, g, b]) => { const f = v => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const [hi, lo] = [lum(rgb(getComputedStyle(span).color)), lum(rgb(getComputedStyle(log).backgroundColor))].sort((a, b) => b - a);
  const plain = [...log.querySelectorAll('.cs-line-out')].find(line => !line.querySelector('[data-fam]') && line.textContent.trim());
  return { fam: span.dataset.fam, color: getComputedStyle(span).color, line: getComputedStyle(span.closest('.cs-line')).color, ratio: (hi + 0.05) / (lo + 0.05), plain: Boolean(plain) };
};

// Tab à la vraie touche dans la ligne de commande : complète le nom commencé (un dossier prend sa barre oblique), liste ce qui reste, ne retient pas le clavier sur une ligne
// vide ; `ls` colore le nom d'un fichier de sa famille, à 4,5:1 au moins sur le fond du journal.
async function completionProblems(page, note) {
  const erase = async () => { await page.click(...await page.run(centerOf, '.cs-cmd')); await page.chord('Control', 'a'); await page.press('Backspace'); };
  await erase();
  await page.press(...'ls Fac'.split(''), 'Tab');
  let s = await page.run(shellState);
  if (s.input !== 'ls Factures/') note('Tab', `Tab devait compléter « ls Fac » en « ls Factures/ » (« ${s.input} »)`);
  if (s.focus !== 'shell-cmd') note('Tab', `le clavier devait rester dans la ligne de commande (« ${s.focus} »)`);
  await erase();
  await page.press(...'ls Factures/Fa'.split(''), 'Tab', 'Tab');
  s = await page.run(shellState);
  if (!s.lines.some(line => /Facture avril\.pdf/.test(line) && /Facture mars\.pdf/.test(line))) note('Tab', `deux Tab devaient lister les deux factures (${s.lines.slice(-3).join(' | ')})`);
  if (s.focus !== 'shell-cmd') note('Tab', 'le clavier devait rester dans la ligne après la liste');
  await erase();
  await page.press('Tab');
  s = await page.run(shellState);
  if (s.focus !== 'shell-run') note('Tab', `Tab sur une ligne vide devait passer au bouton suivant, non rester enfermé (« ${s.focus} »)`);
  await erase();
  await page.press(...'ls'.split(''), 'Enter');
  await page.until(() => [...document.querySelectorAll('.cs-log .cs-line-out')].some(line => /Contrat/.test(line.textContent)) || null, [], 3000).catch(() => null);
  const colors = await page.run(colorState);
  if (!colors) note('couleur', '« ls » devait colorer le nom d\'un fichier (data-fam)');
  else {
    if (colors.color === colors.line) note('couleur', `le nom d'un fichier devait avoir sa teinte (${colors.color} comme le texte)`);
    if (colors.ratio < 4.5) note('contraste', `la teinte d'un nom devait tenir 4,5:1 sur le fond du journal (${colors.ratio.toFixed(2)})`);
  }
}

// Tab dans la requête : le mot commencé se complète d'après les tables et colonnes du document ; plusieurs noms se lisent sous la requête ; Tab sans mot passe au bouton suivant.
async function sqlCompletionProblems(page, note) {
  const value = () => page.run(() => ({ text: document.querySelector('.mod.cs .cs-editor').value, hint: document.querySelector('.mod.cs .cs-hint').textContent, hintShown: document.querySelector('.mod.cs .cs-hint').getClientRects().length > 0,
    focus: document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.fk : null }));
  const erase = async () => { await page.click(...await page.run(centerOf, '.cs-editor')); await page.chord('Control', 'a'); await page.press('Backspace'); };
  await erase();
  await page.press(...'select * from Pers'.split(''), 'Tab');
  let s = await value();
  if (s.text !== 'select * from Personnes') note('Tab SQL', `Tab devait compléter la table (« ${s.text} »)`);
  if (s.focus !== 'editor') note('Tab SQL', 'le clavier devait rester dans la requête');
  await page.press(...' where Ag'.split(''), 'Tab');
  s = await value();
  if (s.text !== 'select * from Personnes where Age') note('Tab SQL', `Tab devait compléter la colonne (« ${s.text} »)`);
  await erase();
  await page.press(...'select Se'.split(''), 'Tab');
  s = await value();
  if (!s.hintShown || !/Service/.test(s.hint)) note('Tab SQL', `plusieurs noms devaient se lire sous la requête (« ${s.hint} »)`);
  await page.press('x');
  s = await value();
  if (s.hintShown) note('Tab SQL', 'la liste sous la requête devait disparaître à la frappe suivante');
  await erase();
  await page.press('Tab');
  s = await value();
  if (s.focus === 'editor') note('Tab SQL', 'Tab sans mot commencé devait passer au bouton suivant, non rester dans la requête');
}

// La console fixée en bas, à la vraie souris et au vrai clavier : la scène perd la hauteur du panneau et rien d'autre, le journal et la ligne tapée passent d'un coup, la poignée tire la
// hauteur (souris et flèches), « Suivre l'explorateur » lie ou délie le dossier, « Dans une fenêtre » rend la fenêtre, la page redevient celle d'avant.
const dockState = () => {
  const dock = document.querySelector('.cs-dock');
  const stage = document.getElementById('stage').getBoundingClientRect();
  const page = document.body.getBoundingClientRect();
  const box = dock ? dock.getBoundingClientRect() : null;
  const input = dock ? dock.querySelector('.cs-cmd') : null;
  const overflowing = dock ? [...dock.querySelectorAll('*')].filter(node => !node.closest('.cs-log') && node.getClientRects().length).filter(node => {
    const at = node.getBoundingClientRect();
    return at.width > 0 && (at.right > box.right + 1 || at.left < box.left - 1 || at.bottom > box.bottom + 1 || at.top < box.top - 1);
  }).map(node => node.getAttribute('class') || node.tagName).slice(0, 5) : [];
  const follow = dock ? [...dock.querySelectorAll('[data-follow]')].find(button => button.getAttribute('aria-pressed') === 'true') : null;
  return { docked: Boolean(dock), flagged: 'csDock' in document.body.dataset, windowOpen: Boolean(document.querySelector('.mod.cs')), height: box ? Math.round(box.height) : 0, stageHeight: Math.round(stage.height),
    stageTop: Math.round(stage.top), bottom: box ? Math.round(box.bottom) : 0, page: Math.round(page.height), overflowing, input: input ? input.value : null,
    prompt: dock ? dock.querySelector('.cs-ps1').textContent : '', lines: dock ? dock.querySelectorAll('.cs-log .cs-line').length : 0, filled: dock ? dock.querySelectorAll('.cs-promptbar .btn.primary').length : 0,
    follow: follow ? follow.dataset.follow : null, grip: dock ? Number(dock.querySelector('.cs-dock-grip').getAttribute('aria-valuenow')) : 0,
    focus: document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.fk : null, explorer: window.__door.state.cwd, windowBtn: window.__door ? null : null };
};
const centerAny = selector => { const node = document.querySelector(selector); if (!node || !node.getClientRects().length) return null; const box = node.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; };

async function dockProblems(page, note, width) {
  // « Fixer en bas » est grisé devant la requête et dit pourquoi, au clic
  await page.click(...await page.run(centerOf, '[data-act=dock]'));
  const grey = await page.run(() => ({ off: document.querySelector('.mod.cs [data-act=dock]').getAttribute('aria-disabled'), note: document.querySelector('.mod.cs .cs-note').textContent, still: Boolean(document.querySelector('.mod.cs')) }));
  if (grey.off !== 'true' || !grey.note || !grey.still) note('Fixer en bas', `devant la requête « Fixer en bas » devait être grisé et dire pourquoi (${JSON.stringify(grey)})`);
  await page.click(...await page.run(centerOf, '[data-act=files]'));
  await delay(150);
  const before = await page.run(dockState);
  await page.run(() => { window.__explorerGoes(''); return true; });
  await page.click(...await page.run(centerOf, '.cs-cmd'));
  await page.press(...'ls Fa'.split(''));
  await page.click(...await page.run(centerOf, '[data-act=dock]'));
  let s = await page.until(() => (document.querySelector('.cs-dock') ? true : null), [], 3000).catch(() => null);
  if (!s) { note('Fixer en bas', 'un clic sur « Fixer en bas » devait poser le panneau'); return; }
  s = await page.run(dockState);
  if (s.windowOpen) note('Fixer en bas', 'la fenêtre devait se fermer quand le panneau se pose');
  if (!s.flagged) note('Fixer en bas', 'la page devait porter la marque du panneau (data-cs-dock)');
  if (Math.abs(s.stageHeight + s.height - s.page) > 2 || s.stageTop !== 0 || Math.abs(s.bottom - s.page) > 2) note('Fixer en bas', `la scène devait perdre la hauteur du panneau et lui laisser le bas (scène ${s.stageHeight}, panneau ${s.height}, page ${s.page})`);
  if (s.stageHeight < 150) note('Fixer en bas', `la scène devait garder de la place au-dessus du panneau à 400 px de haut (${s.stageHeight} px)`);
  if (s.input !== 'ls Fa') note('Fixer en bas', `la ligne tapée devait passer au panneau (« ${s.input} »)`);
  if (s.lines < 5) note('Fixer en bas', 'le journal devait passer au panneau');
  if (s.focus !== 'shell-cmd') note('Fixer en bas', `le clavier devait être dans la ligne du panneau (« ${s.focus} »)`);
  if (s.filled) note('un seul bleu', '« Exécuter » du panneau fixé ne devait pas être un bouton plein (celui de l\'explorateur l\'est déjà)');
  if (s.overflowing.length) note('débordement', `ces éléments sortent du panneau fixé à ${width} px : ${s.overflowing.join(', ')}`);
  if (s.follow !== 'console') note('dossier', 'le commutateur devait être sur « La console suit » au départ');
  // une commande tapée dans le panneau part et se lit
  const lines = s.lines;
  await page.press('Tab', 'Enter');
  await page.until(() => document.querySelectorAll('.cs-dock .cs-log .cs-line').length > 0 || null, [], 3000);
  await delay(250);
  s = await page.run(dockState);
  if (s.lines <= lines) note('panneau', 'une commande tapée dans le panneau devait écrire dans son journal');
  // la poignée tire la hauteur, à la souris ; les flèches l'ajustent
  const start = s.height;
  const [gx, gy] = await page.run(centerAny, '.cs-dock-grip');
  await page.drag([gx, gy], [gx, gy - 40]);
  await delay(200);
  s = await page.run(dockState);
  if (s.height < start + 25 || s.height > start + 55) note('poignée', `tirer la poignée de 40 px vers le haut devait grandir le panneau de ~40 px (${start} → ${s.height})`);
  if (s.height > 400 - 160 + 1) note('poignée', 'le panneau devait laisser 160 px à la scène');
  const tall = s.height;
  await page.press('ArrowDown');
  s = await page.run(dockState);
  if (s.height !== tall - 16) note('poignée', `la flèche ↓ devait réduire de 16 px (${tall} → ${s.height})`);
  // le commutateur du dossier : « La console suit » (au départ) l'invite suit l'explorateur et `cd` ne déplace que la console ; « Désactivé » chacun garde son dossier ;
  // « L'explorateur suit » `cd` déplace aussi l'explorateur, et l'explorateur ne déplace pas la console
  // large : un clic sur la position voulue ; sous 520 px il ne reste que la position choisie, et un clic passe à la suivante
  const pick = mode => async () => {
    for (let tries = 0; tries < 3; tries += 1) {
      if ((await page.run(dockState)).follow === mode) break;
      const at = (await page.run(centerAny, `.cs-dock [data-follow=${mode}]`)) || await page.run(centerAny, '.cs-dock [data-follow][aria-pressed=true]');
      await page.click(...at);
    }
    return page.run(dockState);
  };
  const typeCommand = async line => { await page.click(...await page.run(centerAny, '.cs-dock .cs-cmd')); await page.press(...line.split(''), 'Enter'); await delay(400); return page.run(dockState); };
  await page.run(() => { window.__explorerGoes('Notes'); return true; });
  s = await page.run(dockState);
  if (!/Notes/.test(s.prompt)) note('dossier', `« La console suit » : l'invite devait suivre l'explorateur (« ${s.prompt} »)`);
  s = await typeCommand('cd /Factures');
  if (!/Factures/.test(s.prompt) || s.explorer !== 'Notes') note('dossier', `« La console suit » : \`cd\` devait changer le dossier de la console sans bouger l'explorateur (« ${s.prompt} », explorateur « ${s.explorer} »)`);
  s = await pick('off')();
  if (s.follow !== 'off') note('dossier', 'un clic sur « Désactivé » devait l\'enfoncer (aria-pressed)');
  await page.run(() => { window.__explorerGoes(''); return true; });
  s = await page.run(dockState);
  if (!/Factures/.test(s.prompt)) note('dossier', `« Désactivé » : la console devait garder son dossier quand l'explorateur change (« ${s.prompt} »)`);
  s = await typeCommand('cd /Notes');
  if (!/Notes/.test(s.prompt) || s.explorer !== '') note('dossier', `« Désactivé » : \`cd\` devait changer le dossier de la console sans bouger l'explorateur (« ${s.prompt} », explorateur « ${s.explorer} »)`);
  s = await pick('explorer')();
  if (s.follow !== 'explorer' || s.explorer !== 'Notes') note('dossier', `« L'explorateur suit » devait emmener l'explorateur dans le dossier de la console (« ${s.follow} », explorateur « ${s.explorer} »)`);
  s = await typeCommand('cd /Factures');
  if (!/Factures/.test(s.prompt) || s.explorer !== 'Factures') note('dossier', `« L'explorateur suit » : \`cd\` devait déplacer aussi l'explorateur (« ${s.prompt} », explorateur « ${s.explorer} »)`);
  await page.run(() => { window.__explorerGoes(''); return true; });
  s = await page.run(dockState);
  if (!/Factures/.test(s.prompt)) note('dossier', `« L'explorateur suit » : l'explorateur ne devait pas déplacer la console (« ${s.prompt} »)`);
  s = await pick('console')();
  if (s.follow !== 'console' || /Factures/.test(s.prompt)) note('dossier', `« La console suit » rallumé : la console devait reprendre le dossier de l'explorateur (« ${s.prompt} »)`);
  // Échap dans le panneau ne ferme rien : il rend le clavier à la page ; « Dans une fenêtre » rend la fenêtre et la page d'avant
  await page.click(...await page.run(centerAny, '.cs-dock .cs-cmd'));
  await page.press('Escape');
  s = await page.run(dockState);
  if (!s.docked) note('panneau', 'Échap ne devait pas fermer le panneau fixé');
  await page.click(...await page.run(centerAny, '.cs-dock [data-act=window]'));
  s = await page.until(() => (document.querySelector('.mod.cs') ? true : null), [], 3000).catch(() => null);
  s = await page.run(dockState);
  if (s.docked || s.flagged || !s.windowOpen) note('Dans une fenêtre', 'le panneau devait se retirer et la fenêtre revenir');
  if (Math.abs(s.stageHeight - before.stageHeight) > 1) note('page d\'avant', `fermé, la scène devait retrouver sa hauteur (${before.stageHeight} → ${s.stageHeight})`);
  // fixée de nouveau, « Fermer » du panneau la retire
  await page.click(...await page.run(centerOf, '[data-act=dock]'));
  await page.until(() => (document.querySelector('.cs-dock') ? true : null), [], 3000).catch(() => null);
  await page.click(...await page.run(centerAny, '.cs-dock [data-act=close]'));
  await delay(150);
  s = await page.run(dockState);
  if (s.docked || s.flagged || Math.abs(s.stageHeight - before.stageHeight) > 1) note('Fermer', `« Fermer » devait retirer le panneau et rendre la page d'avant (${JSON.stringify(s)})`);
}


// ---------- le volet « Python » (lot 2, contrats 6.4 point 52) ----------

const pyState = () => {
  const mod = document.querySelector('.mod.cs');
  const shown = node => Boolean(node && node.getClientRects().length);
  const editor = mod.querySelector('.cs-py-editor');
  const err = mod.querySelector('.cs-py-err');
  const log = mod.querySelector('.cs-py-log');
  return { editor: shown(editor), sqlEditor: shown(mod.querySelector('.cs-main:not(.cs-py) .cs-editor')), side: shown(mod.querySelector('.cs-side')), value: editor.value,
    focus: document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.fk : null, log: log && !log.hidden ? log.textContent : '',
    errColor: err ? getComputedStyle(err).color : '', logColor: log ? getComputedStyle(log).color : '', rows: mod.querySelectorAll('.cs-py-result .cs-grid tbody tr').length,
    apply: shown(mod.querySelector('[data-act=apply]')), undo: shown(mod.querySelector('[data-act=undo]')), banner: (mod.querySelector('.cs-banner p') || {}).textContent || '',
    primaries: [...mod.querySelectorAll('.btn.primary')].filter(shown).length, stopOff: mod.querySelector('[data-pyact=stop]').getAttribute('aria-disabled'),
    runOff: mod.querySelector('[data-pyact=run]').getAttribute('aria-disabled'), followOff: mod.querySelector('[data-follow=off]').getAttribute('aria-disabled'),
    pressed: mod.querySelector('[data-act=python]').getAttribute('aria-pressed'), actions: window.__actions.length, scripts: window.__scripts.length,
    note: mod.querySelector('.cs-note').textContent, editorH: editor.getBoundingClientRect().height,
    fileName: (mod.querySelector('.cs-py-name') || {}).textContent || '', mark: (mod.querySelector('.cs-py-mark') || {}).textContent || '',
    saveOff: mod.querySelector('[data-pyact=save]').getAttribute('aria-disabled'), newOff: mod.querySelector('[data-pyact=new]').getAttribute('aria-disabled'),
    fileH: Math.round(mod.querySelector('.cs-py-file').getBoundingClientRect().height), named: window.__named.length,
    fileFits: mod.querySelector('.cs-py-file').lastElementChild.getBoundingClientRect().right <= mod.querySelector('.cs-py-file').getBoundingClientRect().right + 1 };
};

// Le volet Python à la vraie souris et au vrai clavier : il remplace la requête et garde la liste des tables ; Tab décale le début d'une ligne et laisse le clavier
// passer ailleurs ; Ctrl+Entrée lance le script ; la sortie se lit, l'erreur en rouge de texte ; l'aperçu n'a qu'un bouton plein (« Appliquer ») et n'écrit rien ;
// le clic écrit en UN envoi ; « Arrêter » est grisé quand rien ne tourne.
async function pythonProblems(page, note) {
  await page.click(...await page.run(centerOf, '[data-act=python]'));
  await delay(200);
  let s = await page.run(pyState);
  if (s.pressed !== 'true' || !s.editor) note('Python', 'un clic sur Python devait montrer le script');
  if (s.sqlEditor) note('Python', 'la requête SQL devait se cacher derrière le script');
  if (!s.side) note('Python', 'la liste des tables devait rester à gauche du script');
  if (s.followOff !== 'true') note('Python', 'les réglages de la console de fichiers devaient être grisés devant le script');
  if (s.stopOff !== 'true' || s.runOff !== 'false') note('Python', `« Arrêter » devait être grisé et « Lancer » libre au départ (${s.stopOff}, ${s.runOff})`);
  if (!s.fileName || s.mark || s.saveOff !== 'true' || s.newOff !== 'false') note('script', `sans texte, la ligne du fichier dit « sans nom », rien de « pas enregistré », « Enregistrer » grisé et « Nouveau » libre (« ${s.fileName} », « ${s.mark} », ${s.saveOff}, ${s.newOff})`);
  if (s.fileH > 32 || !s.fileFits) note('script', `la ligne du fichier devait tenir sur une rangée, ses boutons dedans (${s.fileH} px, boutons dedans : ${s.fileFits})`);
  await page.click(...await page.run(centerOf, '.cs-py-editor'));
  await page.press('Tab');
  s = await page.run(pyState);
  if (s.value !== '    ' || s.focus !== 'py-editor') note('Tab Python', `Tab en début de ligne devait décaler de quatre espaces (« ${s.value} », clavier sur ${s.focus})`);
  await page.chord('Control', 'a');
  await page.press('Delete');
  await page.press(...'x = 1'.split(''), 'Tab');
  s = await page.run(pyState);
  if (s.value !== 'x = 1' || s.focus !== 'py-run') note('Tab Python', `Tab après du texte devait passer au bouton suivant sans rien écrire (« ${s.value} », clavier sur ${s.focus})`);
  await page.click(...await page.run(centerOf, '.cs-py-editor'));
  await page.chord('Control', 'a');
  await page.press('Delete');
  await page.press(...'if a:'.split(''), 'Enter', ...'y'.split(''));
  s = await page.run(pyState);
  if (s.value !== 'if a:\n    y') note('Entrée Python', `Entrée après « : » devait garder le retrait (« ${s.value} »)`);
  await page.chord('Control', 'a');
  await page.press('Delete');
  await page.press(...'print(1)'.split(''));
  const before = await page.run(pyState);
  if (!before.mark || before.saveOff !== 'false') note('script', `un texte sans fichier devait dire « pas enregistré » et allumer « Enregistrer » (« ${before.mark} », ${before.saveOff})`);
  await page.chord('Control', 's');
  await delay(300);
  s = await page.run(pyState);
  if (s.named !== before.named + 1) note('Ctrl+S', `Ctrl+S dans le script devait demander le nom (le navigateur n'enregistre pas la page) : ${before.named} → ${s.named}`);
  if (s.value !== 'print(1)') note('Ctrl+S', `le texte devait rester dans l'éditeur quand le nom est refusé (« ${s.value} »)`);
  await page.chord('Control', 'Enter');
  s = await page.until(() => { const st = document.querySelectorAll('.mod.cs .cs-py-result .cs-grid tbody tr').length; return st ? { rows: st } : null; }, [], 5000).catch(() => null);
  if (!s) { note('Python', 'Ctrl+Entrée devait lancer le script et montrer l\'aperçu de ce qu\'il propose'); return; }
  s = { ...await page.run(pyState), ...await page.run(state) };
  if (s.scripts !== before.scripts + 1) note('Python', 'le script devait partir une fois dans le moteur');
  if (!/bonjour/.test(s.log) || !/25 lignes lues/.test(s.log)) note('sortie', `la sortie du script devait se lire (« ${s.log.replace(/\n/g, ' | ')} »)`);
  if (s.errColor === s.logColor) note('sortie', `la ligne d'erreur devait prendre une couleur à elle (${s.errColor})`);
  if (s.rows !== 4 || !s.apply) note('aperçu', `l'aperçu devait montrer quatre lignes et « Appliquer » (${s.rows} lignes, bouton ${s.apply})`);
  if (!/4/.test(s.banner)) note('aperçu', `la phrase de l'aperçu devait dire quatre lignes (« ${s.banner} »)`);
  if (s.actions !== before.actions) note('aperçu', 'l\'aperçu ne devait rien écrire');
  if (s.primaries !== 1) note('un seul bleu', `un seul bouton plein devait se voir devant l'aperçu (${s.primaries})`);
  if (s.overflowing.length) note('débordement', `ces éléments sortent de la fenêtre avec l'aperçu du script : ${s.overflowing.join(', ')}`);
  if (!(s.head < s.foot)) note('titre et pied', 'le titre et le pied devaient rester en place');
  await page.click(...await page.run(centerOf, '[data-act=apply]'));
  s = await page.until(() => (document.querySelector('.mod.cs [data-act=undo]') ? { ok: true } : null), [], 4000).catch(() => null);
  if (!s) { note('Appliquer', 'le clic sur « Appliquer » devait montrer ce qui est écrit, avec « Annuler »'); return; }
  s = await page.run(pyState);
  if (s.actions !== before.actions + 1) note('Appliquer', `un seul envoi devait partir (${s.actions - before.actions})`);
  if (s.primaries !== 1) note('un seul bleu', `un seul bouton plein devait se voir après l'écriture (${s.primaries})`);
  // retour à la requête : le script reste là pour la suite
  await page.click(...await page.run(centerOf, '[data-act=sql]'));
  await delay(150);
  s = await page.run(pyState);
  if (s.editor || !s.sqlEditor) note('Python', 'un clic sur SQL devait rendre la requête et cacher le script');
}
