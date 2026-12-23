// « Partager » un script Python enregistré (console, lot 3b du 23/12 : « Oui, avant les déclencheurs » ; contrats 6.4 point 55, `SCRIPTS_TARGET`) dans un VRAI Grist (`bash vrai-serveur.sh`), à 700 × 400, à la
// vraie souris, à trois comptes en trois temps (un seul compte à la fois, GRIST_EMAIL ; l'état passe par /tmp/partager-scripts-etat.json). Ce qu'un faux Grist ne dirait pas : les règles d'accès que GFS pose sur
// `GFS_Scripts`, ce que Grist répond à une écriture refusée (le texte que `ScriptReadOnly` reconnaît), et le parcours de la personne qui n'a qu'un script en lecture : son texte ne se perd pas.
//   PHASE=proprietaire  trois scripts d'avant (la table du 23/12, SANS la colonne d'auteur) ; « Partager… » : activer (la question cite GFS_Scripts), Grist recharge, la fenêtre revient ; `GFS_Author` et les colonnes
//                       d'aide sont posées, les scripts d'avant restent lisibles de tous, puis sont attribués au propriétaire ; un script créé après n'est lu que de son auteur ; « Écriture » à l'éditeur.
//   PHASE=editeur       editor@ : lit les scripts d'avant, pas le privé ; écrit celui qu'on lui a ouvert en écriture, pas celui qu'il ne fait que lire ; ne crée pas un script au nom d'un autre ; ouvre un script en
//                       lecture seule, le change, « Enregistrer » : la question propose une copie à son nom, le texte est gardé ; il partage sa copie avec viewer@ par la fenêtre.
//   PHASE=lecteur       viewer@ : lit les scripts d'avant et la copie de l'éditeur, pas le privé ; n'écrit rien.
// LAB_LANG=fr|en, LAB_SCHEME=light|dark.
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, names, goTo, waitForNames, openRowMenu, rowOf, contrastProblems, shot as pdfShot } from './lab-pdf.mjs';
import { gfsFrame, fits, shareWithEditorAndViewer, apply, records } from './lab-droits.mjs';
import { SCRIPT_COLUMNS } from '../js/files/script-files.js';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const phase = process.env.PHASE || 'proprietaire';
const STATE = process.env.PARTAGER_SCRIPTS_ETAT || '/tmp/partager-scripts-etat.json';
const { t } = createI18n(lang);
const SCRIPTS = 'GFS_Scripts';
const OWNER = 'essai@example.com', EDITOR = 'editor@example.com', VIEWER = 'viewer@example.com';
const OLD = 'Ancien', WRITABLE = 'Écriture', OTHER = 'Autre ancien', PRIVATE = 'Privé du propriétaire', COPY = `${OLD} (2)`;
const shot = (frame, name) => pdfShot(frame, `partager-scripts-${lang}-${scheme}-${name}`);
const panel = async frame => (await frame.locator('.mod.sh').innerText()).replace(/\s+/g, ' ');
// La lecture légère (`/sql`) est refusée à qui n'est pas propriétaire d'un document à règles d'accès : GFS le dit (un avertissement) et relit les tables en entier.
const LIGHT = /la lecture légère des fichiers est éteinte pour cette session/;
const unexpected = run => run.problems.filter(problem => !run.allow.some(known => known.test(problem)) && !LIGHT.test(problem));
const list = async run => { const found = await records(run.page, run.docId, SCRIPTS); return Array.isArray(found) ? found.map(row => ({ id: row.id, ...row.fields })) : []; };
const namesOf = async run => (await list(run)).map(row => row.Name).sort();
const write = async (run, actions) => (await apply(run.page, run.docId, actions));
const status = answer => (typeof answer === 'number' ? answer : answer && answer.status);

async function openShareFor(frame, name) {
  await openRowMenu(frame, name);
  await frame.getByRole('menuitem', { name: new RegExp(`^${t('share.menu')}`) }).click();
  await frame.locator('.mod.sh .rt-content').waitFor();
}
const closeShare = async frame => { await frame.locator('[data-fk="share-close"]').click(); await frame.locator('.mod.sh').waitFor({ state: 'detached' }); };
async function addPerson(frame, who) {
  const before = await frame.locator('.mod.sh .rr[data-share]').count();
  await frame.locator('[data-fk="share-add"]').click();
  await frame.locator('[data-fk="share-add"]').fill(who);
  await frame.locator(`[data-fk="share-pick-${who}"]`).click();
  await frame.locator('[data-fk="share-confirm"]').click();
  await frame.waitForFunction(count => document.querySelectorAll('.mod.sh .rr[data-share]').length > count, before, { timeout: 15000 });
}
async function waitReload(page, old) {
  for (let i = 0; i < 240 && !old.isDetached(); i++) await page.waitForTimeout(250);
  return gfsFrame(page, { keep: true });
}
const reopen = async page => { await page.reload(); const frame = await gfsFrame(page); await frame.locator('.ls-row').first().waitFor(); return frame; };

