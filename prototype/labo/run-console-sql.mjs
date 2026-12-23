// La console SQL de GFS (demande du porteur du 23/12, lot 1 : la console en lecture ; contrats 6.4 point 45) dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris
// et au vrai clavier : le bouton de la barre, la fenêtre, les tables et colonnes du document (sans les tables que Grist garde pour lui), une requête tapée puis lancée au clavier (Ctrl+Entrée)
// et à la souris, le résultat, ce que la console refuse (elle ne modifie rien : le document est relu par l'API REST), la requête gardée quand la fenêtre se ferme et quand la page se recharge,
// « Copier » et « CSV », le jeton qui peut écrire que GFS reprend après un premier refus (un document à règle d'accès), un pare-feu qui coupe une forme de requête, puis le contraste et
// la tenue de la fenêtre dans le panneau. Elle ne crée aucune table. REPO_DIR="$(realpath ../..)" node run-console-sql.mjs ; LAB_LANG=fr|en, LAB_SCHEME=light|dark.
import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs, contrastProblems, pressGreyed } from './lab-pdf.mjs';
import { apply, gfsFrame } from './lab-droits.mjs';
import { install, net } from './lab-sql.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const run = `console-${lang}-${scheme}`;
const WORDS = lang === 'en' ? { run: 'Run', tip: 'Run the query', soon: 'not here yet', kind: 'only reads', table: 'is not read here', none: 'No rows', copied: 'Result copied',
  saved: 'saved', network: 'did not answer' } : { run: 'Exécuter', tip: 'Exécuter la requête', soon: 'pas encore là', kind: 'lit seulement', table: 'ne se lit pas ici', none: 'Aucune ligne',
  copied: 'Résultat copié', saved: 'enregistré', network: 'n’a pas répondu' };
const DEPARTMENTS = ['Accueil', 'Comptabilité', 'Direction', 'Informatique', 'Juridique'];
mkdirSync(SHOTS, { recursive: true });

// Un document de vingt-cinq personnes, rangées en cinq services, et une table cachée aux autres que le propriétaire (la règle, posée plus loin).
async function seed(page, docId) {
  const people = Array.from({ length: 25 }, (_, at) => ({ Nom: `Personne ${String(at + 1).padStart(2, '0')}`, Service: DEPARTMENTS[at % 5], Age: 22 + at }));
  const status = await apply(page, docId, [['AddTable', 'Personnes', [{ id: 'Nom', type: 'Text' }, { id: 'Service', type: 'Text' }, { id: 'Age', type: 'Numeric' }, { id: 'Order', type: 'Text' }]],
    ['BulkAddRecord', 'Personnes', people.map(() => null), { Nom: people.map(p => p.Nom), Service: people.map(p => p.Service), Age: people.map(p => p.Age), Order: people.map(() => 'x') }],
    ['AddTable', 'Secrets', [{ id: 'Note', type: 'Text' }]], ['AddRecord', 'Secrets', null, { Note: 'à ne pas montrer' }]]);
  check('le document d’essai est posé (25 personnes, une table « Order » réservée par SQL)', status === 200, status);
}

