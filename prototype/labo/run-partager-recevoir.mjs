// « Nouveau > Importer > D'un autre document Grist… » : la réception d'un partage (js/sharing/share-receive-window.js), jouée de bout en bout dans GFS lui-même, des DEUX côtés, dans un VRAI Grist
// (`GRIST_DOCKER_ARGS="-e ALLOWED_WEBHOOK_DOMAINS=*" bash vrai-serveur.sh`), à 700 × 400, à la vraie souris : le premier document envoie par « Partager > Dans un autre document Grist », le second reçoit par « Importer ».
// Seul le lien du formulaire (que Grist ne donne pas à un widget : sa clé se lit dans la base du serveur d'essai) est lu par l'essai, à la place de la personne qui le copie dans Grist.
//   1. « D'un autre document Grist… » est dans le sous-menu « Importer » ; rien n'est écrit avant l'accord, Échap n'écrit rien ; un code qui n'en est pas un est refusé par le moteur ;
//   2. l'accord dit ce que GFS ajoute (la table GFS_Received, un journal) ; « Accepter » crée le journal et sa page de formulaire ; un lien qui n'écrit pas dans ce journal est refusé, la fenêtre reste où elle est ;
//   3. la réponse et le code de contrôle s'affichent ; l'envoyeur colle la réponse : le MÊME code de contrôle chez lui ; il envoie ; le fichier arrive dans GFS_Received (mêmes octets) sans autre geste de l'essai ;
//   4. fermer la fenêtre avant la réponse défait ce qui avait été créé (le journal, la page du formulaire).
// LAB_LANG=fr|en, LAB_SCHEME=light|dark. REPO_DIR="$(realpath ../..)" node run-partager-recevoir.mjs
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { abandonLeave } from './lab-saisie.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, importSamples, openRowMenu, contrastProblems, shot as pdfShot } from './lab-pdf.mjs';
import { fits, gfsFrame } from './lab-droits.mjs';
import { startEngine, formLink, sendComparing } from './lab-partage.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const shot = (frame, name) => pdfShot(frame, `recevoir-${lang}-${scheme}-${name}`);
// Connu (faits vérifiés 71) : quand le dernier partage « une fois » prend fin, le moteur efface sa table technique pendant qu'un passage de son rattrapage la lit : une erreur sans suite, dite une fois par la console
// de l'envoyeur (« KeyError 'GFS_Synchro' »). Elle est relevée, pas comptée : tout le reste de la console doit rester vide.
const RACE = /KeyError 'GFS_Synchro'/;
const races = [];
const unexpected = run => run.problems.filter(problem => !run.allow.some(known => known.test(problem)) && (RACE.test(problem) ? (races.push(problem), false) : true));
const text = async (frame, selector) => (await frame.locator(selector).innerText()).replace(/\s+/g, ' ');