async function playOwner(run) {
  const { page } = run;
  let { frame } = run;
  say('--- 0. la table des scripts du 23/12 : trois scripts, aucune colonne d\'auteur ---');
  const old = SCRIPT_COLUMNS.filter(column => column.id !== 'GFS_Author').map(({ id, type }) => ({ id, type }));
  const answer = await write(run, [['AddTable', SCRIPTS, old], ['BulkAddRecord', SCRIPTS, [null, null, null], { Name: [OLD, WRITABLE, OTHER],
    Code: ['print("ancien")', 'print("écriture")', 'print("autre")'], Date: [1766500000, 1766500001, 1766500002] }]]);
  check('la table d\'avant et ses trois scripts sont posés', status(answer) === 200, answer);
  frame = await reopen(page);
  const listed = await names(frame);
  check('l\'explorateur liste les scripts', [OLD, WRITABLE, OTHER].every(name => listed.includes(name)), listed);

  say('--- 1. « Partager… » sur un script, partage pas activé ---');
  await openShareFor(frame, OLD);
  let text = await panel(frame);
  check('la fenêtre propose d\'activer (un script se partage comme un PDF)', (await frame.locator('[data-fk="share-activate"]').count()) === 1 && text.includes(t('share.inactive.owner')), text);
  await frame.locator('[data-fk="share-activate"]').click();
  await frame.locator('.mod.ask').waitFor();
  const asked = (await frame.locator('.mod.ask').textContent()).replace(/\s+/g, ' '); // « Détails » est replié : textContent le lit aussi
  check('la question (dans ses détails) cite la table des scripts et ses colonnes « GFS_ »', asked.includes(t('rights.ask.sharing.apps')) && new RegExp(`${SCRIPTS}[: ]`).test(asked), asked);
  await shot(frame, '1-question');
  await Promise.all([waitReload(page, frame).then(next => { frame = next; }), frame.locator('[data-fk="ask-yes"]').click()]);
  await frame.locator('.mod.sh .rt-content').waitFor({ timeout: 40000 });
  check('GFS a rouvert la fenêtre du même script', (await frame.locator('#share-title').innerText()).includes(OLD));
  check('la fenêtre tient dans la page et reste lisible', await fits(frame, '.mod.sh'), [await contrastProblems(frame, '.mod.sh')]);
  await shot(frame, '2-actif');
  await closeShare(frame);

  say('--- 2. ce que GFS a posé ---');
  const columns = await page.evaluate(async id => (await (await fetch(`/api/docs/${id}/tables/GFS_Scripts/columns`)).json()).columns.map(column => column.id), run.docId);
  check('la table porte GFS_Author et les colonnes d\'aide', ['GFS_Author', 'GFS_Readers', 'GFS_Writers', 'GFS_Admins', 'GFS_Cats', 'GFS_CatsWrite'].every(id => columns.includes(id)), columns);
  const shares = (await records(page, run.docId, 'GFS_Shares')).map(row => row.fields);
  check('les scripts d\'avant restent lisibles de tous : un partage « tous » par script', shares.filter(row => row.Person === '@tous' && /^gfs-scripts:/.test(row.Target)).length === 3, shares.length);
  let attributed = [];
  for (let i = 0; i < 40 && attributed.length < 3; i++) {
    await page.waitForTimeout(500);
    attributed = (await list(run)).filter(row => row.GFS_Author === OWNER);
  }
  check('la remise en ordre de l\'ouverture attribue les scripts d\'avant au propriétaire (sans question ni phrase)', attributed.length === 3, (await list(run)).map(row => row.GFS_Author));

  say('--- 3. un script créé après l\'activation ---');
  const created = await write(run, [['AddRecord', SCRIPTS, null, { Name: PRIVATE, Code: 'print("privé")', Date: Math.floor(Date.now() / 1000) }]]);
  check('le propriétaire crée un script', status(created) === 200, created);
  const mine = (await list(run)).find(row => row.Name === PRIVATE);
  check('Grist écrit son adresse dans GFS_Author', mine && mine.GFS_Author === OWNER, mine && mine.GFS_Author);
  check('un script neuf n\'est lu que de son auteur : GFS_Readers = lui seul', mine && JSON.stringify(mine.GFS_Readers).includes(OWNER) && !JSON.stringify(mine.GFS_Readers).includes('example.com","'), mine && mine.GFS_Readers);

  say('--- 4. partager par la fenêtre : « Écriture » à l\'éditeur ---');
  frame = await reopen(page);
  await openShareFor(frame, WRITABLE);
  check('script d\'avant : la ligne « tout le document » est là, le champ d\'ajout aussi', (await frame.locator('[data-fk="share-add"]').count()) === 1 && (await frame.locator('.mod.sh .rr[data-share]').count()) >= 1, await panel(frame));
  await addPerson(frame, EDITOR);
  await frame.locator('.mod.sh .rr[data-share]').filter({ hasText: EDITOR }).locator('button.lvl').click();
  await frame.getByRole('menuitemradio', { name: new RegExp(t('share.right.ecriture')) }).first().click();
  await page.waitForTimeout(1500);
  const writableId = (await list(run)).find(row => row.Name === WRITABLE).id;
  const given = (await records(page, run.docId, 'GFS_Shares')).map(row => row.fields).find(row => row.Target === `gfs-scripts:${writableId}` && row.Person === EDITOR);
  check('l\'éditeur a l\'écriture sur ce script dans la table des partages', given && given.Right === 'ecriture' && given.Valid === true, given);
  await shot(frame, '3-partage');
  await closeShare(frame);
  check('aucune erreur de GFS dans la console', unexpected(run).length === 0, unexpected(run));
  writeFileSync(STATE, JSON.stringify({ path: run.path, docId: run.docId }));
}

