// La console Python de GFS (lot 2, demande du porteur du 23/12 : « une console Python » ; contrats 6.4 point 52) dans un VRAI serveur Grist (`bash vrai-serveur.sh`) avec le VRAI Pyodide (lu sur jsDelivr par le
// proxy du cloud, dans le cadre isolé `python/index.html`), à 700 × 400, à la vraie souris et au vrai clavier. Ce qu'un faux moteur ne dirait pas : que Python démarre sous la politique du cadre, qu'un script
// qui LIT n'écrit rien et ne crée aucune table, qu'un script qui PROPOSE ne modifie rien avant « Appliquer », que l'écriture se fait en une fois et s'annule du journal (lignes ajoutées et supprimées comprises),
// que les types de Grist (booléen, liste, référence, date) passent, que ce que Grist refuse (colonne à formule, règle d'accès) se dit, qu'un script qui boucle s'arrête et que Python repart ensuite.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-console-python.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark ; HTTPS_PROXY pour joindre jsDelivr)
import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs, contrastProblems } from './lab-pdf.mjs';
import { apply, gfsFrame } from './lab-droits.mjs';
import { createI18n } from '../js/i18n/i18n.js';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const run = `python-${lang}-${scheme}`;
const WORDS = lang === 'en' ? { will: 'will be touched', done: 'touched by the script', formula: 'is a formula', rejected: 'Grist refuses this change', undone: 'put back as before',
  nochange: 'proposed no change', failed: 'stopped on an error', stopped: 'Script stopped', ceiling: 'more than 5000', finished: 'Finished in' } : { will: 'seront touchées', done: 'touchées par le script',
  formula: 'est une formule', rejected: 'Grist refuse cette modification', undone: 'remises comme avant', nochange: 'rien proposé de modifier', failed: 's’est arrêté sur une erreur', stopped: 'Script arrêté',
  ceiling: 'plus de 5000', finished: 'Terminé en' };
const DEPARTMENTS = ['Accueil', 'Comptabilité', 'Direction', 'Informatique', 'Juridique'];
mkdirSync(SHOTS, { recursive: true });

