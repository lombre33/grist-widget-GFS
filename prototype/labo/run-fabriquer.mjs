// Fabriquer un fichier pour une autre app (contrats 5.4, point 20 ; décision du porteur du 04/12), joué dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`) : la sonde Q
// (`labo/sondes/zq-demande-fichier/`, ce que fera Calendrier+) demande un PNG ou un PDF à la sonde W (`labo/sondes/zw-fabrique-fichier/`, ce que fera Publipostage+) par le VRAI client
// du kit (`GfsLink.fabriquer` et `GfsLink.onFabriquer`, le sous-module `prototype/kit`). GFS démarre la sonde W dans un SECOND cadre caché, qui ne lit que `contexte` et `stockage`.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-fabriquer.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. Un PNG : le fichier rendu est un vrai PNG (premiers octets), un File nommé et typé par GFS ; la demande reçue par la sonde W ne porte aucune donnée ; son cadre est caché ; elle lit
//      elle-même les lignes ; ce qu'elle n'a pas le droit de faire (choisir, ranger, ouvrir) lui est refusé (`GFS_INCONNU`).
//   2. Un PDF, puis un nom donné : le même cadre sert (la sonde W reste en place), le nom est nettoyé et prend la terminaison du format.
//   3. Ce que GFS refuse avant de démarrer : une app qui ne déclare pas `fabrique`, une app inconnue, une app qui se demande à elle-même, une table de GFS, une période à l'envers.
//   4. Ce que la sonde W répond de travers : une erreur qui garde son code (`GFS_INTROUVABLE`), un fichier qui n'est pas du format (`GFS_ECHEC`) ; l'appel suivant réussit.
//   5. La sonde W crée une table : la fenêtre de question s'ouvre (« Refuser » : `GFS_ANNULE` et rien de créé ; « Créer » : le fichier est rendu) ; un second lot de la même fabrication ne
//      repose pas la question.
//   6. Deux demandes d'un coup : une à la fois, dans l'ordre d'arrivée.
//   7. L'app qui demande n'est plus l'app active : le cadre caché est détruit aussitôt.
//   8. Après 30 s sans demande, le cadre caché est détruit ; une demande suivante le redémarre.
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check, probeDeclares } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, settle, closeModules } from './lab-pdf.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const GFS_URL = `http://127.0.0.1:${PAGE_PORT}/prototype/index.html`;
const BASE = `http://127.0.0.1:${PAGE_PORT}/prototype/labo/sondes/`;
const Q_URL = `${BASE}zq-demande-fichier/`;
const W_URL = `${BASE}zw-fabrique-fichier/`;
const ALWAYS = [probeDeclares('sonde-zq', { permanente: true }), probeDeclares('sonde-zw', { permanente: true }), probeDeclares('sonde-a', { permanente: true })];
const PNG_HEAD = '89504e470d0a1a0a';
const PDF_HEAD = '255044462d';

const framesOf = (page, url) => page.frames().filter(frame => frame.url().startsWith(url) && !frame.isDetached());
const frameOf = (page, url) => framesOf(page, url)[0];
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const asked = (over = {}) => ({ app: 'sonde-zw', modele: 'agenda', format: 'png', table: 'Clients', lignes: [1, 2], ...over });
const fabriquer = (page, demande, label) => frameOf(page, Q_URL).evaluate(([request, name]) => window.sondeQ.fabriquer(request, name), [demande, label]);
const seenW = page => frameOf(page, W_URL).evaluate(() => JSON.parse(document.body.dataset.sonde));
const apply = (page, docId, actions) => page.evaluate(async ([id, body]) => (await fetch(`/api/docs/${id}/apply`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, body: JSON.stringify(body) })).json(), [docId, actions]);

