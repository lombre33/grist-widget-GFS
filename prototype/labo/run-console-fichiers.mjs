// Les commandes de fichiers de la console de GFS (lot 4, demande du porteur du 23/12 : « les commandes de Linux permettant de travailler dans des fichiers, qui influeront sur GFS » ; contrats
// 6.4 point 48) dans un VRAI serveur Grist (`bash vrai-serveur.sh`), avec les modèles de Publipostage+, à 700 × 400, à la vraie souris et au vrai clavier. Ce qu'un faux explorateur ne dirait pas :
// que `ls` lit ce que l'explorateur montre, que `cd` emmène l'explorateur, que `mkdir` pose la même question de table que « Nouveau dossier » (rien n'est créé sans l'accord), que `mv`, `cp`, `rm` et
// `undo` écrivent ce que la souris aurait écrit (la colonne du dossier de l'app, le nom, la corbeille et ses lignes) et que Ctrl+Z de l'explorateur défait ce que la console a fait.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-console-fichiers.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { seedFiles } from './seed.mjs';
import { PAGE_PORT, openGfs, names, folders } from './lab-pdf.mjs';
import { apply, fits } from './lab-droits.mjs';
import { contrastProblems } from './lab-pdf.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `fichiers-${lang}-${scheme}`;
const ME = 'essai@example.com';
const MODELS = 'Publipostage_Templates';
const PREFS = 'Publipostage_TemplatePreferences';
const FILING = 'GFS_Filing';
const TRASH = 'GFS_Trash';
mkdirSync(SHOTS, { recursive: true });

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sorted = list => [...list].sort();
const shot = async (run, name) => (await run.frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const modelRows = run => run.rest.rows(MODELS);
const modelNamed = async (run, name) => (await modelRows(run)).find(row => row.Name === name);
// Le dossier d'un modèle pour la personne d'essai : la ligne de ses réglages (le rangement que l'app tient elle-même).
const folderOf = async (run, name) => {
  const model = await modelNamed(run, name);
  const prefs = model ? (await run.rest.rows(PREFS)).find(row => row.TemplateId === model.id && row.User === ME) : null;
  return prefs ? prefs.Folder : null;
};
const stateRows = async run => (await run.rest.rows(FILING)).filter(row => row.User === ME && !row.App && !row.File && row.Folder).map(row => row.Folder).sort();
const reload = async run => {
  await run.frame.evaluate(() => location.reload());
  await run.frame.waitForFunction(() => document.body?.dataset.gfs === 'ready', null, { timeout: 60000 });
  await run.page.waitForTimeout(800);
};

// ---------- la console ----------

const inputOf = run => run.frame.locator('.cs-cmd');
const logOf = async run => (await run.frame.locator('.cs-log .cs-line').allInnerTexts());
const promptOf = async run => (await run.frame.locator('.cs-ps1').innerText()).trim();
const busy = run => run.frame.evaluate(() => document.querySelector('.cs-promptbar .btn').getAttribute('aria-disabled') === 'true');

async function openConsole(run) {
  await run.frame.locator('.ex-rail [data-fk=console]').click();
  await run.frame.locator('.mod.cs').waitFor({ state: 'visible' });
}
async function openFilesTab(run) {
  await openConsole(run);
  if ((await run.frame.locator('[data-fk=tab-files]').getAttribute('aria-pressed')) !== 'true') await run.frame.locator('[data-fk=tab-files]').click();
  await inputOf(run).waitFor({ state: 'visible' });
}

// Tape la ligne au clavier, la lance (Entrée, ou « Exécuter » à la souris avec `mouse`) et rend ce que la commande a répondu : les lignes du journal après la sienne. `ask` : la question de table
// que la commande pose ('yes' : on l'accepte, une table naît).
async function command(run, line, { ask = null, mouse = false, whileAsking = null, clears = false } = {}) {
  const { page, frame } = run;
  const before = (await frame.locator('.cs-line-in').count());
  await inputOf(run).click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Delete');
  await page.keyboard.type(line, { delay: 4 });
  if (mouse) await frame.locator('.cs-promptbar .btn').click(); else await page.keyboard.press('Enter');
  if (ask) {
    await frame.locator('#ask-title').waitFor({ timeout: 15000 });
    run.asked = (await frame.locator('#ask-title').textContent()).trim();
    if (whileAsking) await whileAsking(run);
    await frame.locator(`[data-fk="ask-${ask}"]`).click();
  }
  await frame.waitForFunction(([count, empty]) => (empty ? document.querySelectorAll('.cs-line').length === 0 : document.querySelectorAll('.cs-line-in').length === count)
    && document.querySelector('.cs-promptbar .btn').getAttribute('aria-disabled') !== 'true', [before + 1, clears], { timeout: 30000 });
  await page.waitForTimeout(250);
  const lines = await frame.locator('.cs-log .cs-line').evaluateAll(nodes => nodes.map(node => ({ kind: node.className.replace(/.*cs-line-(\w+).*/, '$1'), text: node.textContent })));
  const last = lines.map(line => line.kind).lastIndexOf('in');
  return lines.slice(last + 1).map(entry => `${entry.kind}:${entry.text}`);
}

// ----- 0. Les modèles de Publipostage+, rangés pour la personne d'essai.
async function prepare(run) {
  say('--- 0. les modèles de Publipostage+ ---');
  await seedFiles(run.frame, { english: true });
  run.tables = await run.rest.tables();
  check('les modèles sont là, rangés par l\'app, et ni la table du rangement ni celle de la corbeille n\'existent', !run.tables.includes(FILING) && !run.tables.includes(TRASH)
    && (run.models = (await modelRows(run)).length) >= 18, [run.tables, run.models]);
}

// Les modèles de l'app sont rangés par l'app seule (réglages sans adresse). La table du rangement apprend à GFS l'adresse de la personne : ses modèles ne retrouvent leurs dossiers que s'ils sont à elle
// (même geste que labo/run-dossiers.mjs), posé pendant que la question de la table attend.
const claimFolders = async run => {
  const prefs = (await run.rest.rows(PREFS)).filter(row => row.User === '').map(row => row.id);
  await apply(run.page, run.docId, [['BulkUpdateRecord', PREFS, prefs, { User: prefs.map(() => ME) }]]);
};

// ----- 1. L'onglet « Fichiers » et ce que `ls` lit.
async function playRead(run) {
  const { frame } = run;
  say('--- 1. l\'onglet « Fichiers », pwd, ls, help ---');
  await openConsole(run);
  check('trois onglets : SQL (choisi), Python, Fichiers', (await frame.locator('[data-fk=tab-sql]').getAttribute('aria-pressed')) === 'true'
    && (await frame.locator('[data-fk=tab-python]').getAttribute('aria-disabled')) !== 'true' && (await frame.locator('[data-fk=tab-files]').count()) === 1);
  await frame.locator('[data-fk=tab-files]').click();
  await inputOf(run).waitFor({ state: 'visible' });
  check('l\'onglet « Fichiers » montre l\'invite à la racine, le clavier est dans le champ, la requête SQL est cachée', (await promptOf(run)) === '/ $'
    && (await frame.evaluate(() => document.activeElement.classList.contains('cs-cmd'))) && !(await frame.locator('.cs-main:not(.cs-py) .cs-editor').isVisible()), await promptOf(run));
  check('le journal vide dit à quoi sert l\'onglet', (await frame.locator('.cs-log').innerText()).includes(t('cs.sh.intro').slice(0, 40)), await frame.locator('.cs-log').innerText());
  check('la fenêtre tient dans le panneau à 700 × 400 et se lit (4,5:1)', await fits(frame, '.mod.cs'));
  await shot(run, '1-onglet');
  const help = await command(run, 'help');
  check('help liste les douze commandes', help.length === 14 && ['pwd', 'ls', 'cd', 'mkdir', 'mv', 'cp', 'rm', 'rmdir', 'undo', 'redo', 'clear', 'help'].every(name => help.some(line => new RegExp(`^out:${name}\\b`).test(line))), help);
  check('pwd dit la racine', same(await command(run, 'pwd'), ['out:/']));
  const listed = await command(run, 'ls');
  check('ls montre les dossiers (avec « / ») puis les fichiers, comme l\'explorateur, les noms avec des espaces entre apostrophes',
    same(listed, ['out:Événementiel/  Facturation/  Formation/  Stock/  \'Contrat de prestation\'  \'Quittance de loyer\'  \'Support de session\'']), listed);
  const long = await command(run, 'ls -l Formation');
  check('ls -l Formation : les sous-dossiers et les fichiers avec leur type et leur app', long.some(line => /^out:d {2}'Archives 2025'\/ {2}· {2}/.test(line)) && long.some(line => /^out:- {2}'Feuille d’émargement' {2}· {2}/.test(line)), long);
  const missing = await command(run, 'ls nulle');
  check('ls d\'un nom qui n\'existe pas le dit', same(missing, [`err:${t('cs.sh.notFound', { command: 'ls', name: 'nulle' })}`]), missing);
  check('lire ne crée aucune table', same(await run.rest.tables(), run.tables), await run.rest.tables());
  await shot(run, '2-ls');
}

// ----- 2. cd emmène l'explorateur ; l'onglet, le journal et le dossier se retrouvent à la réouverture.
async function playCd(run) {
  const { page, frame } = run;
  say('--- 2. cd ---');
  // `cd` ne déplace l'explorateur qu'à la position « L'explorateur suit » (au départ, la console suit l'explorateur et `cd` ne déplace que la console)
  check('au départ le commutateur est sur « La console suit »', (await frame.locator('[data-follow][aria-pressed=true]').getAttribute('data-follow')) === 'console');
  await frame.locator('[data-follow=explorer]').click();
  const into = await command(run, 'cd Formation');
  check('cd Formation : l\'invite change', (await promptOf(run)) === '/Formation $' && into.length === 0, [await promptOf(run), into]);
  const bad = await command(run, 'cd Contrat');
  check('cd d\'un nom qui n\'existe pas le dit, sans bouger', same(bad, [`err:${t('cs.sh.notFound', { command: 'cd', name: 'Contrat' })}`]) && (await promptOf(run)) === '/Formation $', bad);
  await command(run, 'cd Archives\\ 2025');
  check('cd avec une espace protégée par « \\ »', (await promptOf(run)) === '/Formation/Archives 2025 $', await promptOf(run));
  const back = await command(run, 'cd -');
  check('cd - revient au dossier d\'avant et le dit', same(back, ['out:/Formation']) && (await promptOf(run)) === '/Formation $', back);
  await command(run, 'cd ../Stock');
  await command(run, 'cd /Formation');
  await page.keyboard.press('Escape');
  await frame.locator('.mod.cs').waitFor({ state: 'detached' });
  const crumbs = (await frame.locator('.crumbs').innerText()).replace(/\s+/g, ' ');
  check('l\'explorateur, derrière la console, est dans « Formation » : le fil d\'Ariane et la liste', crumbs.includes('Formation') && (await names(frame)).includes('Feuille d’émargement'), [crumbs, await names(frame)]);
  await openConsole(run);
  check('la console se rouvre sur l\'onglet « Fichiers », avec son journal et le dossier où l\'explorateur est', (await frame.locator('[data-fk=tab-files]').getAttribute('aria-pressed')) === 'true'
    && (await promptOf(run)) === '/Formation $' && (await logOf(run)).some(line => line.includes('cd /Formation')), [await promptOf(run), (await logOf(run)).length]);
}

// ----- 3. mkdir : la même question de table que « Nouveau dossier » ; rien n'est créé avant l'accord.
async function playMkdir(run) {
  const { frame } = run;
  say('--- 3. mkdir ---');
  const made = await command(run, 'mkdir "Archives 2024"', { ask: 'yes', whileAsking: claimFolders });
  check('mkdir pose la question de la table du rangement (rien n\'est créé avant), puis crée le dossier et le dit', run.asked === t('table.title') && same(made, [`ok:${t('cs.sh.mkdirDone', { path: '/Formation/Archives 2024' })}`]), [run.asked, made]);
  check('la table du rangement est née, avec une ligne d\'état au nom de la personne', (await run.rest.tables()).includes(FILING) && same(await stateRows(run), ['Formation/Archives 2024']), await stateRows(run));
  await shot(run, '3-mkdir');
  const again = await command(run, 'mkdir "Archives 2024"');
  check('un dossier qui existe déjà est refusé, rien n\'est écrit', again.some(line => line.startsWith('err:')) && same(await stateRows(run), ['Formation/Archives 2024']), again);
  const parents = await command(run, 'mkdir -p Nouveau/Sous/Dossier');
  check('mkdir -p crée les dossiers parents', same(parents, [`ok:${t('cs.sh.mkdirDone', { path: '/Formation/Nouveau/Sous/Dossier' })}`])
    && same(await stateRows(run), ['Formation/Archives 2024', 'Formation/Nouveau', 'Formation/Nouveau/Sous', 'Formation/Nouveau/Sous/Dossier']), await stateRows(run));
  const noParent = await command(run, 'mkdir a/b');
  check('mkdir sans -p refuse un dossier dont le parent manque', same(noParent, [`err:${t('cs.sh.mkdirParent', { name: 'a/b' })}`]), noParent);
  check('la console voit tout de suite le dossier : ls', (await command(run, 'ls')).join().includes('\'Archives 2024\'/'));
  await frame.evaluate(() => 0);
}

// ----- 4. mv : déplacer, renommer, déplacer un dossier ; la même écriture que la souris.
async function playMv(run) {
  say('--- 4. mv ---');
  const moved = await command(run, 'mv "Notes de session" "Archives 2024"');
  check('mv fichier dossier : le fichier part, la phrase le dit', same(moved, [`ok:${t('cs.sh.moved', { name: 'Notes de session', folder: '/Formation/Archives 2024' })}`]), moved);
  check('le rangement de l\'app est écrit : le dossier du modèle dans les réglages de la personne', (await folderOf(run, 'Notes de session')) === 'Formation/Archives 2024', await folderOf(run, 'Notes de session'));
  const same1 = await command(run, 'mv "Archives 2024/Notes de session" "Archives 2024"');
  check('un fichier déjà dans le dossier est dit, rien n\'est écrit', same(same1, [`err:${t('cs.sh.already', { name: 'Notes de session' })}`]), same1);
  await command(run, 'cd "Archives 2024"');
  const renamed = await command(run, 'mv "Notes de session" "Notes finales"');
  check('mv ancien nouveau : le fichier prend le nom, dans la table de l\'app', same(renamed, [`ok:${t('cs.sh.renamed', { name: 'Notes de session', to: 'Notes finales' })}`]) && (await modelNamed(run, 'Notes finales')) !== undefined
    && (await modelNamed(run, 'Notes de session')) === undefined, renamed);
  const taken = await command(run, 'mv "Notes finales" "Feuille d’émargement"');
  check('un nom déjà pris n\'est jamais écrasé', taken.length === 1 && taken[0].startsWith('err:') && (await modelNamed(run, 'Notes finales')) !== undefined, taken);
  const elsewhere = await command(run, 'mv "Notes finales" /Stock/Autre');
  check('renommer en déplaçant est refusé, en deux gestes', same(elsewhere, [`err:${t('cs.sh.renameElsewhere', { name: 'Notes finales' })}`]), elsewhere);
  await command(run, 'cd /');
  const folder = await command(run, 'mv Formation/"Archives 2024" Stock');
  check('mv dossier dossier : le dossier et son fichier partent ensemble', same(folder, [`ok:${t('cs.sh.moved', { name: 'Archives 2024', folder: '/Stock' })}`])
    && (await folderOf(run, 'Notes finales')) === 'Stock/Archives 2024' && (await stateRows(run)).includes('Stock/Archives 2024'), [folder, await folderOf(run, 'Notes finales')]);
  const inside = await command(run, 'mv Stock Stock/Archives\\ 2024');
  check('un dossier ne va pas dans lui-même', same(inside, [`err:${t('cs.sh.inside', { name: 'Stock' })}`]), inside);
  const undone = await command(run, 'undo');
  check('undo défait le dernier geste, comme Ctrl+Z de l\'explorateur : le dossier revient avec son fichier', undone.length >= 1 && (await folderOf(run, 'Notes finales')) === 'Formation/Archives 2024', [undone, await folderOf(run, 'Notes finales')]);
  await shot(run, '4-mv');
}

// ----- 5. cp, rm (corbeille) et undo.
async function playCpRm(run) {
  say('--- 5. cp, rm, undo ---');
  const countBefore = (await modelRows(run)).length;
  check('le dossier d\'où part la copie existe pour la console (Stock)', (await command(run, 'ls Stock')).join().includes('Bon de commande fournisseur'));
  const copied = await command(run, 'cp "Stock/Bon de commande fournisseur" Facturation');
  const copiedLine = copied.find(line => line.startsWith('ok:')) || '';
  check('cp fichier dossier : une copie est faite dans le dossier, la phrase de l\'explorateur et celle de la console le disent', copiedLine !== '' && copied.some(line => line.startsWith('note:')) && (await modelRows(run)).length === countBefore + 1, copied);
  const copyName = (copiedLine.match(/[«“]\s?([^»”]+?)\s?[»”]\.$/) || [])[1];
  check('la copie est rangée dans « Facturation »', copyName && (await folderOf(run, copyName)) === 'Facturation', [copyName, await folderOf(run, copyName || '')]);
  const dir = await command(run, 'cp Facturation Stock');
  check('un dossier ne se copie pas', dir.some(line => line === `err:${t('cs.sh.cpDir', { name: 'Facturation' })}`), dir);
  const trashed = await command(run, 'rm "Quittance de loyer"', { ask: 'yes' });
  check('rm met à la corbeille (la table de la corbeille se demande d\'abord) et le dit', run.asked === t('trash.table.title') && trashed.some(line => line === `ok:${t('multi.trashed', { n: 1 })}`), [run.asked, trashed]);
  check('le fichier n\'est plus dans la table de l\'app, il est dans la corbeille de GFS : rien n\'est effacé pour de bon', (await modelNamed(run, 'Quittance de loyer')) === undefined && (await run.rest.rows(TRASH)).length === 1, await run.rest.rows(TRASH));
  const undone = await command(run, 'undo');
  check('undo remet le fichier', (await modelNamed(run, 'Quittance de loyer')) !== undefined && undone.length >= 1, undone);
  const none = await command(run, 'rm *.zip');
  check('rm *.zip : rien ne correspond, rien n\'est supprimé', same(none, [`err:${t('cs.sh.noMatch', { command: 'rm', word: '*.zip' })}`]), none);
  const folderRm = await command(run, 'rm Stock');
  check('rm d\'un dossier demande -r', same(folderRm, [`err:${t('cs.sh.rmDir', { name: 'Stock' })}`]), folderRm);
  const full = await command(run, 'rm -r Stock');
  check('rm -r d\'un dossier qui a des fichiers : l\'explorateur dit de les ranger d\'abord, rien n\'est supprimé', full.includes(`note:${t('ex.folderNotEmpty')}`) && (await folders(run.frame)).length >= 0
    && (await modelRows(run)).length === countBefore + 1, full);
  const wild = await command(run, 'rm "Support de session" Contrat*');
  check('un joker et un nom ensemble : tout part à la corbeille en un geste', wild.includes(`ok:${t('multi.trashed', { n: 2 })}`) && (await modelNamed(run, 'Contrat de prestation')) === undefined, wild);
  const back = await command(run, 'undo');
  check('un seul undo remet les deux', (await modelNamed(run, 'Contrat de prestation')) !== undefined && (await modelNamed(run, 'Support de session')) !== undefined, back);
  const empty = await command(run, 'rmdir Formation/Nouveau/Sous/Dossier');
  check('rmdir supprime un dossier vide', empty.includes(`ok:${t('cs.sh.removedDir', { name: 'Dossier' })}`) && !(await stateRows(run)).includes('Formation/Nouveau/Sous/Dossier'), [empty, await stateRows(run)]);
}

// ----- 6. À la souris et au clavier : « Exécuter », ↑ rappelle, clear, la ligne tapée n'est jamais perdue.
async function playInput(run) {
  const { page, frame } = run;
  say('--- 6. la saisie ---');
  const viaButton = await command(run, 'pwd', { mouse: true });
  check('« Exécuter » (à la souris) lance la ligne', same(viaButton, ['out:/']), viaButton);
  await inputOf(run).click();
  await page.keyboard.press('ArrowUp');
  check('↑ rappelle la ligne d\'avant', (await inputOf(run).inputValue()) === 'pwd', await inputOf(run).inputValue());
  await page.keyboard.press('ArrowUp');
  check('↑ encore : l\'avant-dernière', (await inputOf(run).inputValue()) !== 'pwd', await inputOf(run).inputValue());
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  check('↓ revient à ce qu\'on tapait (rien)', (await inputOf(run).inputValue()) === '', await inputOf(run).inputValue());
  await page.keyboard.type('ls Form');
  await reload(run);
  await openConsole(run);
  check('une ligne tapée et pas lancée se retrouve après un rechargement de la page (aucun texte tapé ne se perd)', (await inputOf(run).inputValue()) === 'ls Form', await inputOf(run).inputValue());
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Delete');
  const cleared = await command(run, 'clear', { clears: true });
  check('clear vide le journal : il retrouve son invitation', cleared.length === 0 && (await frame.locator('.cs-log .cs-state').count()) === 1 && (await logOf(run)).length === 0, await logOf(run));
  const unknown = await command(run, 'cat x');
  check('une commande inconnue est dite, avec le chemin pour l\'aide', same(unknown, [`err:${t('cs.sh.unknown', { name: 'cat' })}`]), unknown);
  const pipe = await command(run, 'ls | grep x');
  check('un signe de terminal que la console ne fait pas est refusé, sans rien lancer', pipe.length === 1 && pipe[0].startsWith('err:'), pipe);
  await frame.locator('[data-fk=tab-sql]').click();
  check('l\'onglet SQL se retrouve, la ligne de commande ne s\'y mêle pas', await frame.locator('.cs-main:not(.cs-py) .cs-editor').isVisible() && !(await frame.locator('.cs-cmd').isVisible()) && (await frame.locator('.cs-main:not(.cs-py) .cs-editor').inputValue()) === '');
  await frame.locator('[data-fk=tab-files]').click();
  await shot(run, '5-saisie');
}

// ----- 7. L'explorateur voit tout ce que la console a fait, et la console ne crée que les tables qu'on lui a accordées.
async function playExplorer(run) {
  const { page, frame } = run;
  say('--- 7. l\'explorateur ---');
  await page.keyboard.press('Escape');
  await frame.locator('.mod.cs').waitFor({ state: 'detached' });
  const found = await folders(frame);
  check('l\'explorateur montre les dossiers que la console a faits ou laissés', found.length >= 1, found);
  check('les seules tables nées sont celles qu\'on a accordées : le rangement et la corbeille', same(sorted((await run.rest.tables()).filter(name => !run.tables.includes(name))), [FILING, TRASH]), await run.rest.tables());
  const rows = await modelRows(run);
  check('aucun modèle ne manque : ceux de départ sont là, plus la copie', rows.length === run.models + 1, [rows.length, run.models]);
}


// ----- 8. Tab, couleur des fichiers, console fixée en bas, dossier suivi (retours du porteur du 23/12).
const dockBox = run => run.frame.evaluate(() => {
  const at = selector => { const node = document.querySelector(selector); return node && node.getClientRects().length ? node.getBoundingClientRect() : null; };
  const stage = at('#stage');
  const dock = at('.cs-dock');
  const ex = at('.ex');
  const foot = at('.ex-foot');
  return { stage: stage && Math.round(stage.height), dock: dock && Math.round(dock.height), page: Math.round(document.body.getBoundingClientRect().height), ex: ex && Math.round(ex.height),
    footBottom: foot && Math.round(foot.bottom), dockTop: dock && Math.round(dock.top), rows: document.querySelectorAll('.ls-row').length,
    railBottom: Math.max(0, ...[...document.querySelectorAll('.ex-rail .tb')].filter(node => node.getClientRects().length).map(node => Math.round(node.getBoundingClientRect().bottom))),
    railRow: 'csShort' in document.body.dataset };
});
const typed = async (run, text) => {
  await inputOf(run).click();
  await run.page.keyboard.press('Control+A');
  await run.page.keyboard.press('Delete');
  await run.page.keyboard.type(text, { delay: 4 });
};

async function playComfort(run) {
  const { page, frame } = run;
  say('--- 8. Tab, couleurs, console fixée en bas, suivre l’explorateur ---');
  await openFilesTab(run);
  await command(run, 'cd /');
  await typed(run, 'cd Form');
  await page.keyboard.press('Tab');
  check('Tab complète « cd Form » en « cd Formation/ » et garde le clavier dans la ligne', (await inputOf(run).inputValue()) === 'cd Formation/' && (await frame.evaluate(() => document.activeElement.classList.contains('cs-cmd'))), await inputOf(run).inputValue());
  await typed(run, 'ls Formation/Feu');
  await page.keyboard.press('Tab');
  check('Tab complète un fichier au nom à espaces et à apostrophe : le nom entre apostrophes et une espace après', (await inputOf(run).inputValue()) === 'ls \'Formation/Feuille d’émargement\' ', await inputOf(run).inputValue());
  await typed(run, 'ls Fo');
  await page.keyboard.press('Tab');
  check('Tab complète un dossier unique avec sa barre oblique', (await inputOf(run).inputValue()) === 'ls Formation/', await inputOf(run).inputValue());
  await typed(run, 'ls ');
  await page.keyboard.press('Tab');
  check('Tab sur une ligne qui ne dit pas le nom commencé liste le dossier, comme un terminal', (await logOf(run)).slice(-1)[0].includes('Facturation/') && (await logOf(run)).slice(-1)[0].includes('Formation/'), (await logOf(run)).slice(-1));
  await typed(run, '');
  await page.keyboard.press('Tab');
  check('Tab sur une ligne vide passe au bouton suivant, le clavier n\'est jamais enfermé', await frame.evaluate(() => !document.activeElement.classList.contains('cs-cmd')));
  await shot(run, '6-tab');

  await command(run, 'ls');
  const colors = await frame.evaluate(() => {
    const log = document.querySelector('.cs-log');
    const rgb = value => value.match(/[\d.]+/g).slice(0, 3).map(Number);
    const lum = ([r, g, b]) => { const f = v => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const back = lum(rgb(getComputedStyle(log).backgroundColor));
    return [...log.querySelectorAll('[data-fam]')].map(span => { const [hi, lo] = [lum(rgb(getComputedStyle(span).color)), back].sort((a, b) => b - a);
      return { text: span.textContent, fam: span.dataset.fam, tinted: getComputedStyle(span).color !== getComputedStyle(span.closest('.cs-line')).color, ratio: (hi + 0.05) / (lo + 0.05) }; });
  });
  check('ls colore les fichiers de leur famille (les mêmes teintes que l\'explorateur), à 4,5:1 au moins, jamais un dossier', colors.length >= 2 && colors.every(entry => entry.tinted && entry.ratio >= 4.5 && !entry.text.endsWith('/')), colors);
  await shot(run, '7-couleurs');

  // la console fixée en bas : la scène perd la hauteur du panneau et le panneau tient à 700 × 400
  const free = await dockBox(run);
  await frame.locator('[data-fk=dock]').click();
  await frame.locator('.cs-dock').waitFor({ state: 'visible' });
  await frame.locator('.mod.cs').waitFor({ state: 'detached' });
  let box = await dockBox(run);
  check('« Fixer en bas » pose le panneau et ferme la fenêtre ; la scène perd la hauteur du panneau et rien d\'autre', box.dock >= 120 && Math.abs(box.stage + box.dock - box.page) <= 2 && Math.abs(box.ex - box.stage) <= 1, [free, box]);
  check('l\'explorateur reste utilisable au-dessus : son pied est au-dessus du panneau et la liste montre au moins trois lignes', box.footBottom <= box.dockTop + 1 && box.rows >= 3, box);
  check('la barre des modules ne passe pas sur le panneau : quand la scène a moins de 320 px elle se couche en haut', box.railBottom <= box.dockTop + 1 && (box.stage >= 320 || box.railRow), box);
  check('le panneau fixé se lit (4,5:1) et ses éléments tiennent dedans', (await contrastProblems(frame, '.cs-dock')).length === 0, await contrastProblems(frame, '.cs-dock'));
  check('le journal et le dossier ont suivi : même invite, même journal, le clavier dans la ligne', (await promptOf(run)) === '/ $' && (await logOf(run)).some(line => line.includes('ls')) && (await frame.evaluate(() => document.activeElement.classList.contains('cs-cmd'))), await promptOf(run));
  await shot(run, '8-fixee');

  // le commutateur du dossier (retour du porteur du 23/12 : trois positions), « La console suit » au départ : un dossier ouvert à la souris dans l'explorateur change l'invite
  const crumbs = () => frame.locator('nav.crumbs button').count();
  await frame.locator('.cs-dock [data-follow=console]').click();
  const pressed = () => frame.locator('.cs-dock [data-follow][aria-pressed=true]').getAttribute('data-follow');
  const choose = async mode => { await frame.locator(`.cs-dock [data-follow=${mode}]`).click(); await page.waitForTimeout(300); };
  await frame.locator('.ls-row.folder', { has: frame.locator('.t', { hasText: /^Stock$/ }) }).dblclick();
  await frame.waitForFunction(() => document.querySelector('.cs-ps1').textContent.includes('Stock'), null, { timeout: 5000 }).catch(() => {});
  check('« La console suit » (au départ) : ouvrir « Stock » dans l\'explorateur change l\'invite de la console', (await promptOf(run)) === '/Stock $' && (await pressed()) === 'console', await promptOf(run));
  const listedHere = await command(run, 'ls');
  check('et `ls` lit le dossier que l\'explorateur montre', listedHere.join().includes('Bon de commande fournisseur'), listedHere);
  await command(run, 'cd /Formation');
  check('« La console suit » : `cd` ne déplace que la console, l\'explorateur reste dans « Stock »', (await promptOf(run)) === '/Formation $' && (await crumbs()) > 0, [await promptOf(run), await crumbs()]);
  // désactivé : l'explorateur remonte, la console garde son dossier ; `cd` de la console ne bouge pas l'explorateur
  await choose('off');
  check('le commutateur dit « Désactivé » (la position choisie porte son nom)', (await pressed()) === 'off' && /Désactivé|Off/.test(await frame.locator('.cs-dock [data-follow=off]').innerText()), await pressed());
  await frame.locator('nav.crumbs button').first().click();
  await page.waitForTimeout(300);
  check('désactivé : l\'explorateur remonte à la racine, la console garde « /Formation »', (await promptOf(run)) === '/Formation $' && !(await crumbs()), await promptOf(run));
  await command(run, 'cd /Stock');
  check('désactivé : `cd` change le dossier de la console, l\'explorateur reste à la racine', (await promptOf(run)) === '/Stock $' && !(await crumbs()) && (await folders(frame)).includes('Formation'), [await promptOf(run), await folders(frame)]);
  await command(run, 'cd /Formation');
  const mvAway = await command(run, 'ls -l');
  check('désactivé, les commandes lisent le dossier de la console (les fichiers de « Formation »), non celui de l\'explorateur', mvAway.some(line => line.includes('Feuille d’émargement')), mvAway);
  // « L'explorateur suit » : il va dans le dossier de la console, `cd` le déplace, ce que l'on ouvre à la souris ne déplace pas la console
  await choose('explorer');
  check('« L\'explorateur suit » emmène l\'explorateur dans le dossier de la console (« Formation »)', (await pressed()) === 'explorer' && (await crumbs()) > 0 && (await promptOf(run)) === '/Formation $', [await crumbs(), await promptOf(run)]);
  await command(run, 'cd /');
  check('« L\'explorateur suit » : `cd /` remonte aussi l\'explorateur à la racine', (await promptOf(run)) === '/ $' && !(await crumbs()), [await promptOf(run), await crumbs()]);
  await frame.locator('.ls-row.folder', { has: frame.locator('.t', { hasText: /^Stock$/ }) }).dblclick();
  await page.waitForTimeout(400);
  check('« L\'explorateur suit » : ouvrir « Stock » à la souris ne déplace pas la console', (await promptOf(run)) === '/ $' && (await crumbs()) > 0, [await promptOf(run), await crumbs()]);
  await choose('console');
  check('« La console suit » rallumé : la console reprend le dossier de l\'explorateur (« Stock »)', (await promptOf(run)) === '/Stock $' && (await pressed()) === 'console', await promptOf(run));
  await frame.locator('nav.crumbs button').first().click();
  await page.waitForTimeout(300);
  check('et l\'explorateur qui remonte à la racine ramène la console à la racine', (await promptOf(run)) === '/ $', await promptOf(run));

  // la poignée, à la vraie souris, et « Dans une fenêtre »
  const before = (await dockBox(run)).dock;
  const grip = await frame.locator('.cs-dock-grip').boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2 - 40, { steps: 8 });
  await page.mouse.up();
  const after = (await dockBox(run)).dock;
  check('la poignée tirée de 40 px vers le haut grandit le panneau d\'autant', after >= before + 30 && after <= before + 50, [before, after]);
  await frame.locator('.cs-dock [data-act=window]').click();
  await frame.locator('.mod.cs').waitFor({ state: 'visible' });
  box = await dockBox(run);
  check('« Dans une fenêtre » rend la fenêtre sur « Fichiers » et la page d\'avant (la scène a repris toute la hauteur)', !box.dock && box.stage === box.page && (await frame.locator('[data-fk=tab-files]').getAttribute('aria-pressed')) === 'true', box);
  check('devant la requête les deux réglages sont grisés (jamais cachés) et la raison se lit', await (async () => {
    await frame.locator('[data-fk=tab-sql]').click();
    return (await frame.locator('[data-fk=dock]').getAttribute('aria-disabled')) === 'true' && (await frame.locator('[data-follow][aria-disabled=true]').count()) === 3;
  })());
  await page.keyboard.press('Escape');
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  const run = await openGfs(context, { lang, mirrors: true });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await prepare(run);
  await playRead(run);
  await playCd(run);
  await playMkdir(run);
  await playMv(run);
  await playCpRm(run);
  await playInput(run);
  await playExplorer(run);
  await playComfort(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console du navigateur', unexpected.length === 0, unexpected);
} finally {
  await browser.close();
  pages.close();
}