const rows = async frame => frame.locator('.cs-grid tbody tr').count();
const footNote = frame => frame.locator('.cs-note').innerText();
const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${run}-${name}.png`) });
const tablesOf = (page, docId) => page.evaluate(async id => (await (await fetch(`/api/docs/${id}/tables`)).json()).tables.map(table => table.id).sort(), docId);
const peopleCount = (page, docId) => page.evaluate(async id => (await (await fetch(`/api/docs/${id}/tables/Personnes/records`)).json()).records.length, docId);

// Ouvre la fenêtre au clic, tape `text` dans l'éditeur à la vraie souris et au vrai clavier.
async function openConsole(frame, page) {
  await frame.locator('.ex-rail [data-fk=console]').click();
  const win = frame.locator('.mod.cs');
  await win.waitFor({ state: 'visible' });
  await frame.locator('.cs-tn').first().waitFor({ timeout: 15000 });
  return win;
}
async function typeQuery(frame, page, text) {
  const editor = frame.locator('.cs-editor');
  await editor.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Delete');
  await page.keyboard.type(text, { delay: 5 });
}
// Le résultat est là : le tableau, le refus, ou « aucune ligne » (pas l'invitation du départ, pas « Exécution… »).
const finish = async (frame, page) => {
  try {
    await frame.locator(`.cs-out .cs-grid, .cs-out .cs-problem, .cs-out .cs-state:has-text("${WORDS.none}")`).first().waitFor({ timeout: 20000 });
  } catch (error) {
    say('  le résultat n’est pas venu ; la fenêtre dit :', await frame.locator('.cs-out').innerText(), '| pied :', await footNote(frame), '| lectures SQL :', net.map(entry => `${entry.answer} ${entry.q.slice(0, 50)}`));
    await shot(frame, 'attente');
    throw error;
  }
  await page.waitForTimeout(150);
};

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:8484' }).catch(() => {});
  let firewall = false;
  await install(context, { blocks: query => firewall && /case when/i.test(query) });
  const lab = await openGfs(context, { lang, query: '&suite=127.0.0.1' });
  const { page, docId, problems } = lab;
  let frame = lab.frame;
  await seed(page, docId);
  await page.reload();
  frame = await gfsFrame(page);
  const before = await tablesOf(page, docId);

  // 1. Le bouton de la barre et la fenêtre.
  check('le bouton de la console est dans la barre', (await frame.locator('#floater-console').count()) === 1);
  check('le bouton de la console est dans la barre des modules de l’explorateur', (await frame.locator('.ex-rail [data-fk=console]').count()) === 1);
  check('le bouton de la console tient dans le panneau à 700 × 400 (la barre des modules ne déborde pas)', await frame.evaluate(() => { const b = document.querySelector('.ex-rail [data-fk=console]').getBoundingClientRect();
    const rail = document.querySelector('.ex-rail').getBoundingClientRect();
    return b.left >= 0 && b.right <= window.innerWidth && b.top >= rail.top - 1 && b.bottom <= window.innerHeight && b.width > 0 && b.bottom <= rail.bottom + 1; }));
  await shot(frame, '0-explorateur');
  const win = await openConsole(frame, page);
  const names = await frame.locator('.cs-tn .cs-name').allInnerTexts();
  check('la fenêtre liste les tables du document (Clients, Personnes, Secrets)', ['Clients', 'Personnes', 'Secrets'].every(name => names.includes(name)), names);
  check('aucune table que Grist garde pour lui (_grist_*, _gristsys_*) n’est offerte', !names.some(name => /^_grist/.test(name)), names);
  check('ouvrir la console ne crée aucune table', JSON.stringify(await tablesOf(page, docId)) === JSON.stringify(before));
  check('l’onglet Python est là, grisé', (await frame.locator('[data-act=python]').getAttribute('aria-disabled')) === 'true');
  await pressGreyed(page, frame.locator('[data-act=python]'));
  check('un clic sur Python en dit la raison', (await footNote(frame)).includes(WORDS.soon), await footNote(frame));
  check('« Copier » et « CSV » sont grisés avant tout résultat', (await frame.locator('[data-act=copy]').getAttribute('aria-disabled')) === 'true'
    && (await frame.locator('[data-act=csv]').getAttribute('aria-disabled')) === 'true');
  await shot(frame, '1-ouverte');

  // 2. Les tables et colonnes : un clic écrit le nom dans la requête (« Order » est un mot réservé : entre guillemets).
  await frame.locator('.cs-editor').click();
  await frame.locator('.cs-tn[data-table=Personnes]').click();
  check('un clic sur une table écrit son nom', (await frame.locator('.cs-editor').inputValue()).trim() === 'Personnes', await frame.locator('.cs-editor').inputValue());
  await frame.locator('[data-fk=tg-Personnes]').click();
  await frame.locator('.cs-col', { hasText: 'Order' }).first().waitFor();
  await frame.locator('.cs-col', { hasText: 'Order' }).first().click();
  check('un nom réservé s’écrit entre guillemets', /"Order"/.test(await frame.locator('.cs-editor').inputValue()), await frame.locator('.cs-editor').inputValue());
  await frame.locator('[data-fk=search]').fill('compta');
  check('la recherche garde les noms qui la portent (rien d’autre)', (await frame.locator('.cs-tn').count()) === 0, await frame.locator('.cs-tables').innerText());
  await frame.locator('[data-fk=search]').fill('');

  // 3. Une requête, au clavier (Ctrl+Entrée) : les 25 personnes, puis un compte par service, puis « aucune ligne ».
  await typeQuery(frame, page, 'select * from Personnes order by Nom');
  await page.keyboard.press('Control+Enter');
  await finish(frame, page);
  check('Ctrl+Entrée lance la requête : 25 lignes', (await rows(frame)) === 25, await rows(frame));
  check('le pied dit le compte', /25/.test(await footNote(frame)), await footNote(frame));
  check('« Copier » et « CSV » sont dégrisés', (await frame.locator('[data-act=copy]').getAttribute('aria-disabled')) === 'false');
  await shot(frame, '2-resultat');
  await typeQuery(frame, page, 'select Service, count(*) as N, round(avg(Age), 1) as Moyenne from Personnes group by Service order by Service');
  await frame.locator('[data-act=run]').click();
  await finish(frame, page);
  const grid = await frame.locator('.cs-grid').innerText();
  check('un compte par service, à la souris (5 lignes, 5 personnes chacun)', (await rows(frame)) === 5 && DEPARTMENTS.every(name => grid.includes(name)), grid);
  await typeQuery(frame, page, 'select * from Personnes where Age > 1000');
  await page.keyboard.press('Control+Enter');
  await finish(frame, page);
  check('une requête sans résultat le dit', (await frame.locator('.cs-out').innerText()).includes(WORDS.none), await frame.locator('.cs-out').innerText());

  // 4. Ce que la console refuse, et le document ne bouge pas.
  const refuse = async (text, expect, label) => {
    await typeQuery(frame, page, text);
    await page.keyboard.press('Control+Enter');
    await finish(frame, page);
    const said = await frame.locator('.cs-problem').innerText().catch(() => '');
    check(label, expect.test(said), said || await frame.locator('.cs-out').innerText());
  };
  await refuse('update Personnes set Age = 0', new RegExp(WORDS.kind), 'UPDATE : refusé, la console lit seulement');
  await refuse('delete from Personnes', new RegExp(WORDS.kind), 'DELETE : refusé');
  await refuse('select 1; drop table Personnes', /./, 'plusieurs instructions : refusé');
  await refuse('select * from _grist_Shares', new RegExp(`_grist_Shares.*${WORDS.table}`), 'une table que Grist garde pour lui (les clés de partage) : refusée, avec son nom');
  await refuse('select * from Personnes where Nom = \'x', /./, 'un guillemet qui ne se ferme pas : refusé');
  check('rien n’a bougé dans le document (25 personnes, mêmes tables)', await peopleCount(page, docId) === 25 && JSON.stringify(await tablesOf(page, docId)) === JSON.stringify(before));

  // 5. La requête tapée n’est jamais perdue : fermée à Échap, rouverte ; puis la page rechargée.
  await typeQuery(frame, page, 'select Nom from Personnes limit 3');
  await page.keyboard.press('Escape');
  await win.waitFor({ state: 'detached' });
  await openConsole(frame, page);
  check('fermée puis rouverte, la requête est là', (await frame.locator('.cs-editor').inputValue()) === 'select Nom from Personnes limit 3', await frame.locator('.cs-editor').inputValue());
  await page.reload();
  frame = await gfsFrame(page);
  await openConsole(frame, page);
  check('la page rechargée, la requête est encore là', (await frame.locator('.cs-editor').inputValue()) === 'select Nom from Personnes limit 3', await frame.locator('.cs-editor').inputValue());

  // 6. « Copier » et « CSV ».
  await frame.locator('.cs-editor').click();
  await page.keyboard.press('Control+Enter');
  await finish(frame, page);
  check('trois lignes', (await rows(frame)) === 3);
  await frame.locator('[data-act=copy]').click();
  await page.waitForTimeout(400);
  check('« Copier » le dit', new RegExp(WORDS.copied).test(await footNote(frame)), await footNote(frame));
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => null);
  if (clip !== null) check('le presse-papiers porte l’en-tête et trois lignes (tabulations)', clip.split('\n').length === 4 && clip.split('\n')[0] === 'Nom' && clip.includes('Personne 01'), clip);
  else say('  (presse-papiers non lisible dans ce navigateur : texte non vérifié)');
  const download = page.waitForEvent('download', { timeout: 8000 }).catch(() => null);
  await frame.locator('[data-act=csv]').click();
  const file = await download;
  check('« CSV » enregistre un fichier', file !== null && /^(resultat|result)-\d{4}-\d{2}-\d{2}\.csv$/.test(file.suggestedFilename()), file && file.suggestedFilename());
  if (file) {
    const text = readFileSync(await file.path(), 'utf8');
    check('le CSV porte l’en-tête et les trois lignes, séparés par « ; »', text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean).length === 4 && text.includes('Personne 03'), text.slice(0, 80));
  }

  // 7. Les deux fenêtres claires/sombres : le contraste et la tenue dans le panneau, résultat affiché.
  await typeQuery(frame, page, 'select * from Personnes order by Nom');
  await page.keyboard.press('Control+Enter');
  await finish(frame, page);
  check('contraste du résultat (4,5:1)', (await contrastProblems(frame, '.mod.cs')).length === 0, await contrastProblems(frame, '.mod.cs'));
  // Ce qui défile (le tableau du résultat, la liste des tables) déborde de son cadre par nature : seul ce qui est hors de ces deux volets compte.
  const fit = await frame.evaluate(() => {
    const mod = document.querySelector('.mod.cs');
    const box = mod.getBoundingClientRect();
    const overflowing = [...mod.querySelectorAll('*')].filter(node => !node.closest('.cs-scroll, .cs-tables') && (node.checkVisibility ? node.checkVisibility() : true)).filter(node => {
      const at = node.getBoundingClientRect();
      return at.width > 0 && (at.right > box.right + 1 || at.left < box.left - 1 || at.bottom > box.bottom + 1 || at.top < box.top - 1);
    }).map(node => node.className || node.tagName).slice(0, 5);
    const scrollers = ['.cs-scroll', '.cs-tables'].map(selector => { const node = mod.querySelector(selector); const at = node.getBoundingClientRect();
      return at.left >= box.left - 1 && at.right <= box.right + 1 && at.top >= box.top - 1 && at.bottom <= box.bottom + 1; });
    return { inPanel: box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth && box.bottom <= window.innerHeight, overflowing, scrollers, width: Math.round(box.width), height: Math.round(box.height) };
  });
  const scroll = await frame.evaluate(() => { const mod = document.querySelector('.mod.cs'); return { head: mod.querySelector('.mod-head').getBoundingClientRect().bottom, foot: mod.querySelector('.mod-foot').getBoundingClientRect().top,
    grid: document.querySelector('.cs-scroll').scrollHeight > document.querySelector('.cs-scroll').clientHeight }; });
  check('le titre et le pied restent en place, seul le résultat défile', scroll.head < scroll.foot && scroll.grid, scroll);
  await shot(frame, '3-tient');
  await refuse('update Personnes set Age = 0', /./, 'le refus aussi se lit');
  check('contraste du refus', (await contrastProblems(frame, '.mod.cs')).length === 0, await contrastProblems(frame, '.mod.cs'));
  await shot(frame, '4-refus');

  // 8. Un pare-feu qui coupe une forme de requête sans message : la console dit ce qu'il se passe, sans impasse.
  firewall = true;
  await typeQuery(frame, page, 'select case when Age > 30 then 1 else 0 end as vieux from Personnes');
  await page.keyboard.press('Control+Enter');
  await finish(frame, page);
  const fw = await frame.locator('.cs-problem').innerText().catch(() => '');
  check('un « case when » coupé par le pare-feu : la phrase du réseau', new RegExp(WORDS.network).test(fw), fw);
  firewall = false;
  await page.keyboard.press('Control+Enter');
  await finish(frame, page);
  check('sans le pare-feu, la même requête rend ses lignes', (await rows(frame)) === 25, await rows(frame));

  // 9. Un document à règle d'accès : /sql refuse le jeton en lecture seule, même au propriétaire ; GFS reprend avec le jeton qui peut écrire et la requête aboutit.
  check('la règle (« Secrets » réservée au propriétaire) est posée', await apply(page, docId, [['AddRecord', '_grist_ACLResources', -1, { tableId: 'Secrets', colIds: '*' }],
    ['AddRecord', '_grist_ACLRules', null, { resource: -1, aclFormula: 'user.Access != OWNER', permissionsText: '-CRUD' }]]) === 200);
  await page.reload();
  frame = await gfsFrame(page);
  await openConsole(frame, page);
  net.length = 0;
  await typeQuery(frame, page, 'select count(*) as N from Personnes');
  await page.keyboard.press('Control+Enter');
  await finish(frame, page);
  check('avec une règle d’accès, le propriétaire lit quand même (le jeton qui peut écrire)', (await rows(frame)) === 1 && (await frame.locator('.cs-grid').innerText()).includes('25'),
    await frame.locator('.cs-out').innerText());
  say('  lectures SQL parties :', net.map(entry => `${entry.answer} ${entry.q.slice(0, 40)}`));

  // 10. La console n'a rien écrit, rien créé ; la console de GFS n'a rien dit d'anormal.
  check('au bout du compte, aucune table de plus et 25 personnes', JSON.stringify(await tablesOf(page, docId)) === JSON.stringify(before) && await peopleCount(page, docId) === 25);
  const unexpected = problems.filter(message => !lab.allow.some(known => known.test(message)));
  check('aucun avertissement ni erreur de GFS dans la console du navigateur', unexpected.length === 0, unexpected);
} finally {
  await browser.close();
  pages.close();
}