async function playEditor(run) {
  const { page } = run;
  say('--- éditeur : l\'API ---');
  const seen = await namesOf(run);
  check('il lit les scripts d\'avant, pas le privé du propriétaire', [OLD, WRITABLE, OTHER].every(name => seen.includes(name)) && !seen.includes(PRIVATE), seen);
  const rows = await list(run);
  const editable = rows.find(row => row.Name === WRITABLE);
  const readOnly = rows.find(row => row.Name === OLD);
  let answer = await write(run, [['UpdateRecord', SCRIPTS, editable.id, { Code: 'print("écrit par l\'éditeur")' }]]);
  check('il écrit le script qu\'on lui a ouvert en écriture', status(answer) === 200, answer);
  answer = await write(run, [['UpdateRecord', SCRIPTS, readOnly.id, { Code: 'print("triche")' }]]);
  check('il n\'écrit pas un script qu\'il ne fait que lire', status(answer) !== 200, answer);
  const refusal = await page.evaluate(async ([id, row]) => {
    const response = await fetch(`/api/docs/${id}/apply`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify([['UpdateRecord', 'GFS_Scripts', row, { Code: 'x' }]]) });
    return (await response.text()).slice(0, 300);
  }, [run.docId, readOnly.id]);
  say('   ce que Grist répond :', refusal);
  answer = await write(run, [['AddRecord', SCRIPTS, null, { Name: 'Au nom du propriétaire', Code: 'x', GFS_Author: OWNER }]]);
  check('il ne crée pas un script au nom d\'un autre', status(answer) !== 200, answer);
  answer = await write(run, [['UpdateRecord', SCRIPTS, editable.id, { GFS_Author: EDITOR }]]);
  check('il ne change pas l\'auteur d\'un script', status(answer) !== 200, answer);

  say('--- éditeur : un script en lecture seule, dans la console ---');
  let frame = await reopen(page);
  await rowOf(frame, OLD).dblclick();
  await frame.locator('.cs-py-editor').waitFor({ state: 'visible' });
  await frame.locator('.cs-py-name', { hasText: OLD }).waitFor();
  const editor = frame.locator('.cs-py-editor');
  check('le script s\'ouvre dans l\'éditeur, avec son texte', (await editor.inputValue()) === 'print("ancien")', await editor.inputValue());
  await editor.click();
  await page.keyboard.press('End');
  await page.keyboard.type('\nprint("à moi")');
  await frame.locator('[data-pyact=save]').click();
  await frame.locator('#ask-title').waitFor();
  check('Grist refuse l\'écriture : la question dit « lecture seule » et propose une copie', (await frame.locator('#ask-title').innerText()) === t('cs.script.readonly.title')
    && (await frame.locator('[data-fk=ask-yes]').innerText()).includes(t('cs.script.readonly.copy')), await frame.locator('.mod.ask').innerText());
  await shot(frame, '4-lecture-seule');
  check('le script reçu n\'a pas changé', (await list(run)).find(row => row.Name === OLD).Code === 'print("ancien")');
  await frame.locator('[data-fk=ask-yes]').click();
  await frame.locator('[data-fk=name-input]').waitFor({ state: 'visible' });
  check('le nom libre suivant est proposé', (await frame.locator('[data-fk=name-input]').inputValue()) === COPY, await frame.locator('[data-fk=name-input]').inputValue());
  await frame.locator('[data-fk=name-ok]').click();
  await frame.locator('.cs-py-name', { hasText: COPY }).waitFor();
  const copy = (await list(run)).find(row => row.Name === COPY);
  check('la copie garde le texte tapé, à son nom : Grist écrit son adresse', copy && copy.Code === 'print("ancien")\nprint("à moi")' && copy.GFS_Author === EDITOR, copy);
  check('le texte est toujours dans l\'éditeur', (await editor.inputValue()) === 'print("ancien")\nprint("à moi")');
  check('la copie est à lui seul : lui seul l\'écrit et l\'administre (la liste des lecteurs ne se lit pas côté éditeur)', copy && JSON.stringify(copy.GFS_Writers) === `["L","${EDITOR}"]`
    && JSON.stringify(copy.GFS_Admins) === `["L","${EDITOR}"]`, copy && [copy.GFS_Writers, copy.GFS_Admins]);
  await page.keyboard.press('Escape');
  await frame.locator('.mod.cs').waitFor({ state: 'detached' });

  say('--- éditeur : la fenêtre ---');
  await openShareFor(frame, OLD);
  check('sur un script qu\'il ne fait que lire : rien à ajouter, la fenêtre le dit', (await frame.locator('[data-fk="share-add"]').count()) === 0 && (await frame.locator('[data-fk="share-readonly"]').count()) === 1, await panel(frame));
  await closeShare(frame);
  await openShareFor(frame, COPY);
  check('auteur de sa copie : il peut ajouter quelqu\'un', (await frame.locator('[data-fk="share-add"]').count()) === 1 && (await frame.locator('[data-fixed="author"]').count()) === 1, await panel(frame));
  await addPerson(frame, VIEWER);
  const shared = (await records(page, run.docId, 'GFS_Shares')).map(row => row.fields).find(row => row.Person === VIEWER && row.Author === EDITOR);
  check('son partage est écrit sans propriétaire, valide', shared && shared.Valid === true, shared);
  await shot(frame, '5-editeur');
  await closeShare(frame);
  check('aucune erreur de GFS dans la console', unexpected(run).length === 0, unexpected(run));
}