// Ouvre une sonde par la fenêtre « Apps » (comme la personne) ; vrai quand son cadre est là et qu'elle a reçu son contexte.
async function openProbe({ page, frame }, id, url, { withContext = true, stuck = false } = {}) {
  if (await frame.locator('#floater-files').isVisible()) await frame.locator('#floater-files').click(); // une app est ouverte : l'explorateur revient par-dessus, où est la barre
  await closeModules(page, frame).catch(() => {});
  await frame.locator('.tb', { hasText: t('gfs.apps') }).first().click();
  await frame.locator('.mod').waitFor();
  await frame.locator(`[data-open="${id}"]`).click();
  // La sonde A (un essai de politique, sans le kit) ne répond pas à « fermez-vous » : GFS le dit après 8 s et laisse choisir ; la personne ferme quand même.
  if (stuck) await frame.locator('.ask [data-fk="ask-yes"]').click({ timeout: 20000 });
  await closeModules(page, frame).catch(() => {});
  for (let i = 0; i < 60; i++) {
    const found = frameOf(page, url);
    if (found && (!withContext || await found.evaluate(() => JSON.parse(document.body.dataset.sonde || '{}').contexte === true).catch(() => false))) return true;
    await page.waitForTimeout(250);
  }
  return false;
}

async function setup(run) {
  const { page, docId, rest } = run;
  say('--- 0. la sonde Q ouverte, un document avec des lignes ---');
  const column = (await rest.columns('Clients')).find(each => each.type === 'Text').id; // « Nom » ou « Name » selon la langue du document
  await apply(page, docId, [['BulkAddRecord', 'Clients', [null, null], { [column]: ['Martin', 'Durand'] }]]);
  check('le document a trois lignes', (await rest.rows('Clients')).length === 3, await rest.rows('Clients'));
  check('la sonde Q est ouverte dans son cadre isolé et a reçu son contexte', await openProbe(run, 'sonde-zq', Q_URL));
  await closeModules(page, run.frame).catch(() => {});
  await settle(page, run.frame);
  check('la sonde W n\'est pas ouverte : aucun cadre de la sonde W', framesOf(page, W_URL).length === 0);
}

async function playPng(run) {
  const { page } = run;
  say('--- 1. un PNG, rendu par la sonde W dans son cadre caché ---');
  const periode = { du: '2026-12-01', au: '2026-12-31', libelle: 'Décembre 2026' };
  const answer = await fabriquer(page, asked({ periode }), 'png');
  check('la réponse : un File PNG de GFS, typé image/png, nommé d\'après la période', answer.ok && answer.estUnFile && answer.type === 'png' && answer.mime === 'image/png' && answer.nom === 'Décembre 2026.png' && answer.nomDuFichier === 'Décembre 2026.png', answer);
  check('ses premiers octets sont ceux d\'un PNG', answer.entete === PNG_HEAD && answer.taille > 100, answer);
  check('le fichier que le modèle a servi est rendu (app, id, type)', sameJson(answer.modele, { app: 'sonde-zw', id: '7', type: 'document' }), answer.modele);
  const seen = await seenW(page);
  check('la sonde W a reçu la demande de la sonde Q, sans aucune donnée (ni lignes de la table, ni fichier)', seen.demandes.length === 1 && sameJson(Object.keys(seen.demandes[0]).sort(), ['de', 'format', 'lignes', 'modele', 'periode', 'table']) && seen.demandes[0].de.app === 'sonde-zq', seen.demandes);
  check('elle a lu elle-même les lignes 1 et 2 dans Grist, avec son manifeste', seen.lu && sameJson(seen.lu.lignes, [1, 2]) && seen.lu.table === 'Clients', seen.lu);
  check('GFS lui a donné son contexte', seen.contexte === true);
  check('elle n\'a pas le droit de choisir, ranger ni ouvrir : GFS_INCONNU', sameJson(seen.refus, { choisir: 'GFS_INCONNU', ranger: 'GFS_INCONNU', ouvrir: 'GFS_INCONNU' }), seen.refus);
  const hidden = await (await frameOf(page, W_URL).frameElement()).evaluate(element => ({ visibility: getComputedStyle(element).visibility, behind: element.classList.contains('app-frame--behind') }));
  check('son cadre est caché (visibility: hidden, derrière) ; celui de la sonde Q reste visible', hidden.visibility === 'hidden' && hidden.behind
    && await (await frameOf(page, Q_URL).frameElement()).evaluate(element => getComputedStyle(element).visibility === 'visible'), hidden);
}

