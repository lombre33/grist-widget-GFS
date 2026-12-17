// « Importer » en coulisse dans un document NEUF : aucune table de l'app (retour de Publipostage+ du 02/12, consigne 117, point 5). Joué dans un VRAI serveur Grist (`bash vrai-serveur.sh`) avec la
// vraie Publipostage+ (`bash build-mirror.sh`), à 700 × 400, le fichier arrivant comme un vrai fichier du système (lab-common.mjs, `fileDrop`).
//   bash vrai-serveur.sh && bash build-mirror.sh && REPO_DIR="$(realpath ../..)" node run-depot-coulisse-neuf.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
// Le manifeste que GFS rend est adapté au schéma lu AVANT que l'app crée ses tables : il garde le nom du manifeste (`Publipostage_Modeles`), alors que l'app écrit sous son nom anglais
// (`Publipostage_Templates`). Avant la correction (`tableNames`, js/apps/doc-names.js) l'écriture de la première ligne n'était pas reconnue : la ligne disait « n'a enregistré aucun modèle »
// alors que le modèle était écrit. `run-depot-coulisse.mjs` ne le voit pas : ses documents sont semés avec les tables de l'app avant le dépôt. Ce que l'essai mesure :
//   1. un document sans aucune table de l'app, un Markdown déposé : la question « Créer des tables… ? », accordée ; la ligne dit « Importé », le modèle est écrit sous son nom anglais ;
//   2. le fichier suivant, déposé dans la foulée, dit aussi « Importé ».
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check, fileDrop, centerOf } from './lab-common.mjs';
import { gfsFrame } from './lab-droits.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { installApp } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const disk = mkdtempSync(join(tmpdir(), 'gfs-coulisse-neuf-'));
const onDisk = (name, content) => { const path = join(disk, name); writeFileSync(path, content); return path; };
const files = { first: onDisk('Premier.md', '# Premier\n\nTexte du premier fichier déposé.'), second: onDisk('Second.md', '# Second\n\nTexte du second fichier déposé.') };
const listedOf = frame => frame.locator('.imp-row').evaluateAll(nodes => nodes.map(node => [node.querySelector('.imp-name').textContent, node.dataset.state, node.querySelector('.imp-state').textContent]));

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  const lab = await openGfs(context, { lang, mirrors: true });
  const { page } = lab;
  lab.frame = await gfsFrame(page);
  const { frame } = lab;
  await frame.waitForFunction(() => document.body?.dataset.gfs === 'ready' && document.body.dataset.gfsFirstRun === 'done', null, { timeout: 60000 }).catch(() => {});
  // La fenêtre « Apps et extensions » du premier lancement : on y installe Publipostage+ (sans app installée, GFS ne sait pas à qui envoyer le fichier), puis on la ferme.
  if (await frame.locator('.mod-scrim').count()) {
    await installApp(frame, 'publipostage');
    await page.keyboard.press('Escape');
    await frame.locator('.mod-scrim').waitFor({ state: 'detached' }).catch(() => {});
  }
  await frame.locator('.ex').waitFor();
  const dropper = fileDrop(page);
  const target = await centerOf(frame.locator('.ex'));
  const drop = async paths => { await dropper.hover(paths, target, { from: { x: target.x, y: target.y - 60 } }); await dropper.drop(paths, target); };
  const settled = async () => { await frame.locator('.imp-row[data-state="failed"], .imp-row[data-state="done"]').last().waitFor({ timeout: 180000 }); await sleep(500); };

  say('--- 1. un document sans aucune table de l\'app : le premier fichier déposé ---');
  const tablesBefore = await lab.rest.tables();
  check('le document n\'a aucune table de l\'app (ni noms d\'avant, ni noms anglais)', !tablesBefore.some(name => /^Publipostage_/.test(name)), tablesBefore);
  await drop([files.first]);
  await frame.locator('.imp-row').first().waitFor({ timeout: 10000 });
  await frame.locator('.mod.ask').waitFor({ timeout: 150000 }).catch(async error => {
    say('   la question n\'est pas venue :', JSON.stringify({ lignes: await listedOf(frame), fenetres: await frame.locator('.mod').allInnerTexts(), tables: await lab.rest.tables(), cadres: page.frames().map(each => each.url().slice(0, 90)), appTexte: await (page.frames().find(each => /\/apps\/publipostage\//.test(each.url())) || { evaluate: async () => null }).evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 500)).catch(() => 'illisible'), console: lab.problems.slice(-6).map(line => String(line).slice(0, 200)) }).slice(0, 2500));
    throw error;
  });
  await frame.locator('[data-fk="ask-yes"]').click();
  await settled();
  const first = await listedOf(frame);
  say(`   ligne : ${JSON.stringify(first)}`);
  const written = (await lab.rest.rows('Publipostage_Templates')).filter(row => row.Name === 'Premier');
  check('le modèle est écrit dans la table de l\'app, sous son nom anglais, avec le texte du fichier', written.length === 1 && String(written[0].Content).includes('Texte du premier fichier déposé'), written.map(row => ({ ...row, Content: String(row.Content).slice(0, 80) })));
  check('la ligne dit « Importé » (et pas « n\'a enregistré aucun modèle »)', first.length === 1 && first[0][0] === 'Premier.md' && first[0][1] === 'done' && first[0][2] === t('ex.imp.added'), first);

  say('--- 2. le fichier suivant ---');
  await frame.locator('[data-fk="import-close"]').click();
  await drop([files.second]);
  await frame.locator('.imp-row').first().waitFor({ timeout: 10000 });
  await settled();
  const second = await listedOf(frame);
  say(`   ligne : ${JSON.stringify(second)}`);
  check('le second fichier dit « Importé » et son modèle est écrit', second.length === 1 && second[0][1] === 'done' && (await lab.rest.rows('Publipostage_Templates')).some(row => row.Name === 'Second'), second);
} finally {
  await browser.close();
  pages.close();
}
