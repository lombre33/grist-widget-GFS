// Les scripts Python enregistrés comme fichiers de l'explorateur (lot 3 de la console, demande du porteur du 23/12 : « que les gens puissent aussi créer un script » ; contrats
// 6.4 point 55) dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier. Ce qu'un faux Grist ne dirait pas : la table `GFS_Scripts`
// naît avec l'accord de la personne (un refus ne perd pas son texte), le script est un fichier que l'explorateur liste, renomme, copie, télécharge en `.py` et met à la
// corbeille comme tout fichier, le double-clic le rend à la console, Ctrl+S l'enregistre, et AUCUN texte tapé ne se perd (ouvrir un autre script demande d'abord de garder celui-ci).
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-console-scripts.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs, rowOf, goTo, openRowMenu, waitForToast, contrastProblems, windowFits } from './lab-pdf.mjs';
import { gfsFrame } from './lab-droits.mjs';
import { exact, said } from './lab-zip.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { openLine } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const run = `scripts-${lang}-${scheme}`;
const TYPE = lang === 'en' ? 'Python script' : 'Script Python';
mkdirSync(SHOTS, { recursive: true });

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${run}-${name}.png`) });
const tablesOf = (page, docId) => page.evaluate(async id => (await (await fetch(`/api/docs/${id}/tables`)).json()).tables.map(table => table.id).sort(), docId);
const recordsOf = (page, docId, table) => page.evaluate(async ([id, name]) => {
  const answer = await fetch(`/api/docs/${id}/tables/${name}/records`);
  return answer.ok ? (await answer.json()).records.map(record => ({ id: record.id, ...record.fields })) : null;
}, [docId, table]);
const columnsOf = (page, docId, table) => page.evaluate(async ([id, name]) => Object.fromEntries((await (await fetch(`/api/docs/${id}/tables/${name}/columns`)).json()).columns
  .map(column => [column.id, column.fields.type])), [docId, table]);

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy || '';
const u = proxy ? new URL(proxy) : null;
const browser = await chromium.launch({ args: ['--no-sandbox'], ...(u ? { proxy: { server: `${u.protocol}//${u.host}`, username: decodeURIComponent(u.username),
  password: decodeURIComponent(u.password), bypass: '127.0.0.1,localhost' } } : {}) });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  const lab = await openGfs(context, { lang, query: '&suite=127.0.0.1' });
  const { page, docId, problems } = lab;
  let { frame } = lab;
  const before = await tablesOf(page, docId);

  const editor = () => frame.locator('.cs-py-editor');
  const fileName = () => frame.locator('.cs-py-name').innerText();
  const mark = () => frame.locator('.cs-py-mark').innerText();
  const saveButton = () => frame.locator('[data-pyact=save]');
  const toastNow = () => frame.locator('#toast').innerText();
  const openConsole = async () => {
    await frame.locator('.ex-rail [data-fk=console]').click();
    await frame.locator('.mod.cs').waitFor({ state: 'visible' });
    if ((await frame.locator('[data-fk=tab-python]').getAttribute('aria-pressed')) !== 'true') await frame.locator('[data-fk=tab-python]').click();
    await editor().waitFor({ state: 'visible' });
  };
  const closeConsole = async () => { await page.keyboard.press('Escape'); await frame.locator('.mod.cs').waitFor({ state: 'detached' }); };
  const nameWindow = async name => {
    await frame.locator('[data-fk=name-input]').waitFor({ state: 'visible' });
    if (name !== undefined) await frame.locator('[data-fk=name-input]').fill(name);
    await frame.locator('[data-fk=name-ok]').click();
  };
  const answerAsk = async yes => { await frame.locator(`[data-fk=ask-${yes ? 'yes' : 'no'}]`).click(); };
  const askTitle = () => frame.locator('#ask-title').innerText();
  const scripts = () => recordsOf(page, docId, 'GFS_Scripts');
  const newButton = () => frame.locator('.ex-head .btn.primary'); // le bouton de l'en-tête : un document vide en montre un second
  const newScriptItem = () => frame.getByRole('menuitem', { name: new RegExp(`^${TYPE}`) });

  // 1. Le menu « Nouveau » propose le script ; rien n'est créé tant qu'on n'a rien enregistré.
  say('--- 1. « Nouveau » propose « Script Python » ; rien n’existe avant le premier enregistrement ---');
  await newButton().click();
  check('« Nouveau » liste « Script Python », son rappel dans l\'infobulle, dégrisé', (await newScriptItem().count()) === 1 && (await newScriptItem().getAttribute('aria-disabled')) !== 'true'
    && (await newScriptItem().getAttribute('title')) === t('cs.script.newMenuHint'), await newScriptItem().allInnerTexts());
  await page.keyboard.press('Escape');
  check('aucune table de scripts avant le premier enregistrement', (await tablesOf(page, docId)).every(name => name !== 'GFS_Scripts'));

  // 2. Un brouillon sans nom : « Enregistrer » le nomme, la table naît avec l'accord, un refus ne perd rien.
  say('--- 2. Le premier enregistrement : le nom, puis l’accord pour la table (un refus ne perd rien) ---');
  await openConsole();
  check('sans fichier, la ligne dit « Script sans nom » et « Enregistrer » est grisé (rien d’écrit)', (await fileName()) === t('cs.script.untitled')
    && (await saveButton().getAttribute('aria-disabled')) === 'true', await fileName());
  await editor().fill('print("bonjour")');
  check('un texte tapé sans fichier dit « pas enregistré » et « Enregistrer » s’allume', (await mark()) === t('cs.script.notKept')
    && (await saveButton().getAttribute('aria-disabled')) === 'false', await mark());
  await shot(frame, '1-brouillon');
  await saveButton().click();
  await frame.locator('[data-fk=name-input]').waitFor({ state: 'visible' });
  check('la fenêtre du nom propose un nom libre (« Script »)', (await frame.locator('[data-fk=name-input]').inputValue()) === t('cs.script.base'));
  await nameWindow('Bonjour');
  await frame.locator('#ask-title').waitFor();
  check('la table n’existe pas : la question dit « Créer la table des scripts ? » avec GFS_Scripts et son rôle', (await askTitle()) === t('cs.script.table.title')
    && (await frame.locator('.ask-tables').innerText()).includes('GFS_Scripts') && (await frame.locator('.ask-tables').innerText()).includes(t('tbl.GFS_Scripts')),
  await frame.locator('.ask-tables').innerText().catch(() => ''));
  await shot(frame, '2-accord');
  await answerAsk(false);
  check('« Annuler » : la phrase dit que rien n’est enregistré, la table n’est pas créée, le texte reste', (await waitForToast(frame, exact(t('cs.script.declined')))) === t('cs.script.declined')
    && (await tablesOf(page, docId)).every(name => name !== 'GFS_Scripts') && (await editor().inputValue()) === 'print("bonjour")');
  await saveButton().click();
  await nameWindow('Bonjour');
  await frame.locator('#ask-title').waitFor();
  await answerAsk(true);
  await frame.locator('.cs-py-name', { hasText: 'Bonjour' }).waitFor();
  check('« Créer la table » : le script est un fichier (le nom et plus de mot « pas enregistré »)', (await fileName()) === 'Bonjour' && (await mark()) === '', await mark());
  check('« Enregistrer » est grisé : le fichier a le texte', (await saveButton().getAttribute('aria-disabled')) === 'true');
  let rows = await scripts();
  const types = await columnsOf(page, docId, 'GFS_Scripts');
  check('GFS_Scripts est née avec ses colonnes (dont l\'auteur que Grist écrit) et une ligne : le nom et le texte', rows && rows.length === 1 && rows[0].Name === 'Bonjour'
    && rows[0].Code === 'print("bonjour")' && JSON.stringify(types) === JSON.stringify({ Name: 'Text', Code: 'Text', Date: 'DateTime:UTC', GFS_Author: 'Text' }), JSON.stringify([rows, types]));
  check('l\'auteur du script est écrit par Grist à la création, dès le premier enregistrement (de quoi partager sans « fichier sans auteur »)',
    rows && typeof rows[0].GFS_Author === 'string' && /@/.test(rows[0].GFS_Author), rows && rows[0].GFS_Author);
  check('la date est celle d’aujourd’hui (en secondes)', rows && Math.abs(rows[0].Date - Date.now() / 1000) < 600, rows && rows[0].Date);
  check('la phrase dit que le script est créé', (await toastNow()) === t('cs.script.created', { name: 'Bonjour' }), await toastNow());
  await shot(frame, '3-enregistre');

  // 3. Ctrl+S.
  say('--- 3. Ctrl+S enregistre le texte changé ---');
  await editor().click();
  await page.keyboard.press('End');
  await page.keyboard.type('\nprint("deux")');
  check('un texte changé dit « modifié, pas enregistré »', (await mark()) === t('cs.script.changed'), await mark());
  check('rien n’est écrit tant qu’on n’enregistre pas', (await scripts())[0].Code === 'print("bonjour")');
  await page.keyboard.press('Control+s');
  await frame.locator('.cs-py-mark:empty').waitFor({ state: 'attached' });
  check('Ctrl+S garde le texte dans le fichier, le mot « modifié » s’en va', (await scripts())[0].Code === 'print("bonjour")\nprint("deux")' && (await mark()) === '', JSON.stringify(await scripts()));
  check('la phrase dit « enregistré »', (await toastNow()) === t('cs.script.saved', { name: 'Bonjour' }), await toastNow());

  // 4. L'explorateur le liste comme un fichier, le double-clic le rend à la console.
  say('--- 4. Le fichier dans l’explorateur : liste, double-clic, renommer ---');
  await closeConsole();
  await frame.locator('.ls-row:not(.folder)').first().waitFor();
  const row = rowOf(frame, 'Bonjour');
  check('l’explorateur liste « Bonjour » avec le mot « Script Python »', (await row.count()) === 1 && (await row.innerText()).includes(TYPE), await frame.locator('.ls-row').allInnerTexts());
  check('son icône est celle du terminal, sans couleur de famille', (await row.locator('svg').first().count()) === 1 && !(await row.getAttribute('data-fam')));
  await row.dblclick();
  await frame.locator('.mod.cs').waitFor({ state: 'visible' });
  await editor().waitFor({ state: 'visible' });
  check('le double-clic ouvre la console sur « Python » avec le texte du script', (await frame.locator('[data-fk=tab-python]').getAttribute('aria-pressed')) === 'true'
    && (await editor().inputValue()) === 'print("bonjour")\nprint("deux")' && (await fileName()) === 'Bonjour');
  await closeConsole();
  await row.click();
  await page.keyboard.press('F2');
  await nameWindow('Bonjour 2');
  await frame.locator('.ls-row .nm .t', { hasText: /^Bonjour 2$/ }).waitFor();
  check('Renommer (F2) change le nom du fichier dans la table', (await scripts())[0].Name === 'Bonjour 2', JSON.stringify(await scripts()));

  // 5. Rien de tapé ne se perd : ouvrir ou créer un autre script garde d'abord celui-ci.
  say('--- 5. Aucun texte tapé ne se perd : « Nouveau script » garde d’abord le texte de l’éditeur ---');
  await rowOf(frame, 'Bonjour 2').dblclick();
  await frame.locator('.cs-py-name', { hasText: /^Bonjour 2$/ }).waitFor();
  check('rouvert sous son nouveau nom, la ligne dit « Bonjour 2 »', (await fileName()) === 'Bonjour 2', await fileName());
  await editor().fill('print("pas gardé")');
  await closeConsole();
  await newButton().click();
  await newScriptItem().click();
  await frame.locator('#ask-title').waitFor();
  check('le texte n’est gardé nulle part : la question dit de l’enregistrer d’abord', (await askTitle()) === t('cs.script.guard.title')
    && (await frame.locator('.ask-body').innerText()).includes('Bonjour 2'), await frame.locator('.ask-body').innerText());
  await shot(frame, '4-garde');
  await answerAsk(false);
  await frame.locator('#ask-title').waitFor({ state: 'detached' });
  check('« Annuler » : rien ne change (le script, le texte tapé, le nombre de scripts)', (await scripts()).length === 1 && (await scripts())[0].Code === 'print("bonjour")\nprint("deux")'
    && (await frame.locator('.mod.cs').count()) === 1 && (await editor().inputValue()) === 'print("pas gardé")');
  await closeConsole();
  await newButton().click();
  await newScriptItem().click();
  await frame.locator('#ask-title').waitFor();
  await answerAsk(true);
  await nameWindow('Neuf');
  await frame.locator('.cs-py-name', { hasText: 'Neuf' }).waitFor();
  rows = await scripts();
  check('« Enregistrer » garde le texte dans Bonjour 2, puis le script neuf est vide et nommé', rows.length === 2 && rows[0].Code === 'print("pas gardé")' && rows[1].Name === 'Neuf' && rows[1].Code === ''
    && (await editor().inputValue()) === '', JSON.stringify(rows));
  await closeConsole();
  check('le script neuf est dans la liste de l’explorateur', (await rowOf(frame, 'Neuf').count()) === 1);

  // 6. Copier, télécharger, corbeille, restaurer : un fichier comme les autres.
  say('--- 6. Copier, télécharger en .py, corbeille et restauration ---');
  await openRowMenu(frame, 'Bonjour 2');
  await openLine(frame, 'more');
  await frame.getByRole('menuitem', { name: new RegExp(`^${t('ex.duplicate')}`) }).click();
  await frame.locator('.ls-row .nm .t', { hasText: /^Bonjour 2 \(1\)$/ }).waitFor();
  rows = await scripts();
  check('Dupliquer ajoute une ligne « Bonjour 2 (1) » avec le même texte', rows.length === 3 && rows.some(each => each.Name === 'Bonjour 2 (1)' && each.Code === 'print("pas gardé")'), JSON.stringify(rows));
  await openRowMenu(frame, 'Bonjour 2');
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), frame.getByRole('menuitem', { name: new RegExp(`^${t('files.download')}`) }).click()]);
  const text = readFileSync(await download.path(), 'utf8');
  check('« Télécharger » rend « Bonjour 2.py » avec le texte du script', download.suggestedFilename() === 'Bonjour 2.py' && text === 'print("pas gardé")', [download.suggestedFilename(), text]);
  await rowOf(frame, 'Bonjour 2 (1)').click();
  await page.keyboard.press('Delete');
  await frame.locator('#ask-title').waitFor();
  check('la corbeille n’existe pas : la question de GFS_Trash', (await askTitle()) === t('trash.table.title'), await askTitle());
  await answerAsk(true);
  await frame.locator('.ls-row .nm .t', { hasText: /^Bonjour 2 \(1\)$/ }).waitFor({ state: 'detached' });
  rows = await scripts();
  check('le script est à la corbeille : la ligne n’est plus dans GFS_Scripts, une copie est dans GFS_Trash', rows.length === 2 && !rows.some(each => each.Name === 'Bonjour 2 (1)')
    && (await recordsOf(page, docId, 'GFS_Trash')).some(entry => entry.Name === 'Bonjour 2 (1)'), JSON.stringify(rows));
  await goTo(frame, new RegExp(`^\\s*${t('trash.view')}`));
  await rowOf(frame, 'Bonjour 2 (1)').click();
  await page.keyboard.press('Enter');
  await said(frame, t('trash.restored', { name: 'Bonjour 2 (1)' }));
  rows = await scripts();
  check('Entrée restaure : la ligne revient avec son texte et son numéro', rows.length === 3 && rows.some(each => each.Name === 'Bonjour 2 (1)' && each.Code === 'print("pas gardé")' && each.id === 3), JSON.stringify(rows));
  await goTo(frame, new RegExp(`^\\s*${t('ex.me')}`));

  // 7. Le texte tapé survit à un rechargement, et le fichier se reconnaît.
  say('--- 7. Rechargement : le texte, le fichier et le mot « modifié » reviennent ---');
  await rowOf(frame, 'Bonjour 2').dblclick();
  await frame.locator('.cs-py-name', { hasText: /^Bonjour 2$/ }).waitFor();
  await frame.waitForFunction(() => document.querySelector('.cs-py-editor')?.value === 'print("pas gardé")'); // le script est arrivé dans l'éditeur : on ne tape qu'ensuite
  await editor().fill('print("tapé avant le rechargement")');
  await page.reload();
  frame = await gfsFrame(page);
  await openConsole();
  await frame.locator('.cs-py-mark:not(:empty)').waitFor();
  check('le texte tapé est là, le fichier est reconnu, le mot « modifié » revient', (await editor().inputValue()) === 'print("tapé avant le rechargement")' && (await fileName()) === 'Bonjour 2'
    && (await mark()) === t('cs.script.changed'), [await editor().inputValue(), await fileName(), await mark()]);
  check('rien n’a été enregistré tout seul', (await scripts()).find(each => each.Name === 'Bonjour 2').Code === 'print("pas gardé")');

  // 8. Le cadre : 700 × 400, contraste, rien qui déborde.
  say('--- 8. 700 × 400 : tout tient, les contrastes tiennent ---');
  const fits = await windowFits(frame);
  check('la fenêtre tient dans le panneau, sans rien qui déborde', fits.shown && fits.inPanel && fits.overflowing.length === 0, JSON.stringify(fits));
  const bar = await frame.locator('.cs-py .cs-bar').evaluate(node => {
    const centers = [...node.children].map(child => { const at = child.getBoundingClientRect(); return at.top + at.height / 2; });
    return { spread: Math.round(Math.max(...centers) - Math.min(...centers)), width: Math.round(node.getBoundingClientRect().width) };
  });
  check('la barre de « Lancer » reste sur une seule rangée (comme avant ce lot)', bar.spread < 8, JSON.stringify(bar));
  const head = await frame.locator('.cs-py-file').evaluate(node => { const at = node.getBoundingClientRect(); return { height: Math.round(at.height), right: node.lastElementChild.getBoundingClientRect().right <= at.right + 1 }; });
  check('la ligne du fichier tient sur une rangée, ses deux boutons dedans', head.height <= 32 && head.right, JSON.stringify(head));
  const contrast = await contrastProblems(frame, '.mod.cs');
  check(`contraste ≥ 4,5:1 (${scheme})`, contrast.length === 0, contrast);
  await shot(frame, '5-final');
  await closeConsole();

  // 9. Au bout du compte : seules les tables voulues sont nées, rien d'anormal dans la console du navigateur.
  const created = (await tablesOf(page, docId)).filter(name => !before.includes(name));
  check('au bout du compte, seules GFS_Scripts, GFS_Trash (et le rangement de GFS) sont nées', created.every(name => ['GFS_Scripts', 'GFS_Trash', 'GFS_Filing'].includes(name)) && created.includes('GFS_Scripts'), created);
  const unexpected = problems.filter(message => !lab.allow.some(known => known.test(message)));
  check('aucun avertissement ni erreur de GFS dans la console du navigateur', unexpected.length === 0, unexpected);
} finally {
  await browser.close();
  pages.close();
}
