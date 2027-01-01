// La vue « Carte des lieux » de l'annuaire des lieux (module Annuaire ; demande du porteur du 01/01/2027, « inventorier des lieux à la fois sur une carte et dans un tableur » ;
// choix du même jour : « Carte, puis export My Maps »), DEPUIS L'ÉCRAN, dans un vrai Grist (grist-static), à 700 × 400, à la vraie souris. Des lieux avec leurs coordonnées ET leur
// adresse (le cas du porteur), deux lieux sans coordonnées, et un annuaire de personnes :
//   1. le bouton est là : ouvert dans un annuaire des lieux, grisé avec sa raison dans un annuaire de personnes, le « Plan » reste à sa place (grisé) ;
//   2. rien ne se charge avant le geste : la vue dit d'abord ce qui sort du navigateur (deux adresses), ni Leaflet ni tuile ne sont demandés ;
//   3. « Afficher la carte » : un cadre isolé (`sandbox="allow-scripts"`), Leaflet par le CDN, les tuiles demandées PAR LA PAGE de GFS avec l'adresse du site pour Referer,
//      un repère par lieu placé, sans décompte, et le nom du lieu dessus ; rien n'est écrit dans le stockage du navigateur ;
//   4. un clic sur un repère ouvre la fiche du lieu, la carte reste ; les lieux sans coordonnées se disent, avec un bouton par lieu qui ouvre sa fiche (jamais une impasse) ;
//   5. la recherche de la barre réduit les repères (la même liste que le tableau) ; le retour à la liste retire le cadre, le retour à la carte le remet sans redemander ;
//   4b. « Ouvrir dans Google Maps » (lot 3) sur la fiche : le lien officiel, les coordonnées du lieu ou, à défaut, son adresse ; un clic à la vraie souris ouvre un nouvel onglet sans Referer ;
//   5b. « Exporter pour My Maps » (lot 2) : un fichier CSV à virgules (nom, adresse, latitude, longitude, genre) de la liste montrée, enregistré sans aucun réseau, avant comme après la carte ;
//      ce que l'annuaire dit ensuite ; la recherche réduit le fichier ;
//   6. aucun lieu placé : un écran qui dit quoi faire ; la lisibilité et la tenue dans 700 × 400.
// LAB_LANG=fr|en, LAB_SCHEME=light|dark. Non mesuré : les vraies tuiles d'OpenStreetMap ni le vrai CDN (le nuage n'atteint ni l'un ni l'autre : le laboratoire les sert).
import { realpathSync } from 'node:fs';
import { startLab } from './lab-setup.mjs';
import { say, check, contrastAudit } from './lab-common.mjs';
import { isGfsWarning } from './sondes-muettes.mjs';
import { closeModules } from './lab-gestes.mjs';
import { carteOf, pinsOf, carteReady, serveCarte } from './lab-carte.mjs';
import { waitFor } from './lab-pdf.mjs';
import { createI18n } from '../js/i18n/i18n.js';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `lieux-carte-${lang}-${scheme}`;

const lab = await startLab({ lang, colorScheme: scheme });
const { page } = lab;
const net = await serveCarte(page, realpathSync(new URL('../..', import.meta.url).pathname));
const warnings = [];
page.on('console', m => { if (m.type() === 'warning' && isGfsWarning(m.text())) warnings.push(m.text()); });
page.on('pageerror', error => warnings.push(error.message));
await lab.fitPanel(undefined, 700, 400);
let frame = lab.frame;
await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await closeModules(page, frame);
await page.waitForTimeout(2000);
frame = lab.frame;
const settle = () => page.waitForTimeout(300);