async function playPdfAndName(run) {
  const { page } = run;
  say('--- 2. un PDF, puis un nom donné : le même cadre sert ---');
  const pdf = await fabriquer(page, asked({ format: 'pdf', modele: 'programme', nom: 'Programme de décembre' }), 'pdf');
  check('un PDF : premiers octets %PDF-, type application/pdf, nom donné + terminaison', pdf.ok && pdf.entete.startsWith(PDF_HEAD) && pdf.mime === 'application/pdf' && pdf.nom === 'Programme de décembre.pdf' && pdf.type === 'pdf', pdf);
  const cleaned = await fabriquer(page, asked({ nom: 'a/b\\c.PNG' }), 'nom');
  check('un nom à barres est nettoyé, et sa terminaison n\'est pas doublée', cleaned.ok && cleaned.nom === 'a b c.png', cleaned);
  check('un seul cadre de la sonde W pour les trois fabrications (elle est restée en place)', framesOf(page, W_URL).length === 1 && (await seenW(page)).demandes.length === 3, (await seenW(page)).demandes.length);
}

async function playRefusals(run) {
  const { page } = run;
  say('--- 3. ce que GFS refuse avant de démarrer ---');
  const before = (await seenW(page)).demandes.length;
  const refused = async (label, demande, code, pattern = /./) => {
    const answer = await fabriquer(page, demande, label);
    check(label, answer.ok === false && answer.code === code && pattern.test(answer.message), answer);
  };
  await refused('une app qui ne déclare pas `fabrique` : refusée', asked({ app: 'sonde-a' }), 'GFS_REFUSE', /sonde-a/);
  await refused('une app que GFS ne connaît pas : introuvable', asked({ app: 'sonde-nulle-part' }), 'GFS_INTROUVABLE');
  await refused('une app qui se demande un fichier à elle-même : refusée', asked({ app: 'sonde-zq' }), 'GFS_REFUSE');
  await refused('une table de GFS : accès refusé', asked({ table: 'GFS_Files' }), 'GFS_ACCES');
  await refused('une période à l\'envers : refusée', asked({ periode: { du: '2026-12-31', au: '2026-12-01', libelle: 'Envers' } }), 'GFS_REFUSE', /periode/);
  check('rien n\'a été demandé à la sonde W', (await seenW(page)).demandes.length === before);
}

async function playBadAnswers(run) {
  const { page } = run;
  say('--- 4. ce que la sonde W répond de travers ---');
  const refus = await fabriquer(page, asked({ modele: 'refus' }), 'refus');
  check('une erreur de la sonde W garde son code : GFS_INTROUVABLE', refus.ok === false && refus.code === 'GFS_INTROUVABLE' && /refus/.test(refus.message), refus);
  const bad = await fabriquer(page, asked({ modele: 'mauvais' }), 'mauvais');
  check('un fichier qui n\'est pas un PNG : GFS_ECHEC, avec les mots de GFS', bad.ok === false && bad.code === 'GFS_ECHEC' && /(Sonde|Probe) W/.test(bad.message), bad);
  const next = await fabriquer(page, asked({ lignes: [3] }), 'suite');
  check('l\'appel suivant réussit (la file n\'est pas bloquée)', next.ok && next.entete === PNG_HEAD, next);
}

async function playQuestion(run) {
  const { page, frame, rest } = run;
  say('--- 5. la sonde W veut créer une table : la fenêtre de question ---');
  const refusing = fabriquer(page, asked({ modele: 'table' }), 'table-non');
  await frame.locator('[data-fk="ask-no"]').waitFor({ timeout: 30000 });
  const text = await frame.locator('.ask').innerText();
  check('la fenêtre nomme l\'app qui fabrique, l\'app qui demande et la table', /(Sonde|Probe) W/.test(text) && /(Sonde|Probe) Q/.test(text) && /SondeW_Cache/.test(text), text);
  await frame.locator('[data-fk="ask-no"]').click();
  const no = await refusing;
  check('« Refuser » : GFS_ANNULE', no.ok === false && no.code === 'GFS_ANNULE', no);
  check('aucune table créée', !(await rest.tables()).includes('SondeW_Cache'), await rest.tables());
  const agreeing = fabriquer(page, asked({ modele: 'table' }), 'table-oui');
  await frame.locator('[data-fk="ask-yes"]').waitFor({ timeout: 30000 });
  await frame.locator('[data-fk="ask-yes"]').click();
  const yes = await agreeing;
  check('« Créer » : le fichier est rendu et la table existe', yes.ok && yes.entete === PNG_HEAD && (await rest.tables()).includes('SondeW_Cache'), { yes, tables: await rest.tables() });
  const twice = fabriquer(page, asked({ modele: 'deux' }), 'deux');
  await frame.locator('[data-fk="ask-yes"]').waitFor({ timeout: 30000 });
  await frame.locator('[data-fk="ask-yes"]').click();
  const both = await twice;
  check('deux lots de tables dans la même fabrication : la question n\'est posée qu\'une fois', both.ok && (await frame.locator('.ask').count()) === 0, both);
}

