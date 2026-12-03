// Le stockage des choix de chaque app (contrats 5.3), dans un vrai Grist (grist-static) : l'app, dans son sous-cadre à origine opaque, n'a aucun stockage à elle ; GFS lui rend sa copie dans
// `contexte.stockage` et garde ce qu'elle écrit par `stockage.ecrire` DANS LE DOCUMENT, dans la ligne de la personne (`GFS_Filing`, app `gfs-choix`, une ligne par personne et par app) :
// décision du porteur du 03/12 (« Table de GFS »), pas de choix gardés dans le navigateur. Deux sondes (labo/sondes/s-stockage/, sous deux identifiants : `sonde-s` et `sonde-t`)
// font ce que fera Publipostage+ après la consigne 024. Ana est la personne du moment (le moteur de Grist reçoit son adresse). LAB_LANG=fr|en, LAB_SCHEME=light|dark. Ce que la passe mesure :
//   1. le départ : le sous-cadre refuse son propre stockage, le contexte rend un espace vide, rien n'est gardé, ni dans le navigateur ni dans le document ;
//   2. écrire, relire : `{ retenu: true }` ; une ligne `gfs-choix` à l'adresse d'Ana, avec les clés ; le navigateur n'a rien reçu ; relu après un rechargement du cadre de l'app, puis de GFS ;
//   3. chaque app a son espace : la sonde T a sa ligne, ne voit rien de S ; un message qui prétend viser une autre app écrit quand même dans l'espace de la session ;
//   4. retirer par `null` ; la dernière clé retirée emporte la ligne ; une clé ou une valeur hors règle (`GFS_REFUSE`), un dépassement (`GFS_QUOTA`) sans rien changer ; pile le quota (1 Mo) passe ;
//   5. chaque personne ses choix : Bea ne lit pas ceux d'Ana, écrit les siens sur sa ligne sans toucher la ligne d'Ana ; une personne sans adresse a des choix qui valent pour la page seulement ;
//   6. ce que le navigateur gardait avant (`gfs.stockage.*`) sert de départ à une app sans ligne, la première écriture le copie dans la ligne, le navigateur n'est ni lu en retour ni vidé ; une ligne passe devant.
// Ce que cette passe ne joue pas : la question « Créer la table GFS_Filing ? » (une app ne s'ouvre qu'une fois installée, et l'installation a déjà créé la table ; la question et son refus sont dans
// `test/app-storage-sync.test.mjs`) ni le refus d'écrire d'un propriétaire sans REST (grist-static n'a pas d'API REST : `isOwner()` rend null).
// `lab.rangement` rend toutes les lignes du document : une écriture de choix ne touche aucune ligne d'une autre sorte.
import { startLab } from './lab-setup.mjs';
import { say, check } from './lab-common.mjs';
import { collectWarnings, waiter } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const QUOTA = 1048576;
const ANA = { Email: 'ana@exemple.org', Name: 'Ana', IsLoggedIn: true, UserID: 101 };
const BEA = { Email: 'bea@exemple.org', Name: 'Bea', IsLoggedIn: true, UserID: 102 };
const APP = 'gfs-choix';

const lab = await startLab({ lang, colorScheme: scheme, probes: true, newsSeen: false, user: ANA });
const { page } = lab;
const warnings = collectWarnings(page);
await lab.fitPanel(undefined, 700, 400);
let frame = await lab.gfsFrame(/access=full/);
await lab.gfsReady(frame);

const waitFor = waiter(page, 60);
// Ce que la sonde a reçu : écrit dans body[data-sonde] à chaque message ; une page rechargée repart de zéro.
const probe = target => target.evaluate(() => ({ navigateur: null, contextes: [], reponses: [], erreurs: [], ...JSON.parse((document.body && document.body.dataset.sonde) || '{}') }));
const write = (target, key, value, withId = false, extra = null) => target.evaluate(([k, v, id, more]) => window.sondeS.ecrire(k, v, id, more), [key, value, withId, extra]);
const writeBig = (target, key, size) => target.evaluate(([k, n]) => window.sondeS.ecrire(k, 'x'.repeat(n), true), [key, size]);
// Ce que GFS a gardé dans le navigateur pour les apps : les clés `gfs.stockage.*` (il n'en écrit plus ; il lit encore celles d'avant).
const kept = () => frame.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(key => key.startsWith('gfs.stockage.')).sort()
  .map(key => [key, localStorage.getItem(key)])));
