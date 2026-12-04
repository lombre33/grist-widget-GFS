// Le paramètre d'adresse « marque blanche » (étude du 04/12) : survit-il, dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`), à ce que Grist fait de l'adresse d'un widget ?
// Aucun code de GFS n'est touché : le paramètre est posé dans le champ « Widget URL » comme le fait la personne, et l'essai lit l'adresse que Grist donne au cadre de GFS (`location.search`).
//   Trois formes du paramètre (`?marque=0`, le drapeau `?marque-blanche` sans valeur, `?marque=Mon service`), et pour chacune : le cadre sans accès, puis celui de l'accès complet (Grist
//   reconstruit le cadre quand le niveau change), portent le paramètre, avec ceux que Grist ajoute (`access`, `readonly`, langue) APRÈS le sien ; la page de Grist rechargée, le cadre le porte
//   encore ; un drapeau sans valeur est écrit `marque-blanche=` par Grist (`has()` le voit toujours). GFS lit déjà `live`, `grille` et `language` de la même façon (`URLSearchParams`).
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-marque-adresse.mjs
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';

const seen = [];
const findFrame = async (page, re) => {
  for (let i = 0; i < 80; i++) {
    const frame = page.frames().find(each => each.url().startsWith(`http://127.0.0.1:${PAGE_PORT}/prototype/index.html`) && re.test(each.url()));
    if (frame) return frame;
    await page.waitForTimeout(500);
  }
  return null;
};
const searchOf = frame => frame.evaluate(() => location.search);
const read = (search, name) => new URLSearchParams(search).get(name);

async function play(context, query, label, checkFlag) {
  const urls = [];
  const watch = page => page.on('framenavigated', frame => { if (frame.url().includes('/prototype/index.html')) urls.push(frame.url()); });
  context.on('page', watch);
  const run = await openGfs(context, { query });
  say(`--- ${label} ---`);
  const search = await searchOf(run.frame);
  say(`  adresse du cadre (accès complet) : ${search}`);
  seen.push([label, search]);
  checkFlag(search, 'cadre à accès complet');
  const withParam = urls.filter(url => /access=/.test(url));
  check(`${label} : chacune des ${withParam.length} adresses données au cadre par Grist porte le paramètre`, withParam.length >= 2 && withParam.every(url => checkFlag(new URL(url).search, 'adresse', true)), withParam);
  const none = withParam.find(url => /access=none/.test(url));
  const full = withParam.find(url => /access=full/.test(url));
  check(`${label} : le cadre sans accès (premier) et celui de l'accès complet (reconstruit) l'ont tous les deux`, Boolean(none) && Boolean(full), { none, full });
  const keys = [...new URLSearchParams(search).keys()];
  check(`${label} : les paramètres de Grist viennent après ceux de la personne (access, readonly, language)`, keys.indexOf('access') > keys.indexOf('language') && keys.indexOf('readonly') > keys.indexOf('language'), keys);
  await run.page.reload({ waitUntil: 'load' });
  const again = await findFrame(run.page, /access=full/);
  const after = again ? await searchOf(again) : '';
  say(`  après rechargement de la page de Grist : ${after}`);
  checkFlag(after, 'après rechargement');
  context.off('page', watch);
  await run.page.close();
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server);
  await play(context, '&marque=0', '1. ?marque=0', (search, where, quiet) => {
    const ok = read(search, 'marque') === '0';
    if (!quiet) check(`« marque=0 » est lu (${where})`, ok, search);
    return ok;
  });
  await play(context, '&marque-blanche', '2. ?marque-blanche (drapeau sans valeur)', (search, where, quiet) => {
    const params = new URLSearchParams(search);
    const ok = params.has('marque-blanche') && read(search, 'marque-blanche') === '';
    if (!quiet) check(`« marque-blanche » est lu par has() (${where})`, ok, search);
    return ok;
  });
  await play(context, '&marque=Mon%20service', '3. ?marque=<un nom> (avec espace)', (search, where, quiet) => {
    const ok = read(search, 'marque') === 'Mon service';
    if (!quiet) check(`le nom « Mon service » arrive tel quel (${where})`, ok, search);
    return ok;
  });
  say(`\nAdresses vues : ${JSON.stringify(seen, null, 1)}`);
} finally {
  await browser.close();
  pages.close();
}