async function playQueue(run) {
  const { page } = run;
  say('--- 6. deux demandes d\'un coup : une à la fois ---');
  const before = (await seenW(page)).demandes.length;
  const started = Date.now();
  const [one, two] = await Promise.all([fabriquer(page, asked({ modele: 'attend' }), 'file-1'), fabriquer(page, asked({ modele: 'attend', lignes: [3] }), 'file-2')]);
  const took = Date.now() - started;
  const seen = await seenW(page);
  check('les deux réussissent, dans l\'ordre d\'arrivée', one.ok && two.ok && sameJson(seen.demandes.slice(before).map(each => each.lignes), [[1, 2], [3]]), { one, two });
  check(`une à la fois : la seconde attend la fin de la première (≥ 4 s, mesuré ${took} ms)`, took >= 3900, took);
}

async function playCallerLeaves(run) {
  const { page } = run;
  say('--- 7. l\'app qui demande n\'est plus l\'app active ---');
  check('avant : la sonde W est encore en place (30 s)', framesOf(page, W_URL).length === 1);
  check('une autre app est ouverte (la sonde Q est remplacée)', await openProbe(run, 'sonde-a', `${BASE}a-self/`, { withContext: false }));
  await page.waitForTimeout(800);
  check('le cadre caché de la sonde W est détruit aussitôt', framesOf(page, W_URL).length === 0 && framesOf(page, Q_URL).length === 0, { w: framesOf(page, W_URL).length, q: framesOf(page, Q_URL).length });
}

async function playIdle(run) {
  const { page } = run;
  say('--- 8. 30 s sans demande : le cadre caché est détruit ; la demande suivante le redémarre ---');
  check('la sonde Q est rouverte (la sonde A, qui ne répond pas, est fermée quand même)', await openProbe(run, 'sonde-zq', Q_URL, { stuck: true }));
  const first = await fabriquer(page, asked(), 'avant');
  check('une fabrication, la sonde W est en place', first.ok && framesOf(page, W_URL).length === 1);
  await page.waitForTimeout(15000);
  check('après 15 s, elle est toujours en place', framesOf(page, W_URL).length === 1);
  await page.waitForTimeout(17000);
  check('après 32 s sans demande, son cadre est détruit', framesOf(page, W_URL).length === 0);
  const again = await fabriquer(page, asked({ format: 'pdf' }), 'apres');
  check('la demande suivante la redémarre et réussit', again.ok && again.entete.startsWith(PDF_HEAD) && framesOf(page, W_URL).length === 1, again);
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  const run = await openGfs(context, { lang, probes: ['zq', 'zw', 'a'], patches: ALWAYS });
  check(`GFS est à 700 × 400 dans le vrai Grist (${lang}, ${scheme})`, Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  // Ce que GFS et le kit disent en avertissement quand la sonde W échoue ou que la personne refuse les tables : ce sont les cas que le labo joue.
  run.allow.push(/\[GfsLink\] fabrication demandée par GFS en échec/, /GristDocAPI\.applyUserActions refusé \(GFS_ANNULE\)/);
  await setup(run);
  await playPng(run);
  await playPdfAndName(run);
  await playRefusals(run);
  await playBadAnswers(run);
  await playQuestion(run);
  await playQueue(run);
  await playCallerLeaves(run);
  await playIdle(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement dans la console (GFS, les sondes), ni violation de politique', unexpected.length === 0, unexpected);
} finally {
  await browser.close();
  pages.close();
}