async function playViewer(run) {
  say('--- lecteur ---');
  const seen = await namesOf(run);
  check('il lit les scripts d\'avant et la copie que l\'éditeur lui a partagée, pas le privé du propriétaire', [OLD, WRITABLE, OTHER, COPY].every(name => seen.includes(name)) && !seen.includes(PRIVATE), seen);
  const first = (await list(run)).find(row => row.Name === OLD);
  const answer = await write(run, [['UpdateRecord', SCRIPTS, first.id, { Code: 'print("lecteur")' }]]);
  check('lecteur du document : il n\'écrit rien', status(answer) !== 200, answer);
  const frame = await reopen(run.page);
  const listed = await names(frame);
  check('à la racine : les scripts ouverts à tous, pas ceux qu\'on lui a donnés ni le privé', [OLD, WRITABLE, OTHER].every(name => listed.includes(name)) && ![COPY, PRIVATE].some(name => listed.includes(name)), listed);
  await goTo(frame, new RegExp(t('rx.view')));
  const gifts = await waitForNames(frame, [COPY]);
  check('« Partagés avec moi » montre la copie que l\'éditeur lui a donnée', JSON.stringify(gifts) === JSON.stringify([COPY]), gifts);
  await openShareFor(frame, COPY);
  check('il lit la fenêtre de ce script sans rien pouvoir changer', (await frame.locator('[data-fk="share-add"]').count()) === 0 && (await frame.locator('[data-fk="share-readonly"]').count()) === 1, await panel(frame));
  await shot(frame, '6-lecteur');
  await closeShare(frame);
  check('aucune erreur de GFS dans la console', unexpected(run).length === 0, unexpected(run));
}

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy || '';
const u = proxy ? new URL(proxy) : null;
const browser = await chromium.launch({ args: ['--no-sandbox'], ...(u ? { proxy: { server: `${u.protocol}//${u.host}`, username: decodeURIComponent(u.username),
  password: decodeURIComponent(u.password), bypass: '127.0.0.1,localhost' } } : {}) });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  if (phase === 'proprietaire') {
    const run = await openGfs(context, { lang, query: '&suite=127.0.0.1' });
    await shareWithEditorAndViewer(run.page, run.docId);
    await playOwner(run);
  } else {
    const { path } = JSON.parse(readFileSync(STATE, 'utf8'));
    const run = await openGfs(context, { lang, path });
    await (phase === 'editeur' ? playEditor : playViewer)(run);
  }
} finally {
  await browser.close();
  pages.close();
}