async function seed(page, docId) {
  const people = Array.from({ length: 25 }, (_, at) => ({ Nom: `Personne ${String(at + 1).padStart(2, '0')}`, Service: DEPARTMENTS[at % 5], Age: 22 + at }));
  const status = await apply(page, docId, [['AddTable', 'Personnes', [{ id: 'Nom', type: 'Text' }, { id: 'Service', type: 'Text' }, { id: 'Age', type: 'Numeric' }]],
    ['BulkAddRecord', 'Personnes', people.map(() => null), { Nom: people.map(p => p.Nom), Service: people.map(p => p.Service), Age: people.map(p => p.Age) }],
    ['AddTable', 'Taches', [{ id: 'Titre', type: 'Text' }, { id: 'Fait', type: 'Bool' }, { id: 'Tags', type: 'ChoiceList' }, { id: 'Qui', type: 'Ref:Personnes' },
      { id: 'Echeance', type: 'Date' }, { id: 'Double', type: 'Any', isFormula: true, formula: '$Fait' }]],
    ['AddTable', 'Verrouillee', [{ id: 'Note', type: 'Text' }]], ['AddRecord', 'Verrouillee', null, { Note: 'intacte' }]]);
  check('le document d’essai est posé (25 personnes, une table des tâches typée, une table qui sera verrouillée)', status === 200, status);
}

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${run}-${name}.png`) });
const tablesOf = (page, docId) => page.evaluate(async id => (await (await fetch(`/api/docs/${id}/tables`)).json()).tables.map(table => table.id).sort(), docId);
const recordsOf = (page, docId, table) => page.evaluate(async ([id, name]) => (await (await fetch(`/api/docs/${id}/tables/${name}/records`)).json()).records.map(record => ({ id: record.id, ...record.fields })), [docId, table]);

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
  let frame = lab.frame;
  await seed(page, docId);
  await page.reload();
  frame = await gfsFrame(page);
  const before = await tablesOf(page, docId);

  // ---------- helpers de la console ----------
  const editor = () => frame.locator('.cs-py-editor');
  const status = () => frame.locator('.cs-py-status').innerText();
  const finishedRe = new RegExp(`${WORDS.finished}|${WORDS.failed}|${WORDS.stopped}`);
  const waitDone = async () => { await frame.waitForFunction(source => new RegExp(source).test(document.querySelector('.cs-py-status')?.textContent || ''), finishedRe.source, { timeout: 90000 }); await page.waitForTimeout(250); };
  const waitReady = async () => frame.waitForFunction(text => (document.querySelector('.cs-py-status')?.textContent || '').includes(text) || document.querySelector('[data-pyact=run]')?.getAttribute('aria-disabled') !== 'true',
    t('cs.py.phase.ready'), { timeout: 120000 });
  const launch = async (code, { mouse = true } = {}) => {
    await editor().fill(code);
    if (mouse) await frame.locator('[data-pyact=run]').click(); else await page.keyboard.press('Control+Enter');
    await waitDone();
  };
  const preview = async code => { await launch(code); await frame.locator('.cs-py-result .cs-banner, .cs-py-result .cs-problem').first().waitFor({ timeout: 20000 }); return frame.locator('.cs-py-result .cs-banner p, .cs-py-result .cs-problem p').first().innerText(); };
  const applied = async () => { await frame.locator('[data-act=apply]').click(); await frame.locator('.cs-py-result .cs-done, .cs-py-result .cs-problem').first().waitFor({ timeout: 20000 }); await page.waitForTimeout(200); };
  const undoLast = async () => { await frame.locator('[data-act=journal]:visible').first().click(); await frame.locator('.cs-j-row').first().waitFor(); await frame.locator('.cs-j-row [data-act=undo]').first().click(); await page.waitForTimeout(1500); };
  const ageOf = async nom => (await recordsOf(page, docId, 'Personnes')).find(record => record.Nom === nom).Age;
  const logText = () => frame.locator('.cs-py-log').innerText().catch(() => '');

  // 1. La fenêtre, l'onglet Python, et Python qui démarre.
  await frame.locator('.ex-rail [data-fk=console]').click();
  await frame.locator('.mod.cs').waitFor({ state: 'visible' });
  await frame.locator('[data-fk=tab-python]').click();
  const started = Date.now();
  await editor().waitFor({ state: 'visible' });
  check('l’onglet Python s’ouvre, son éditeur est là', (await frame.locator('[data-fk=tab-python]').getAttribute('aria-pressed')) === 'true' && (await editor().count()) === 1);
  check('« Arrêter » est actif pendant que Python charge (il l’interrompt)', (await frame.locator('[data-pyact=stop]').getAttribute('aria-disabled')) !== 'true');
  await waitReady();
  say(`  Python prêt en ${((Date.now() - started) / 1000).toFixed(1)} s (cadre isolé, Pyodide sur jsDelivr)`);
  check('Python est prêt : « Lancer » est actif', (await frame.locator('[data-pyact=run]').getAttribute('aria-disabled')) !== 'true', await status());
  check('ouvrir l’onglet Python ne crée aucune table', JSON.stringify(await tablesOf(page, docId)) === JSON.stringify(before));
  await shot(frame, '1-prete');

  // 2. Un script qui LIT : il écrit sa sortie et ne propose rien.
  await launch('import gfs\ndf = await gfs.read(\'Personnes\')\nprint(len(df), round(df[\'Age\'].mean(), 1))\nprint(gfs.tables())');
  check('le script lit les 25 personnes (moyenne 34) et dit les tables du document', /25 34\.0/.test(await logText()) && (await logText()).includes('Personnes'), await logText());
  check('le pied dit « terminé » et « rien proposé de modifier »', (await status()).includes(WORDS.finished) && (await status()).includes(WORDS.nochange), await status());
  check('un script qui lit n’affiche aucun aperçu', (await frame.locator('.cs-py-result .cs-banner').count()) === 0);
  check('« Appliquer » n’existe pas sans aperçu', (await frame.locator('[data-act=apply]').count()) === 0 || (await frame.locator('[data-act=apply]').isHidden()));
  await shot(frame, '2-lecture');

  // 3. Un script qui PROPOSE (update) : l'aperçu n'écrit rien, « Appliquer » écrit en une fois, le journal annule.
  let said = await preview('import gfs\ndf = await gfs.read(\'Personnes\')\ndf.loc[df[\'Service\'] == \'Accueil\', \'Age\'] += 1\ngfs.update(\'Personnes\', df)');
  check('l’aperçu dit « 5 lignes » (celles du service Accueil)', /\b5\b/.test(said) && said.includes(WORDS.will), said);
  check('l’aperçu montre l’avant et l’après de la colonne modifiée', (await frame.locator('.cs-grid thead th').allInnerTexts()).some(name => /Age/.test(name)) && (await frame.locator('.cs-grid tbody tr').count()) === 5);
  check('rien n’est écrit avant « Appliquer » (Personne 01 : 22 ans)', (await ageOf('Personne 01')) === 22);
  check('« Appliquer » est le seul bouton plein de l’écran (« Lancer » ne l’est plus pendant l’aperçu)', await frame.locator('.mod.cs .btn.primary:visible').count() === 1, await frame.locator('.mod.cs .btn.primary:visible').allInnerTexts());
  await shot(frame, '3-apercu');
  await applied();
  check('Appliquer écrit les 5 lignes (Personne 01 : 23 ans, Personne 02 : toujours 23)', (await ageOf('Personne 01')) === 23 && (await ageOf('Personne 02')) === 23);
  check('le bandeau dit ce qui a été écrit', (await frame.locator('.cs-done').innerText()).includes(WORDS.done), await frame.locator('.cs-done').innerText());
  await undoLast();
  check('Annuler (journal) remet les âges d’avant (Personne 01 : 22)', (await ageOf('Personne 01')) === 22 && (await ageOf('Personne 06')) === 27, await ageOf('Personne 01'));
  check('le journal dit « remises comme avant »', (await frame.locator('.cs-note').innerText()).includes(WORDS.undone), await frame.locator('.cs-note').innerText());
  await shot(frame, '4-journal');

  // 4. insert et delete dans un même script : une seule écriture, une seule annulation.
  const keep = await recordsOf(page, docId, 'Personnes');
  await frame.locator('[data-fk=tab-python]').click();
  said = await preview('import gfs\ngfs.insert(\'Personnes\', [{\'Nom\': \'Py A\', \'Service\': \'Accueil\', \'Age\': 30}, {\'Nom\': \'Py B\', \'Service\': \'Juridique\', \'Age\': 31}])\ngfs.delete(\'Personnes\', [24, 25])');
  check('l’aperçu dit 4 lignes (2 ajoutées, 2 supprimées)', /\b4\b/.test(said), said);
  check('rien n’est encore touché (25 personnes)', (await recordsOf(page, docId, 'Personnes')).length === 25);
  await applied();
  let people = await recordsOf(page, docId, 'Personnes');
  check('Appliquer ajoute 2 personnes et en supprime 2 (25 personnes, Py A et Py B là, Personne 24 et 25 parties : leurs numéros sont repris)', people.length === 25 && people.some(row => row.Nom === 'Py A') && people.some(row => row.Nom === 'Py B') && !people.some(row => row.Nom === 'Personne 24' || row.Nom === 'Personne 25'));
  await undoLast();
  people = await recordsOf(page, docId, 'Personnes');
  check('Annuler remet les deux lignes sous leur numéro et retire les deux ajoutées (mêmes id, mêmes noms, mêmes âges)',
    JSON.stringify(people.map(r => [r.id, r.Nom, r.Age])) === JSON.stringify(keep.map(r => [r.id, r.Nom, r.Age])), people.length);

  // 5. Les types de Grist : booléen, liste, référence, date.
  await frame.locator('[data-fk=tab-python]').click();
  await preview('import gfs, pandas as pd\ngfs.insert(\'Taches\', [{\'Titre\': \'Py\', \'Fait\': True, \'Tags\': [\'a\', \'b\'], \'Qui\': 3, \'Echeance\': pd.Timestamp(\'2024-01-02\')}])');
  await applied();
  const taches = await recordsOf(page, docId, 'Taches');
  const one = taches.find(row => row.Titre === 'Py');
  check('un booléen est un booléen, une liste une liste, une référence un numéro, une date des secondes, la formule se calcule',
    one && one.Fait === true && JSON.stringify(one.Tags) === JSON.stringify(['L', 'a', 'b']) && one.Qui === 3 && one.Echeance === 1704153600 && one.Double === true, JSON.stringify(one));

  // 6. Ce que le script ne peut pas faire, et ce que la console refuse : le document ne bouge pas.
  await frame.locator('[data-fk=tab-python]').click();
  said = await preview('import gfs\ndf = await gfs.read(\'Taches\')\ndf[\'Double\'] = False\ngfs.update(\'Taches\', df)');
  check('une colonne à formule : refusée, avec le mot « formule »', said.includes(WORDS.formula), said);
  said = await preview('import gfs\ngfs.insert(\'Personnes\', [{\'Nom\': \'x\'}] * 5001)');
  check('plus de 5 000 lignes d’un coup : refusé avec le plafond', said.replace(/\s/g, '').includes('5000'), said);
  await launch('import gfs\ngfs.insert(\'Personnes\', [{\'Nom\': \'x\', \'Zut\': 1}])');
  check('une colonne qui n’existe pas : le script s’arrête et nomme la colonne', (await logText()).includes('Zut') && (await frame.locator('.cs-py-result .cs-banner').count()) === 0, await logText());
  await launch('import gfs\nawait gfs.read(\'_grist_Tables\')');
  check('lire une table que Grist garde pour lui : refusé, dans la sortie du script', (await frame.locator('.cs-py-err').count()) > 0 && (await status()).includes(WORDS.failed), await logText());
  await launch('raise ValueError(\'oups\')');
  check('une erreur de Python : sa trace en rouge, sans les entrailles de Pyodide', /ValueError: oups/.test(await logText()) && !/_pyodide/.test(await logText()) && (await frame.locator('.cs-py-err').count()) > 0);
  check('et aucun aperçu, aucune écriture', (await frame.locator('.cs-py-result .cs-banner').count()) === 0);
  await launch('from pyodide.http import pyfetch\nr = await pyfetch(\'https://example.org/\')\nprint(r.status)');
  check('le réseau est fermé au script (aucune réponse d’un autre site)', !/^200$/m.test(await logText()) && (await status()).includes(WORDS.failed), await logText());
  check('rien de tout cela n’a touché au document (25 personnes, 1 tâche, mêmes tables)', (await recordsOf(page, docId, 'Personnes')).length === 25 && (await recordsOf(page, docId, 'Taches')).length === 1
    && JSON.stringify(await tablesOf(page, docId)) === JSON.stringify(before));
  await shot(frame, '5-refus');
  check('contraste de la fenêtre Python (4,5:1)', (await contrastProblems(frame, '.mod.cs')).length === 0, await contrastProblems(frame, '.mod.cs'));

  // 7. Au clavier : taper un script (Entrée garde le retrait, Tab le décale), Ctrl+Entrée le lance.
  await editor().click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Delete');
  await page.keyboard.type('for i in range(3):', { delay: 4 });
  await page.keyboard.press('Enter');
  await page.keyboard.type('print(i * 7)', { delay: 4 });
  check('Entrée après « : » décale le texte de 4 espaces', (await editor().inputValue()) === 'for i in range(3):\n    print(i * 7)', JSON.stringify(await editor().inputValue()));
  await page.keyboard.press('Control+Enter');
  await waitDone();
  check('Ctrl+Entrée lance le script (0, 7, 14)', (await logText()).replace(/\s+/g, ' ').trim() === '0 7 14', await logText());

  // 8. Une boucle sans fin : « Arrêter » la coupe, la page ne gèle pas, Python repart au lancement suivant.
  await editor().fill('while True:\n    pass');
  await frame.locator('[data-pyact=run]').click();
  await page.waitForTimeout(2000);
  const beat = await Promise.race([frame.evaluate(() => 1), new Promise(resolve => setTimeout(() => resolve('gelée'), 4000))]);
  check('pendant la boucle, la page de GFS répond (le script tourne dans un travailleur)', beat === 1, beat);
  check('« Arrêter » est actif pendant que le script tourne', (await frame.locator('[data-pyact=stop]').getAttribute('aria-disabled')) !== 'true');
  await frame.locator('[data-pyact=stop]').click();
  await frame.waitForFunction(text => (document.querySelector('.cs-py-status')?.textContent || '').includes(text), WORDS.stopped, { timeout: 15000 });
  check('« Arrêter » dit « Script arrêté »', (await status()).includes(WORDS.stopped), await status());
  await launch('print("reparti")');
  check('Python repart de zéro au lancement suivant', (await logText()).includes('reparti'), await logText());

  // 9. Le texte tapé n'est jamais perdu : fermé puis rouvert, la page rechargée.
  await editor().fill('# mon script\nprint("gardé")');
  await page.keyboard.press('Escape');
  await frame.locator('.mod.cs').waitFor({ state: 'hidden' }).catch(() => {});
  await frame.locator('.ex-rail [data-fk=console]').click();
  await frame.locator('.mod.cs').waitFor({ state: 'visible' });
  if ((await frame.locator('[data-fk=tab-python]').getAttribute('aria-pressed')) !== 'true') await frame.locator('[data-fk=tab-python]').click();
  check('fermée puis rouverte (Échap), la fenêtre garde le script', (await editor().inputValue()) === '# mon script\nprint("gardé")', await editor().inputValue());
  await page.reload();
  frame = await gfsFrame(page);
  await frame.locator('.ex-rail [data-fk=console]').click();
  await frame.locator('.mod.cs').waitFor({ state: 'visible' });
  if ((await frame.locator('[data-fk=tab-python]').getAttribute('aria-pressed')) !== 'true') await frame.locator('[data-fk=tab-python]').click();
  check('la page rechargée, le script est toujours là', (await frame.locator('.cs-py-editor').inputValue()) === '# mon script\nprint("gardé")', await frame.locator('.cs-py-editor').inputValue());

  // 10. Une règle d'accès : Grist refuse l'écriture, sa phrase est dite et rien n'est écrit.
  check('la règle « personne ne modifie Verrouillee » est posée', await apply(page, docId, [['AddRecord', '_grist_ACLResources', -2, { tableId: 'Verrouillee', colIds: '*' }],
    ['AddRecord', '_grist_ACLRules', null, { resource: -2, aclFormula: 'True', permissionsText: '-U' }]]) === 200);
  await page.reload();
  frame = await gfsFrame(page);
  await frame.locator('.ex-rail [data-fk=console]').click();
  await frame.locator('.mod.cs').waitFor({ state: 'visible' });
  if ((await frame.locator('[data-fk=tab-python]').getAttribute('aria-pressed')) !== 'true') await frame.locator('[data-fk=tab-python]').click();
  await waitReady();
  said = await preview('import gfs\ndf = await gfs.read(\'Verrouillee\')\ndf[\'Note\'] = \'modifiée\'\ngfs.update(\'Verrouillee\', df)');
  await applied();
  said = await frame.locator('.cs-problem').innerText().catch(() => '');
  check('Grist qui refuse l’écriture (règle d’accès) : sa phrase est dite et rien n’est écrit', said.includes(WORDS.rejected) && (await recordsOf(page, docId, 'Verrouillee'))[0].Note === 'intacte', said);

  // 11. Au bout du compte : aucune table créée, rien d'anormal dans la console du navigateur.
  check('au bout du compte, aucune table de plus', JSON.stringify(await tablesOf(page, docId)) === JSON.stringify(before));
  const unexpected = problems.filter(message => !lab.allow.some(known => known.test(message)));
  check('aucun avertissement ni erreur de GFS dans la console du navigateur', unexpected.length === 0, unexpected);
} finally {
  await browser.close();
  pages.close();
}