// ----- Le document : la table des lieux telle que GFS la crée, cinq lieux (trois placés, deux avec leur seule adresse), un annuaire des lieux et un annuaire d'équipe.
await frame.evaluate(async () => {
  const api = grist.docApi;
  const choices = list => JSON.stringify({ choices: list });
  await api.applyUserActions([['AddTable', 'Directory_Places', [{ id: 'Name', type: 'Text' }, { id: 'Kind', type: 'Choice', widgetOptions: choices(['Site', 'Building', 'Floor', 'Room']) },
    { id: 'Use', type: 'Choice', widgetOptions: choices(['Office', 'Meeting', 'Circulation', 'Service']) }, { id: 'Address', type: 'Text' }, { id: 'Lat', type: 'Numeric' },
    { id: 'Lng', type: 'Numeric' }, { id: 'Plan', type: 'Attachments' }, { id: 'Shape', type: 'Text' }, { id: 'Capacity', type: 'Int' },
    { id: 'Equipment', type: 'ChoiceList', widgetOptions: choices(['Screen', 'Video', 'Whiteboard', 'Phone', 'Projector']) }, { id: 'Parent', type: 'Ref:Directory_Places' }]]]);
  const rows = [['Dépôt Bastide', '5 quai de Queyries, Bordeaux', 44.85, -0.55], ['Entrepôt Mérignac', '8 avenue de la Forêt, Mérignac', 44.83, -0.69],
    ['Local Chartrons', '40 cours Xavier Arnozan, Bordeaux', 44.856, -0.57], ['Remise Caudéran', '3 rue Fondaudège, Bordeaux', 0, 0], ['Cave Saint-Michel', '12 place Meynard, Bordeaux', 0, 0]];
  await api.applyUserActions([['BulkAddRecord', 'Directory_Places', rows.map(() => null), { Name: rows.map(r => r[0]), Kind: rows.map(() => 'Site'), Address: rows.map(r => r[1]),
    Lat: rows.map(r => r[2]), Lng: rows.map(r => r[3]) }]]);
  await api.applyUserActions([['AddTable', 'Equipe', [{ id: 'Nom', type: 'Text' }]]]);
  await api.applyUserActions([['BulkAddRecord', 'Equipe', [null, null], { Nom: ['Camille Durand', 'Théo Lambert'] }]]);
  const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
  const store = new AnnuaireStore({ port: { doc: api }, consent: async () => true });
  const base = { v: 1, email: '', columns: [], levels: [], fields: [], relations: [] };
  await store.create({ name: 'Lieux', table: 'Directory_Places', config: { ...base, name: 'Name' } });
  await store.create({ name: 'Équipe', table: 'Equipe', config: { ...base, name: 'Nom' } });
});
await settle();
await frame.evaluate(() => location.reload());
await page.waitForTimeout(1500);
frame = await lab.gfsFrame(/access=full/);
await lab.gfsReady(frame);
await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await closeModules(page, frame);
await page.waitForTimeout(1500);
const win = frame.locator('.mod.an');
const textOf = async locator => (await locator.innerText()).replace(/\s+/g, ' ');
const attr = (fk, name) => frame.locator(`[data-fk="${fk}"]`).first().getAttribute(name);
const pick = async text => {
  const item = frame.locator('.mod.pk [data-fk^="pick-"]', { hasText: text }).first();
  await item.waitFor({ state: 'visible', timeout: 8000 });
  await item.click();
  await page.waitForTimeout(250);
};
const only = async name => {
  await frame.locator('[data-fk="switch"]').click();
  if (await frame.locator('[data-fk="mp-one"]').count()) await frame.locator('[data-fk="mp-one"]').click();
  await pick(name);
  await frame.locator('.an-person').first().waitFor({ timeout: 25000 });
  await settle();
};
const storage = () => frame.evaluate(() => { try { return JSON.stringify([localStorage, sessionStorage]); } catch (error) { return 'inaccessible'; } });

// Le bouton « Exporter pour My Maps » à la vraie souris : le fichier que le navigateur enregistre (nom et texte) ; le texte du navigateur n'est pas celui d'un réseau.
const exportFile = async () => {
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), frame.locator('[data-fk="pmap-export"]').click()]);
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  return { name: download.suggestedFilename(), text: Buffer.concat(chunks).toString('utf8') };
};