// Les lignes de choix du document : { adresse, app, clés }, dans l'ordre de la table (les valeurs longues abrégées en leur longueur).
const choiceRows = async () => {
  const state = await lab.rangement(frame);
  return (state.lines || []).filter(line => line.App === APP).map(line => {
    const values = JSON.parse(line.Value);
    return { id: line.id, user: line.User, app: line.File, values: Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value.length > 200 ? `(${value.length} caractères)` : value])) };
  });
};
// Les lignes du document qui ne sont pas des choix : une écriture de choix n'y touche pas.
const otherRows = async () => ((await lab.rangement(frame)).lines || []).filter(line => line.App !== APP);
const tableExists = async () => (await lab.rangement(frame)).table;
// Le cadre de l'app recharge sa page (comme Publipostage+ à son changement de langue) : l'ancienne page est marquée, et on attend la nouvelle, qui redemande son contexte.
const reloadApp = async app => {
  await app.evaluate(() => { document.body.dataset.ancien = '1'; location.reload(); });
  await waitFor('le contexte après le rechargement du cadre', async () => {
    try { return await app.evaluate(() => !document.body.dataset.ancien && JSON.parse(document.body.dataset.sonde || '{}').contextes.length === 1); } catch (error) { return false; }
  });
  return probe(app);
};
const reloadGfs = async () => {
  await frame.evaluate(() => location.reload());
  await page.waitForTimeout(1000);
  frame = await lab.gfsFrame(/access=full/);
  await lab.gfsReady(frame);
  await page.waitForTimeout(500);
};
// Les deux sondes partagent le même dossier : le cadre de l'app qui vient de s'ouvrir est le dernier du dossier, et l'ancien (retiré par GFS) n'y est plus.
const probeFrames = () => page.frames().filter(f => /s-stockage\//.test(f.url()) && !f.isDetached());
let current = null;
const openProbe = async id => {
  if (await frame.locator('#floater-files').isVisible()) await frame.locator('#floater-files').click();
  await lab.openApp(id, /s-stockage\//, frame);
  let app = null;
  for (let i = 0; i < 60 && !app; i++) {
    const found = probeFrames().filter(f => f !== current);
    app = found.length ? found.at(-1) : null;
    if (!app) await page.waitForTimeout(250);
  }
  await waitFor(`le contexte de ${id}`, async () => (await probe(app)).contextes.length >= 1);
  current = app;
  return app;
};
// Deux espaces disent la même chose : les mêmes clés, les mêmes valeurs, dans n'importe quel ordre.
const sameSpace = (actual, expected) => Boolean(actual) && JSON.stringify(Object.entries(actual).sort()) === JSON.stringify(Object.entries(expected).sort());
// ---------- 1. le départ ----------
let app = await openProbe('sonde-s');
let seen = await probe(app);
say('au départ :', seen);
check('le sous-cadre à origine opaque n\'a aucun stockage à lui (localStorage refusé)', seen.navigateur === 'refusé', seen.navigateur);
check('le contexte rend un espace vide, un objet ordinaire', seen.contextes.length === 1 && seen.contextes[0].stockage && Object.keys(seen.contextes[0].stockage).length === 0 && seen.contextes[0].proto === true, seen.contextes);
check('GFS n\'a rien gardé pour les apps, ni dans le navigateur ni dans le document', Object.keys(await kept()).length === 0 && (await choiceRows()).length === 0, await kept());
check('la table du rangement existe (l\'installation de l\'app l\'a créée), sans ligne de choix', await tableExists());

// ---------- 2. écrire, relire ----------
say('\n2. écrire, relire');
await write(app, 'pp_theme', 'dark'); // sans id : aucune réponse
await write(app, 'pp_page_zoom', '{"m1":120}', true);
await waitFor('la réponse', async () => (await probe(app)).reponses.length === 1);
seen = await probe(app);
await page.waitForTimeout(500);
seen = await probe(app);
check('un appel avec `id` reçoit { retenu: true } ; celui sans `id` n\'a reçu aucune réponse', seen.reponses.length === 1 && seen.reponses[0].kind === 'ecrire:pp_page_zoom' && seen.reponses[0].data.retenu === true && seen.erreurs.length === 0, seen);
let rows = await choiceRows();
say('dans le document :', rows);
check('une ligne `gfs-choix` à l\'adresse d\'Ana, pour la sonde S, avec les deux clés', rows.length === 1 && rows[0].user === ANA.Email && rows[0].app === 'sonde-s' && sameSpace(rows[0].values, { pp_theme: 'dark', pp_page_zoom: '{"m1":120}' }), rows);
check('le navigateur n\'a rien reçu', Object.keys(await kept()).length === 0, await kept());
const created = await otherRows(); // ce que la création de la table a rangé (le reste du rangement de GFS)
seen = await reloadApp(app);
check('le cadre de l\'app rechargé redemande son contexte et retrouve ses valeurs', sameSpace(seen.contextes[0].stockage, { pp_theme: 'dark', pp_page_zoom: '{"m1":120}' }), seen.contextes);
await reloadGfs();
app = await openProbe('sonde-s');
seen = await probe(app);
check('GFS rechargé, l\'app rouverte retrouve ses valeurs : c\'est le document qui les garde', sameSpace(seen.contextes[0].stockage, { pp_theme: 'dark', pp_page_zoom: '{"m1":120}' }), seen.contextes);
await write(app, 'pp_theme', 'light', true);
await waitFor('la réponse du changement', async () => (await probe(app)).reponses.length === 1);
rows = await choiceRows();
check('un choix changé met la même ligne à jour, sans en ajouter', rows.length === 1 && rows[0].values.pp_theme === 'light' && rows[0].values.pp_page_zoom === '{"m1":120}', rows);
check('aucune autre ligne du document n\'a bougé', JSON.stringify(await otherRows()) === JSON.stringify(created), { avant: created, apres: await otherRows() });

// ---------- 3. chaque app a son espace ----------
say('\n3. chaque app son espace');
const appT = await openProbe('sonde-t');
seen = await probe(appT);
check('la sonde T, sous un autre identifiant, ne voit rien de l\'espace de la sonde S', seen.contextes[0].stockage && Object.keys(seen.contextes[0].stockage).length === 0, seen.contextes);
await write(appT, 'pp_theme', 'light', true);
await write(appT, 'intrus', 'x', true, { app: 'sonde-s', id: 'sonde-s', espace: 'sonde-s', cle2: 'a' }); // un message qui prétend viser l'app S
await waitFor('les deux réponses de T', async () => (await probe(appT)).reponses.length === 2);
rows = await choiceRows();
say('dans le document :', rows);
check('T a sa ligne, même quand son message nomme l\'app S : la ligne de S n\'a pas bougé', rows.length === 2 && sameSpace(rows.find(row => row.app === 'sonde-t').values, { pp_theme: 'light', intrus: 'x' })
  && sameSpace(rows.find(row => row.app === 'sonde-s').values, { pp_theme: 'light', pp_page_zoom: '{"m1":120}' }), rows);
app = await openProbe('sonde-s');
seen = await probe(app);
check('la sonde S rouverte relit son propre espace, sans la clé « intrus »', sameSpace(seen.contextes[0].stockage, { pp_theme: 'light', pp_page_zoom: '{"m1":120}' }), seen.contextes);

// ---------- 4. retirer, refuser, quota ----------
say('\n4. retirer, refuser, quota');
await write(app, 'pp_theme', null, true);
await waitFor('la réponse du retrait', async () => (await probe(app)).reponses.length === 1);
seen = await probe(app);
rows = await choiceRows();
check('null retire la clé : { retenu: true } et la clé s\'en va de la ligne de S, pas celle de T', seen.reponses[0].data.retenu === true && sameSpace(rows.find(row => row.app === 'sonde-s').values, { pp_page_zoom: '{"m1":120}' })
  && rows.find(row => row.app === 'sonde-t').values.pp_theme === 'light', rows);
seen = await reloadApp(app);
check('l\'app rechargée ne la retrouve plus', sameSpace(seen.contextes[0].stockage, { pp_page_zoom: '{"m1":120}' }), seen.contextes);

const countBefore = JSON.stringify(await choiceRows());
await write(app, 'pas valable', 'v', true);
await write(app, 'k', 12, true);
await write(app, 'k2', undefined, true);
await write(app, 'x'.repeat(65), 'v', true);
await write(app, 'sans-id', { a: 1 }); // sans id : aucune réponse, mais une phrase en console
await waitFor('les quatre erreurs', async () => (await probe(app)).erreurs.length === 4);
seen = await probe(app);
check('une clé ou une valeur hors règle reçoit GFS_REFUSE (clé trop longue ou avec une espace, valeur numérique ou absente)', seen.erreurs.length === 4 && seen.erreurs.every(error => error.code === 'GFS_REFUSE'), seen.erreurs);
check('rien n\'a été écrit par ces refus', JSON.stringify(await choiceRows()) === countBefore, await choiceRows());
check('un refus sans `id` ne répond rien à l\'app, mais GFS le dit en console (avertissement, avec l\'app et le code)', warnings.filter(text => /sonde-s : stockage\.ecrire refusé \(GFS_REFUSE\)/.test(text)).length === 5, warnings.map(text => text.slice(0, 120)));

await writeBig(app, 'gros', QUOTA);
await waitFor('l\'erreur de quota', async () => (await probe(app)).erreurs.length === 5);
seen = await probe(app);
check('un espace qui dépasserait le mégaoctet est refusé (GFS_QUOTA) sans rien changer', seen.erreurs.at(-1).code === 'GFS_QUOTA' && JSON.stringify(await choiceRows()) === countBefore, { erreur: seen.erreurs.at(-1) });
const room = QUOTA - 'pp_page_zoom'.length - '{"m1":120}'.length - 'gros'.length;
await writeBig(app, 'gros', room);
await waitFor('la réponse pile au quota', async () => (await probe(app)).reponses.length === 1);
seen = await probe(app);
rows = await choiceRows();
check(`pile le quota (${QUOTA} caractères, clés comprises) passe : { retenu: true }, la ligne le porte`, seen.reponses.at(-1).data.retenu === true && rows.find(row => row.app === 'sonde-s').values.gros === `(${room} caractères)`, { reponse: seen.reponses.at(-1), rows });
await write(app, 'un', 'x', true);
await waitFor('le refus au-delà du quota', async () => (await probe(app)).erreurs.length === 6);
check('un caractère de plus est refusé', (await probe(app)).erreurs.at(-1).code === 'GFS_QUOTA' && !('un' in (await choiceRows()).find(row => row.app === 'sonde-s').values));
seen = await reloadApp(app);
check('le contexte rend la grosse valeur en entier', seen.contextes[0].longueurs.gros === room && seen.contextes[0].total === QUOTA, { gros: seen.contextes[0].longueurs.gros, total: seen.contextes[0].total });
await reloadGfs();
app = await openProbe('sonde-s');
seen = await probe(app);
check('GFS rechargé, la grosse valeur est relue du document en entier', seen.contextes[0].longueurs.gros === room && seen.contextes[0].total === QUOTA, { gros: seen.contextes[0].longueurs.gros });
await write(app, 'gros', null, true);
await waitFor('le retrait de la grosse valeur', async () => (await probe(app)).reponses.length === 1);
check('retirer la grosse valeur libère la place', !('gros' in (await choiceRows()).find(row => row.app === 'sonde-s').values));
await write(app, 'pp_page_zoom', null, true);
await waitFor('le retrait de la dernière clé', async () => (await probe(app)).reponses.length === 2);
rows = await choiceRows();
check('la dernière clé retirée emporte la ligne de S ; celle de T reste', rows.length === 1 && rows[0].app === 'sonde-t', rows);

// ---------- 5. chaque personne ses choix ----------
say('\n5. chaque personne ses choix');
await write(app, 'pp_theme', 'dark', true);
await waitFor('le choix d\'Ana', async () => (await probe(app)).reponses.length === 3);
const anaRows = JSON.stringify(await choiceRows());
await lab.setUser(BEA);
await reloadGfs();
app = await openProbe('sonde-s');
seen = await probe(app);
check('Bea ne lit pas les choix d\'Ana : son contexte est vide', Object.keys(seen.contextes[0].stockage).length === 0, seen.contextes);
await write(app, 'pp_theme', 'light', true);
await waitFor('le choix de Bea', async () => (await probe(app)).reponses.length === 1);
rows = await choiceRows();
check('Bea écrit sa ligne ; celles d\'Ana n\'ont pas bougé', rows.length === 3 && rows.filter(row => row.user === BEA.Email).length === 1 && JSON.stringify(rows.filter(row => row.user === ANA.Email)) === anaRows
  && rows.find(row => row.user === BEA.Email).values.pp_theme === 'light', rows);
await lab.setUser(null);
await reloadGfs();
app = await openProbe('sonde-s');
seen = await probe(app);
check('une personne sans adresse ne lit les choix de personne', Object.keys(seen.contextes[0].stockage).length === 0, seen.contextes);
const rowsBefore = JSON.stringify(await choiceRows());
await write(app, 'pp_theme', 'dark', true);
await waitFor('la réponse sans adresse', async () => (await probe(app)).reponses.length === 1);
seen = await probe(app);
check('et ce qu\'elle choisit ne vaut que pour la page : { retenu: false }, aucune ligne écrite', seen.reponses[0].data.retenu === false && JSON.stringify(await choiceRows()) === rowsBefore, seen.reponses);
await lab.setUser(ANA);
await reloadGfs();
app = await openProbe('sonde-s');
seen = await probe(app);
check('Ana revenue retrouve les siens', sameSpace(seen.contextes[0].stockage, { pp_theme: 'dark' }), seen.contextes);

// ---------- 6. ce que le navigateur gardait avant ----------
say('\n6. ce que le navigateur gardait avant');
await lab.setUser(BEA);
await frame.evaluate(() => { localStorage.setItem('gfs.stockage.sonde-s.ancien', 'du navigateur'); localStorage.setItem('gfs.stockage.sonde-t.ancien', 'du navigateur'); });
await reloadGfs();
app = await openProbe('sonde-s');
seen = await probe(app);
check('Bea, qui a une ligne pour S : la ligne passe devant le navigateur (« ancien » n\'est pas dans son contexte)', sameSpace(seen.contextes[0].stockage, { pp_theme: 'light' }), seen.contextes);
const appT2 = await openProbe('sonde-t');
seen = await probe(appT2);
check('pour T, qu\'elle n\'a jamais écrite, le navigateur sert de départ : « ancien » est là', sameSpace(seen.contextes[0].stockage, { ancien: 'du navigateur' }), seen.contextes);
await write(appT2, 'pp_theme', 'dark', true);
await waitFor('l\'écriture de T par Bea', async () => (await probe(appT2)).reponses.length === 1);
rows = await choiceRows();
check('la première écriture copie « ancien » dans la ligne de Bea, avec le nouveau choix', sameSpace(rows.find(row => row.user === BEA.Email && row.app === 'sonde-t').values, { ancien: 'du navigateur', pp_theme: 'dark' }), rows);
check('le navigateur n\'est ni vidé ni réécrit', JSON.stringify(await kept()) === JSON.stringify({ 'gfs.stockage.sonde-s.ancien': 'du navigateur', 'gfs.stockage.sonde-t.ancien': 'du navigateur' }), await kept());

const unexpected = warnings.filter(text => !/stockage\.ecrire refusé/.test(text));
check('aucun autre avertissement de GFS pendant la passe', unexpected.length === 0, unexpected.map(text => text.slice(0, 120)));
await lab.browser.close();