async function openReceive(frame) {
  await frame.locator('header').getByRole('button', { name: /^(Nouveau|New)$/ }).click();
  await frame.getByRole('menuitem', { name: /^(Importer|Import)/ }).click();
  await frame.locator('.menu-sub').getByRole('menuitem', { name: new RegExp(`^${t('sr.entry').replace('…', '')}`) }).click();
  await frame.locator('.mod.so [data-fk="sr-invite"]').waitFor();
}

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  const source = await openGfs(context, { lang });
  await importSamples(source);
  const target = await openGfs(context, { lang });
  await startEngine(target.frame); // l'essai lit la clé du formulaire ; la fenêtre, elle, charge le moteur de GFS à la demande
  const { page: tpage } = target;
  let tframe = target.frame; // la page se recharge quand la fenêtre de la réception se ferme (les règles du journal) : le cadre est repris après

  say('--- 1. l\'article, l\'accord, un code qui n\'en est pas un ---');
  await tframe.locator('header').getByRole('button', { name: /^(Nouveau|New)$/ }).click();
  await tframe.getByRole('menuitem', { name: /^(Importer|Import)/ }).click();
  const entry = tframe.locator('.menu-sub').getByRole('menuitem', { name: new RegExp(`^${t('sr.entry').replace('…', '')}`) });
  check('« D\'un autre document Grist… » est dans le sous-menu « Importer », dégrisé pour le propriétaire', (await entry.count()) === 1 && (await entry.getAttribute('aria-disabled')) !== 'true', await tframe.locator('.menu-sub').innerText());
  await entry.click();
  await tframe.locator('.mod.so [data-fk="sr-invite"]').waitFor();
  check('la fenêtre dit où coller le code, « Continuer » est grisé', (await tframe.locator('[data-fk="sr-continue"]').getAttribute('aria-disabled')) === 'true' && (await text(tframe, '.mod.so')).includes(t('sr.paste.hint')), await text(tframe, '.mod.so'));
  check('la fenêtre tient dans le panneau, boutons visibles, contraste de 4,5:1', await fits(tframe, '.mod.so'), await contrastProblems(tframe, '.mod.so'));
  await shot(tframe, '1-coller');
  await tframe.locator('[data-fk="sr-invite"]').click();
  await tpage.keyboard.insertText('GRISTSYNC2.pasuncode');
  await tframe.locator('[data-fk="sr-continue"]').click();
  await tframe.waitForFunction(() => /./.test(document.querySelector('.mod.so .mod-note').textContent) && document.querySelector('[data-fk="sr-invite"]'), null, { timeout: 15000 });
  check('un code qui n\'en est pas un est refusé par le moteur, la fenêtre reste où elle est', (await tframe.locator('[data-fk="sr-invite"]').count()) === 1 && /./.test(await text(tframe, '.mod.so .mod-note')), await text(tframe, '.mod.so .mod-note'));
  await tpage.keyboard.press('Escape');
  await abandonLeave(tframe, t, '« Recevoir d\'un autre document » avec un code collé et refusé'); // le code collé est une saisie : Échap pose la question
  await tframe.locator('.mod.so').waitFor({ state: 'detached' });
  check('Échap n\'écrit rien (ni journal ni GFS_Received)', !(await target.rest.tables()).some(name => /^GFS_(Journal|Recus)/.test(name)), await target.rest.tables());

  say('--- 2. l\'envoyeur prépare, le receveur accepte ---');
  await openRowMenu(source.frame, 'Facture.pdf');
  await source.frame.getByRole('menuitem', { name: new RegExp(`^${t('share.menu')}`) }).click();
  await source.frame.locator('.mod.sh .rt-content').waitFor();
  await source.frame.locator('[data-fk="share-tab-other"]').click();
  await source.frame.locator('[data-fk="other-new"]').click();
  await source.frame.locator('[data-fk="so-continue"]').click();
  await source.frame.locator('[data-fk="so-code"]').waitFor();
  const code = await source.frame.locator('[data-fk="so-code"]').inputValue();
  await openReceive(tframe);
  await tframe.locator('[data-fk="sr-invite"]').click();
  await tpage.keyboard.insertText(code);
  await tframe.locator('[data-fk="sr-continue"]').click();
  await tframe.locator('[data-fk="sr-accept"]').waitFor({ timeout: 20000 });
  const accord = await text(tframe, '.mod.so');
  check('l\'accord dit ce que GFS ajoute (GFS_Received, un journal) et que rien n\'est copié avant', accord.includes('GFS_Received') && accord.toLowerCase().includes(t('sr.accord.adds').toLowerCase()), accord);
  check('rien n\'est écrit avant l\'accord', !(await target.rest.tables()).some(name => /^GFS_(Journal|Recus)/.test(name)), await target.rest.tables());
  check('la fenêtre de l\'accord tient dans le panneau', await fits(tframe, '.mod.so'), await contrastProblems(tframe, '.mod.so'));
  await shot(tframe, '2-accord');
  await tframe.locator('[data-fk="sr-accept"]').click();
  await tframe.locator('[data-fk="sr-link"]').waitFor({ timeout: 30000 });
  const journal = (await target.rest.tables()).find(name => /^GFS_Journal_/.test(name));
  check('le journal et GFS_Received sont créés, la fenêtre dit quelle page ouvrir', Boolean(journal) && (await target.rest.tables()).includes('GFS_Received') && (await text(tframe, '.mod.so')).includes(journal), { journal, text: await text(tframe, '.mod.so') });
  await shot(tframe, '3-lien');

  say('--- 3. le lien, la réponse, le contrôle, l\'envoi ---');
  await tframe.locator('[data-fk="sr-link"]').click();
  await tpage.keyboard.insertText('https://example.invalid/o/x/forms/abc/1');
  await tframe.locator('[data-fk="sr-check"]').click();
  await tframe.waitForFunction(() => /./.test(document.querySelector('.mod.so .mod-note').textContent) && document.querySelector('[data-fk="sr-link"]'), null, { timeout: 15000 });
  check('un lien qui n\'écrit pas dans ce journal est refusé, la fenêtre reste où elle est', (await tframe.locator('[data-fk="sr-link"]').count()) === 1 && /./.test(await text(tframe, '.mod.so .mod-note')), await text(tframe, '.mod.so .mod-note'));
  const { link } = await formLink(target);
  await tframe.locator('[data-fk="sr-link"]').fill('');
  await tframe.locator('[data-fk="sr-link"]').click();
  await tpage.keyboard.insertText(link);
  await tframe.locator('[data-fk="sr-check"]').click();
  await tframe.locator('[data-fk="sr-control"]').waitFor({ timeout: 30000 });
  const reply = await tframe.locator('[data-fk="sr-code"]').inputValue();
  const control = await tframe.locator('[data-fk="sr-control"]').innerText();
  check('la réponse et le code de contrôle s\'affichent', /^GRISTSYNC2\./.test(reply) && /\S/.test(control), { reply: reply.slice(0, 20), control });
  check('la fenêtre de la réponse tient dans le panneau', await fits(tframe, '.mod.so'), await contrastProblems(tframe, '.mod.so'));
  await shot(tframe, '4-reponse');
  await source.frame.locator('[data-fk="so-reply"]').click();
  await source.page.keyboard.insertText(reply);
  await source.frame.locator('[data-fk="so-check"]').click();
  await source.frame.locator('[data-fk="so-control"]').waitFor({ timeout: 30000 });
  check('le même code de contrôle chez l\'envoyeur', (await source.frame.locator('[data-fk="so-control"]').innerText()) === control, { sender: await source.frame.locator('[data-fk="so-control"]').innerText(), receiver: control });
  await sendComparing(source.frame);
  let rows = [];
  for (let i = 0; i < 120 && !rows.some(row => row.Name === 'Facture.pdf' && row.Content); i += 1) { rows = await target.rest.rows('GFS_Received').catch(() => []); if (!rows.some(row => row.Content)) await tpage.waitForTimeout(1000); }
  const sent = (await source.rest.rows('GFS_Files')).find(row => row.FileId === source.id);
  const was = await source.rest.attachment(sent.Content[1]);
  const now = rows[0] && rows[0].Content ? await target.rest.attachment(rows[0].Content[1]) : null;
  check('le fichier arrive dans GFS_Received, mêmes octets, sans autre geste de l\'essai (la boucle de réception démarre à la réponse)', rows.length === 1 && Boolean(now) && now.hash === was.hash && now.size === was.size, { rows: rows.map(row => row.Name), was, now });
  await tframe.locator('[data-fk="so-close"]').click();
  // Audit de sécurité du 09/11 : à la fermeture, GFS réserve le journal aux propriétaires (js/sharing/sync-rules.js) ; Grist recharge alors la page, que l'essai reprend (la boucle de réception repart d'elle-même).
  let rules = [];
  for (let i = 0; i < 60 && rules.length < 2; i += 1) {
    await tpage.waitForTimeout(1000);
    rules = await tpage.evaluate(async ([doc, name]) => {
      const read = async table => (await (await fetch(`/api/docs/${doc}/tables/${table}/records`)).json()).records.map(row => ({ id: row.id, ...row.fields }));
      const [resources, list] = await Promise.all([read('_grist_ACLResources'), read('_grist_ACLRules')]);
      return list.filter(rule => /^GFS\s*:\s*Partages/.test(rule.memo || '') && resources.some(each => each.id === rule.resource && each.tableId === name)).map(rule => rule.permissionsText);
    }, [target.docId, journal]).catch(() => []);
  }
  check('à la fermeture de la fenêtre, GFS réserve le journal aux propriétaires (propriétaires +CRUD, les autres -RUD)', rules.join() === '+CRUD,-RUD', rules);
  tframe = await gfsFrame(tpage);
  check('la page rouverte est celle de GFS, prête', (await tframe.evaluate(() => document.body.dataset.gfs)) === 'ready');

  say('--- 4. fermer avant la réponse défait ce qui avait été créé ---');
  await source.frame.locator('[data-fk="so-close"]').click().catch(() => {});
  await source.page.keyboard.press('Escape');
  await source.page.keyboard.press('Escape');
  await openRowMenu(source.frame, 'Devis.pdf');
  await source.frame.getByRole('menuitem', { name: new RegExp(`^${t('share.menu')}`) }).click();
  await source.frame.locator('[data-fk="share-tab-other"]').click();
  await source.frame.locator('[data-fk="other-new"]').click();
  await source.frame.locator('[data-fk="so-continue"]').click();
  await source.frame.locator('[data-fk="so-code"]').waitFor();
  const code2 = await source.frame.locator('[data-fk="so-code"]').inputValue();
  const journalsBefore = (await target.rest.tables()).filter(name => /^GFS_Journal_/.test(name));
  await openReceive(tframe);
  await tframe.locator('[data-fk="sr-invite"]').click();
  await tpage.keyboard.insertText(code2);
  await tframe.locator('[data-fk="sr-continue"]').click();
  await tframe.locator('[data-fk="sr-accept"]').waitFor({ timeout: 20000 });
  const second = await text(tframe, '.mod.so');
  await tframe.locator('[data-fk="sr-accept"]').click();
  await tframe.locator('[data-fk="sr-link"]').waitFor({ timeout: 30000 });
  check('un second partage reçoit dans sa propre table (une destination ne reçoit qu\'un partage) : l\'accord nomme GFS_Received_2, le journal est créé', second.includes('GFS_Received_2') && (await target.rest.tables()).includes('GFS_Received_2'), await target.rest.tables());
  check('un second journal est créé', (await target.rest.tables()).filter(name => /^GFS_Journal_/.test(name)).length === journalsBefore.length + 1);
  await tframe.locator('[data-fk="so-cancel"]').click();
  await tframe.locator('.mod.so').waitFor({ state: 'detached' });
  let undone = false;
  for (let i = 0; i < 30 && !undone; i += 1) { undone = (await target.rest.tables()).filter(name => /^GFS_Journal_/.test(name)).length === journalsBefore.length; if (!undone) await tpage.waitForTimeout(500); }
  check('« Annuler » avant la réponse défait le second journal et GFS_Received_2 ; GFS_Received et la première réception restent', undone && (await target.rest.tables()).includes('GFS_Received') && !(await target.rest.tables()).includes('GFS_Received_2') && (await target.rest.rows('GFS_Received')).length === 1, await target.rest.tables());
  if (races.length) say(`(connu : ${races.length} erreur « KeyError 'GFS_Synchro' » à la fin d'un partage « une fois », sans suite)`);
  check('aucune erreur de GFS dans la console', unexpected(source).length === 0 && unexpected(target).length === 0, { source: unexpected(source).map(each => each.slice(0, 160)), target: unexpected(target).map(each => each.slice(0, 160)) });
} finally {
  await browser.close();
  pages.close();
}