await frame.locator('.ex-rail button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
await win.waitFor({ state: 'visible' });
await frame.locator('.an-person').first().waitFor({ timeout: 25000 });
await settle();
await only('Lieux');

say('--- 1. le bouton : ouvert dans un annuaire des lieux, grisé dans un annuaire de personnes, le « Plan » reste là ---');
const map = await frame.locator('[data-fk="v:map"]').count();
check('le bouton « Carte des lieux » est dans la barre des vues, ouvert, avec son nom en infobulle', map === 1 && (await attr('v:map', 'aria-disabled')) !== 'true' && (await attr('v:map', 'title')) === t('an.view.map'),
  [map, await attr('v:map', 'aria-disabled'), await attr('v:map', 'title')]);
check('le « Plan » est toujours là, grisé, avec sa raison (on ne retire rien)', (await attr('v:plan', 'aria-disabled')) === 'true' && (await attr('v:plan', 'title')) === t('an.pl.noPlan'),
  [await attr('v:plan', 'aria-disabled'), await attr('v:plan', 'title')]);
check('cinq vues dans la barre : liste, cartes, organigramme, plan, carte des lieux', (await frame.locator('.an-seg-b[data-view]').count()) === 5, await frame.locator('.an-seg-b[data-view]').count());

say('--- 2. rien ne se charge avant le geste ---');
const before = await storage();
await frame.locator('[data-fk="v:map"]').click();
await frame.locator('[data-fk="pmap-consent"]').waitFor({ state: 'visible', timeout: 8000 });
await settle();
const consent = await textOf(frame.locator('[data-fk="pmap-consent"]'));
check('la vue dit ce qui sort du navigateur : les deux adresses, avant tout chargement', consent.includes('cdn.jsdelivr.net') && consent.includes('tile.openstreetmap.org') && consent.includes(t('an.pm.readyTitle')), consent.slice(0, 200));
check('« Carte des lieux » est enfoncé, la liste n\'est plus montrée, le bouton « Afficher la carte » est là', (await attr('v:map', 'aria-pressed')) === 'true' && (await frame.locator('[data-fk="pmap-accept"]').innerText()).includes(t('an.pm.show')) && !(await frame.locator('.an-person').first().isVisible()));
check('ni Leaflet ni tuile demandés, aucun cadre de carte', net.cdn.length === 0 && net.tiles.length === 0 && !carteOf(page), [net.cdn, net.tiles.length]);
await lab.shotPanel(TAG, '1-avant-le-geste');

say('--- 2b. « Exporter pour My Maps » : un fichier CSV à virgules, sans aucun réseau, avant même d\'afficher la carte ---');
const exportButton = frame.locator('[data-fk="pmap-export"]');
check('le bouton est dans la barre de la vue, ouvert, avec son nom', (await exportButton.count()) === 1 && (await attr('pmap-export', 'aria-disabled')) !== 'true'
  && (await attr('pmap-export', 'aria-label')) === t('an.pm.export') && (await attr('pmap-export', 'title')) === t('an.pm.exportTip'), [await attr('pmap-export', 'aria-disabled'), await attr('pmap-export', 'title')]);
const whole = await exportFile();
const wholeLines = whole.text.split('\r\n');
check('un clic à la vraie souris enregistre `lieux-my-maps-AAAA-MM-JJ.csv`', /^lieux-my-maps-\d{4}-\d{2}-\d{2}\.csv$/.test(whole.name), whole.name);
check('le fichier : des virgules, de l\'UTF-8 sans BOM, la ligne des colonnes (nom, adresse, latitude, longitude, genre…) puis les cinq lieux', !whole.text.startsWith('\uFEFF') && !whole.text.includes(';')
  && wholeLines[0].startsWith(`${t('an.col.name')},${t('an.pl.f.address')},${'Latitude'},${'Longitude'},`) && wholeLines.length === 7 && wholeLines[6] === '', wholeLines);
check('une longitude négative s\'écrit en nombre, sans apostrophe ; une virgule dans l\'adresse est entre guillemets', wholeLines.some(line => line.startsWith('Dépôt Bastide,"5 quai de Queyries, Bordeaux",44.85,-0.55,'))
  && !whole.text.includes("'-"), wholeLines.slice(0, 3));
check('un lieu sans coordonnées garde son adresse et des cases vides (jamais 0)', wholeLines.some(line => line.startsWith('Remise Caudéran,"3 rue Fondaudège, Bordeaux",,,')), wholeLines.filter(line => line.includes('Remise')));
const saidExport = await textOf(frame.locator('#toast')).catch(() => '');
check('GFS dit le nom du fichier et les cinq lieux, puis les deux sans coordonnées et ce que My Maps en fait', saidExport.includes(whole.name) && saidExport.includes(t('an.pm.exported', { name: whole.name, n: 5 }))
  && saidExport.includes(t('an.pm.exportedMissing', { n: 2 })), saidExport);
check('le bouton dit, en info-bulle, quoi choisir dans My Maps (« Latitude » et « Longitude »)', (await attr('pmap-export', 'title')).includes('Latitude') && (await attr('pmap-export', 'title')).includes('Longitude'));
check('l\'export n\'a demandé aucun réseau (ni Leaflet ni tuile) et n\'a rien écrit dans le document', net.cdn.length === 0 && net.tiles.length === 0 && !carteOf(page), [net.cdn, net.tiles.length]);

say('--- 3. « Afficher la carte » : un cadre isolé, Leaflet, les tuiles par la page de GFS, un repère par lieu placé ---');
await frame.locator('[data-fk="pmap-accept"]').click();
const carte = await carteReady(page, 3, 'première ouverture');
check('le cadre de la carte s\'ouvre avec trois repères, un par lieu placé', Boolean(carte), carte && await pinsOf(carte));
if (!carte) process.exit(1);
const pins = await pinsOf(carte);
check('les repères portent le nom du lieu, sans décompte (il n\'y a personne à compter)', ['Dépôt Bastide', 'Entrepôt Mérignac', 'Local Chartrons'].every(name => pins.some(pin => pin.name === name))
  && pins.every(pin => !pin.n && pin.label === pin.name), pins);
check('le volet dit combien de lieux sont sur la carte', (await textOf(frame.locator('.an-pmap .an-count'))) === t('an.pm.placed', { n: 3 }), await textOf(frame.locator('.an-pmap .an-count')));
const geoframe = frame.locator('iframe.an-pl-geoframe');
check('le cadre est isolé : `sandbox="allow-scripts"` et rien d\'autre, nommé pour les lecteurs d\'écran', (await geoframe.count()) === 1 && (await geoframe.getAttribute('sandbox')) === 'allow-scripts'
  && (await geoframe.getAttribute('title')) === t('an.geo.frame'), [await geoframe.count(), await geoframe.getAttribute('sandbox')]);
const isolation = await carte.evaluate(() => {
  const tried = fn => { try { fn(); return 'accessible'; } catch (error) { return 'refusé'; } };
  return { origin: window.origin, parent: tried(() => window.parent.document.title), storage: tried(() => localStorage.getItem('x')), leaflet: window.L && window.L.version };
});
check('vu du cadre : origine opaque, la page de GFS et le stockage refusés, Leaflet 1.9.4 chargé', isolation.origin === 'null' && isolation.parent === 'refusé' && isolation.storage === 'refusé' && isolation.leaflet === '1.9.4', isolation);
check('Leaflet est venu du CDN (le script et la feuille)', net.cdn.includes('js') && net.cdn.includes('css'), net.cdn);
await waitFor(page, 'les tuiles', async () => net.tiles.length > 0, 15000);
check('les tuiles viennent de tile.openstreetmap.org seul, demandées PAR LA PAGE de GFS (le cadre isolé n\'enverrait aucun Referer), avec l\'adresse du site pour Referer',
  net.tiles.every(url => /^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/.test(url)) && [...net.askedBy].every(url => /\/prototype\/index\.html$/.test(url)) && net.referers.size === 1
  && ![...net.referers].includes('(aucun)'), [net.tiles.slice(0, 2), [...net.askedBy], [...net.referers]]);
await waitFor(page, 'des tuiles dessinées', async () => (await carte.locator('.leaflet-tile-loaded').count()) > 0, 15000);
check('les tuiles sont dessinées, le cadre n\'a chargé aucune image lui-même, la mention « © OpenStreetMap » est visible', (await carte.locator('.leaflet-tile-loaded').count()) > 0 && net.frameImages.length === 0
  && (await textOf(carte.locator('#carte-attribution'))) === t('an.geo.attribution') && await carte.locator('#carte-attribution').isVisible(), [net.frameImages, await textOf(carte.locator('#carte-attribution'))]);
check('rien n\'a été écrit dans le stockage du navigateur par ce geste', (await storage()) === before, [before.slice(0, 120), (await storage()).slice(0, 120)]);
await lab.shotPanel(TAG, '2-trois-reperes');

say('--- 4. un repère ouvre la fiche ; les lieux sans coordonnées se disent et ont leur bouton ---');
const unplaced = frame.locator('[data-fk="pmap-unplaced"]');
check('deux lieux n\'ont pas de coordonnées : la phrase le dit et donne un bouton par lieu', (await unplaced.count()) === 1 && (await textOf(unplaced)).includes(t('an.pm.unplaced', { n: 2 }).slice(0, 12))
  && (await unplaced.locator('button').count()) === 2, await textOf(unplaced));
await carte.locator('.pin', { hasText: 'Entrepôt Mérignac' }).click();
await settle();
const side = frame.locator('.an-side');
await side.waitFor({ state: 'visible', timeout: 8000 });
check('un clic à la vraie souris sur un repère ouvre la fiche du lieu ; la carte reste montrée', (await textOf(side)).includes('Entrepôt Mérignac') && (await attr('v:map', 'aria-pressed')) === 'true'
  && (await frame.locator('iframe.an-pl-geoframe').count()) === 1, (await textOf(side)).slice(0, 160));
check('la fiche dit l\'adresse du lieu (le porteur a les deux : point et adresse)', (await textOf(side)).includes('8 avenue de la Forêt, Mérignac'), (await textOf(side)).slice(0, 240));
await lab.shotPanel(TAG, '3-fiche-ouverte');

say('--- 4b. « Ouvrir dans Google Maps » sur la fiche : le lien officiel, sans Referer, dans un nouvel onglet ---');
const MAPS = 'https://www.google.com/maps/search/?api=1&query=';
const asked = [];
await page.context().route('https://www.google.com/**', route => {
  asked.push({ url: route.request().url(), referer: route.request().headers().referer || '(aucun)' });
  return route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Google Maps</title>' });
});
const gmaps = side.locator('[data-fk="gmaps"]');
check('la fiche a la ligne « Carte en ligne » et son lien « Ouvrir dans Google Maps », vers les coordonnées du lieu (virgule et signe encodés)', (await gmaps.count()) === 1
  && (await textOf(gmaps)) === t('an.pl.map.open') && (await gmaps.getAttribute('href')) === `${MAPS}44.83%2C-0.69` && (await textOf(side)).toLowerCase().includes(t('an.pl.map').toLowerCase()), await gmaps.getAttribute('href'));
check('le lien s\'ouvre dans un nouvel onglet, sans Referer, et dit en info-bulle ce que Google reçoit', (await gmaps.getAttribute('target')) === '_blank' && (await gmaps.getAttribute('rel')) === 'noopener noreferrer'
  && (await gmaps.getAttribute('title')) === t('an.pl.map.hint'), [await gmaps.getAttribute('target'), await gmaps.getAttribute('rel')]);
const [popup] = await Promise.all([page.context().waitForEvent('page', { timeout: 15000 }), gmaps.click()]);
await popup.waitForLoadState('domcontentloaded').catch(() => {});
check('un clic à la vraie souris ouvre Google Maps sur ce point dans un nouvel onglet ; Google ne reçoit aucun Referer', popup.url().startsWith(`${MAPS}44.83%2C-0.69`) && asked.length === 1
  && asked[0].referer === '(aucun)', [popup.url(), asked]);
await popup.close();
check('la carte et la fiche de GFS n\'ont pas bougé', (await textOf(side)).includes('Entrepôt Mérignac') && (await frame.locator('iframe.an-pl-geoframe').count()) === 1);
const still = await carteReady(page, 3, 'après la fiche');
check('la carte a gardé ses trois repères (le cadre n\'est pas rechargé)', Boolean(still) && still === carte, Boolean(still));
await unplaced.locator('button', { hasText: 'Remise Caudéran' }).click();
await settle();
check('le bouton d\'un lieu sans coordonnées ouvre sa fiche (jamais une impasse)', (await textOf(side)).includes('Remise Caudéran') && (await textOf(side)).includes('3 rue Fondaudège'), (await textOf(side)).slice(0, 200));
check('un lieu sans coordonnées s\'ouvre par son adresse (encodée), et la ligne ne disparaît pas', (await side.locator('[data-fk="gmaps"]').getAttribute('href')) === `${MAPS}${encodeURIComponent('3 rue Fondaudège, Bordeaux')}`,
  await side.locator('[data-fk="gmaps"]').getAttribute('href'));
await frame.locator('.an-side-x').click().catch(() => {});
await settle();

say('--- 5. la recherche réduit les repères ; la liste retire le cadre ; la carte revient sans redemander ---');
await frame.locator('[data-fk="search"]').fill('Chartrons');
await settle();
await waitFor(page, 'un seul repère', async () => (await carteOf(page).locator('.pin').count()) === 1, 15000);
check('la recherche de la barre réduit la carte : un seul repère, « Local Chartrons », et plus de phrase sur les lieux sans coordonnées',
  (await pinsOf(carteOf(page))).map(pin => pin.name).join() === 'Local Chartrons' && (await frame.locator('[data-fk="pmap-unplaced"]').count()) === 0, await pinsOf(carteOf(page)));
const filtered = await exportFile();
check('la recherche réduit le fichier comme la carte : un seul lieu, « Local Chartrons »', filtered.text.split('\r\n').filter(Boolean).length === 2 && filtered.text.includes('Local Chartrons'), filtered.text);
await frame.locator('[data-fk="search"]').fill('');
await settle();
await carteReady(page, 3, 'recherche effacée');
check('la recherche effacée, les trois repères reviennent', (await pinsOf(carteOf(page))).length === 3, await pinsOf(carteOf(page)));
await frame.locator('[data-fk="v:list"]').click();
await frame.locator('.an-person').first().waitFor({ state: 'visible', timeout: 8000 });
await settle();
check('la liste retire le cadre de la carte (ni page ni tuiles ne restent demandées) et montre les cinq lieux', (await frame.locator('iframe.an-pl-geoframe').count()) === 0 && (await frame.locator('.an-person').count()) === 5,
  [await frame.locator('iframe.an-pl-geoframe').count(), await frame.locator('.an-person').count()]);
await frame.locator('[data-fk="v:map"]').click();
await settle();
const back = await carteReady(page, 3, 'retour à la carte');
check('la carte revient d\'un clic, sans redemander l\'accord, avec ses trois repères', Boolean(back) && (await frame.locator('[data-fk="pmap-consent"]').count()) === 0, Boolean(back));

say('--- 6. un annuaire de personnes : la carte est grisée, avec sa raison ---');
await only('Équipe');
check('dans un annuaire de personnes le bouton est grisé et dit où la carte se voit (jamais masqué)', (await attr('v:map', 'aria-disabled')) === 'true' && (await attr('v:map', 'title')) === t('an.pm.placesOnly'),
  [await attr('v:map', 'aria-disabled'), await attr('v:map', 'title')]);
// Playwright refuse de cliquer un bouton `aria-disabled` : `force` garde la vraie souris, sans ses contrôles.
await frame.locator('[data-fk="v:map"]').click({ force: true });
await settle();
check('un clic sur le bouton grisé ne change pas de vue (la liste reste)', (await attr('v:map', 'aria-pressed')) === 'false' && (await frame.locator('.an-person').count()) === 2, await attr('v:map', 'aria-pressed'));
await only('Lieux');

say('--- 7. la lisibilité, la tenue dans 700 × 400 et le cas sans aucun lieu placé ---');
await frame.locator('[data-fk="v:map"]').click();
await carteReady(page, 3, 'avant la mesure');
const low = await contrastAudit(frame, '.mod.an');
check('les textes de la vue se lisent (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
const fits = await frame.evaluate(() => {
  const box = document.querySelector('.mod.an').getBoundingClientRect();
  const map = document.querySelector('.an-pmap').getBoundingClientRect();
  return { inside: box.right <= window.innerWidth + 1 && box.bottom <= window.innerHeight + 1, mapHeight: Math.round(map.height), mapWidth: Math.round(map.width) };
});
check('la fenêtre tient dans 700 × 400 et la carte garde de la place pour se lire (au moins 120 px de haut)', fits.inside && fits.mapHeight >= 120, fits);
await lab.shotPanel(TAG, '4-tenue-700x400');
await frame.evaluate(async () => {
  const data = await grist.docApi.fetchTable('Directory_Places');
  await grist.docApi.applyUserActions([['BulkUpdateRecord', 'Directory_Places', data.id, { Lat: data.id.map(() => 0), Lng: data.id.map(() => 0) }]]);
});
// Un annuaire relit ses tables à l'ouverture : on le rouvre.
await only('Équipe');
await only('Lieux');
await frame.locator('[data-fk="v:map"]').click();
await frame.locator('[data-fk="pmap-none"]').waitFor({ state: 'visible', timeout: 20000 }).catch(() => {});
const none = await textOf(frame.locator('[data-fk="pmap-none"]')).catch(() => '');
check('sans aucun lieu placé, un écran dit quoi faire (remplir « Lat » et « Lng ») et le cadre de la carte est retiré', none.includes(t('an.pm.noneTitle')) && (await frame.locator('iframe.an-pl-geoframe').count()) === 0, none);
await lab.shotPanel(TAG, '5-aucun-lieu-place');

check('aucun avertissement ni erreur de GFS dans la console', warnings.length === 0, warnings.slice(0, 4));
await lab.close?.();
process.exit(0);
