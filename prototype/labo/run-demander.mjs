// Demander à une autre app d'écrire chez elle (contrats 5.4, point 30 ; décision du porteur du 23/12 : « Calendar+ crée l'événement »), dans un VRAI Grist (grist-static), à 700 × 400. La sonde D
// (`labo/sondes/zd-demande-ecriture/`, ce que fera Board+) demande à la sonde O (`labo/sondes/zo-recoit-demande/`, ce que fera Calendar+) de créer des événements, par le VRAI client du kit
// (`GfsLink.demander` et `GfsLink.onDemande`, le sous-module `prototype/kit`). GFS démarre la sonde O dans un SECOND cadre caché, qui ne lit que `contexte` et `stockage`, et la laisse écrire chez
// elle, par son propre manifeste. Il lui faut le kit à 0.53.0 (`GfsLink.demander`). LAB_LANG=fr|en, LAB_SCHEME=light|dark. (Le vrai serveur Grist, `vrai-serveur.sh`, n'est pas nécessaire ici : l'appel n'écrit que dans le document.)
//   1. Ce que le kit et GFS refusent avant de démarrer : une forme hors contrat (kit), une app inconnue, une app qui se demande à elle-même, une app que l'app n'a pas déclarée, une app qui n'accepte
//      pas l'action : rien n'a démarré.
//   2. La sonde O veut créer sa table : la fenêtre de question (« Refuser » : `GFS_ANNULE`, rien de créé ; « Créer » : les événements sont écrits).
//   3. Des événements ordinaires : la demande arrive à la sonde O sans rien de plus que ce que la sonde D a écrit, son cadre est caché, les lignes sont dans SA table, la réponse dit chacune.
//   4. Des refus par événement (accès, agenda absent) et un silence : chacun a son code, ce qui est écrit l'est ; une erreur de toute la demande garde son code ; l'appel suivant réussit.
//   5. Deux demandes d'un coup : une à la fois, dans l'ordre d'arrivée ; la phrase de GFS dit ce qui se passe.
//   6. L'app qui demande n'est plus l'app active : le cadre caché est détruit aussitôt.
//   7. Après 30 s sans demande, le cadre caché est détruit ; une demande suivante le redémarre.
import { startLab } from './lab-setup.mjs';
import { say, check, probeDeclares } from './lab-common.mjs';
import { collectWarnings } from './lab-gestes.mjs';
import { createI18n } from '../js/i18n/i18n.js';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const run = `demander-${lang}-${scheme}`;
const D = /zd-demande-ecriture\//;
const O = /zo-recoit-demande\//;
const TABLE = 'SondeO_Events';
const ALWAYS = [probeDeclares('sonde-zd', { permanente: true }), probeDeclares('sonde-zo', { permanente: true }), probeDeclares('sonde-a', { permanente: true })];
const lab = await startLab({ lang, colorScheme: scheme, probes: ['zd', 'zo', 'a', 'b'], patches: ALWAYS });
await lab.fitPanel(undefined, 700, 400);
const { page } = lab;
const frame = lab.frame;
const warnings = collectWarnings(page, text => text.startsWith('GFS') || text.startsWith('[GfsLink]'));

const frameOf = re => page.frames().find(each => re.test(each.url()) && !each.isDetached());
const count = re => page.frames().filter(each => re.test(each.url()) && !each.isDetached()).length;
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sondeO = () => frameOf(O).evaluate(() => JSON.parse(document.body.dataset.sonde));
const sondeD = () => frameOf(D).evaluate(() => JSON.parse(document.body.dataset.sonde));
const demander = (demande, label) => frameOf(D).evaluate(([request, name]) => window.sondeD.demander(request, name), [demande, label]);
const asked = (events, over = {}) => ({ app: 'sonde-zo', action: 'evenement.creer', valeurs: { evenements: events }, ...over });
const day = (titre, over = {}) => ({ titre, debut: '2026-12-24', ...over });
// Ce que le document retient d'une table : ses lignes (numéro et colonnes), ou null quand elle n'existe pas.
const table = name => frame.evaluate(async tableId => {
  if (!(await grist.docApi.listTables()).includes(tableId)) return null;
  const data = await grist.docApi.fetchTable(tableId);
  const columns = Object.keys(data).filter(each => each !== 'id' && !each.startsWith('manualSort'));
  return data.id.map((id, i) => ({ id, ...Object.fromEntries(columns.map(each => [each, data[each][i]])) }));
}, name);
const titles = async () => ((await table(TABLE)) || []).map(each => each.Titre);
const waitFor = async (label, probe, tries = 120) => {
  for (let i = 0; i < tries; i++) {
    if (await probe().catch(() => false)) return true;
    await page.waitForTimeout(250);
  }
  return false;
};
const APP_O = lang === 'fr' ? 'Sonde O' : 'Probe O';
const APP_D = lang === 'fr' ? 'Sonde D' : 'Probe D';

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 0. la sonde D ouverte ===');
await lab.openApp('sonde-zd', D);
await lab.settle();
check('la sonde D est ouverte dans son cadre isolé et a reçu son contexte', await waitFor('le contexte', async () => (await sondeD()).contexte === true));
check('la sonde O n\'est pas ouverte : aucun cadre de la sonde O', count(O) === 0);
check('la table de la sonde O n\'existe pas encore', (await table(TABLE)) === null);

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 1. ce que le kit et GFS refusent avant de démarrer ===');
const refused = async (label, demande, code, pattern = /./) => {
  const answer = await demander(demande, label);
  check(label, answer.ok === false && answer.code === code && pattern.test(answer.message), answer);
};
await refused('une action hors liste : refusée par le kit, rien n\'est parti', asked([day('X')], { action: 'evenement.supprimer' }), 'GFS_REFUSE', /demander/);
await refused('une date qui n\'existe pas (2026-13-01) : refusée par le kit', asked([day('X', { debut: '2026-13-01' })]), 'GFS_REFUSE', /demander/);
await refused('une fin avant le début : refusée par le kit', asked([day('X', { debut: '2026-12-24', fin: '2026-12-23' })]), 'GFS_REFUSE', /demander/);
await refused('une clé inconnue dans un événement : refusée par le kit', asked([day('X', { couleur: 'rouge' })]), 'GFS_REFUSE', /demander/);
await refused('une app que GFS ne connaît pas : introuvable', asked([day('X')], { app: 'sonde-nulle-part' }), 'GFS_INTROUVABLE');
await refused('une app qui se demande une action à elle-même : refusée', asked([day('X')], { app: 'sonde-zd' }), 'GFS_REFUSE', /elle-même/);
await refused('une app que la sonde D n\'a pas déclarée : refusée', asked([day('X')], { app: 'sonde-b' }), 'GFS_REFUSE', /actions\.demander/);
await refused('une app qui n\'accepte pas l\'action : refusée', asked([day('X')], { app: 'sonde-a' }), 'GFS_REFUSE', /sonde-a.*actions\.accepte/);
await page.waitForTimeout(500);
check('rien n\'a démarré : aucun cadre de la sonde O, aucune table créée', count(O) === 0 && (await table(TABLE)) === null, { cadres: count(O) });
const seenD = await sondeD();
check('les huit refus sont dans la liste des réponses de la sonde D, aucun n\'est « ok »', seenD.resultats.length === 8 && seenD.resultats.every(each => each.ok === false), seenD.resultats.length);

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 2. la sonde O veut créer sa table : la fenêtre de question ===');
const refusing = demander(asked([day('Réunion A')]), 'table-non');
await frame.locator('[data-fk="ask-no"]').waitFor({ timeout: 30000 });
const text = await frame.locator('.ask').innerText();
check('la fenêtre nomme l\'app qui reçoit, l\'app qui demande, ce qui est demandé et la table', text.includes(APP_O) && text.includes(APP_D) && text.includes(t('dem.what.evenement.creer', { n: 1 })) && /SondeO_Events/.test(text), text);
check('l\'app qui reçoit est dans un cadre caché pendant la question', await (await frameOf(O).frameElement()).evaluate(element => getComputedStyle(element).visibility === 'hidden'));
await lab.shotPanel(run, '2-question', frame);
await frame.locator('[data-fk="ask-no"]').click();
const no = await refusing;
check('« Refuser » : GFS_ANNULE, avec la phrase de GFS', no.ok === false && no.code === 'GFS_ANNULE' && no.message === t('dem.err.declined'), no);
check('aucune table créée, aucune ligne écrite', (await table(TABLE)) === null);
const agreeing = demander(asked([day('Réunion A'), day('Réunion B', { debut: '2026-12-25', fin: '2026-12-26' })]), 'table-oui');
await frame.locator('[data-fk="ask-yes"]').waitFor({ timeout: 30000 });
await frame.locator('[data-fk="ask-yes"]').click();
const yes = await agreeing;
check('« Créer » : les deux événements sont rendus créés, aucun refus', yes.ok && yes.crees.length === 2 && yes.refuses.length === 0 && sameJson(yes.crees.map(each => each.index), [0, 1]), yes);
check('la table existe et porte les deux événements, dans l\'ordre', sameJson(await titles(), ['Réunion A', 'Réunion B']), await table(TABLE));

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 3. des événements ordinaires ===');
const before = (await table(TABLE)).length;
const sent = [
  { titre: 'Atelier', debut: '2026-12-02T09:00', fin: '2026-12-02T10:30', agenda: 'Équipe', lieu: 'Salle 3', note: 'Apporter le plan' },
  { titre: 'Congés', debut: '2026-12-28', fin: '2026-12-31' },
  { titre: 'Point', debut: '2026-12-03T14:00' },
];
const ok = await demander(asked(sent), 'ordinaires');
const seen = await sondeO();
const last = seen.demandes[seen.demandes.length - 1];
check('les trois événements sont créés, dans l\'ordre, chacun avec son numéro de ligne', ok.ok && ok.crees.length === 3 && sameJson(ok.crees.map(each => each.index), [0, 1, 2]) && ok.refuses.length === 0, ok);
check('l\'agenda demandé est rendu, et celui par défaut quand la demande n\'en donne pas', ok.crees[0].agenda === 'Équipe' && ok.crees[1].agenda === 'Principal', ok.crees);
check('la sonde O a reçu la demande de la sonde D : `de`, `action` et `valeurs`, rien de plus', sameJson(Object.keys(last).sort(), ['action', 'de', 'valeurs']) && last.de.app === 'sonde-zd' && last.action === 'evenement.creer', last);
check('les événements arrivent tels que la sonde D les a écrits (GFS n\'y a rien changé)', sameJson(last.valeurs, { evenements: sent }), last.valeurs);
const rows = await table(TABLE);
check('trois lignes de plus dans SA table, avec ce qui a été demandé', rows.length === before + 3 && rows[before].Titre === 'Atelier' && rows[before].Debut === '2026-12-02T09:00' && rows[before].Lieu === 'Salle 3'
  && rows[before].Note === 'Apporter le plan' && rows[before + 1].Fin === '2026-12-31' && rows[before + 1].Agenda === 'Principal', rows.slice(before));
check('les numéros rendus sont ceux des lignes écrites', sameJson(ok.crees.map(each => Number(each.id)), rows.slice(before).map(each => each.id)), { rendus: ok.crees, lignes: rows.slice(before).map(each => each.id) });
check('GFS lui a donné son contexte', seen.contexte === true);
check('elle n\'a pas le droit de choisir, ranger ni ouvrir : GFS_INCONNU', sameJson(seen.refus, { choisir: 'GFS_INCONNU', ranger: 'GFS_INCONNU', ouvrir: 'GFS_INCONNU' }), seen.refus);
const hidden = await (await frameOf(O).frameElement()).evaluate(element => ({ visibility: getComputedStyle(element).visibility, behind: element.classList.contains('app-frame--behind') }));
check('son cadre est caché (visibility: hidden, derrière) ; celui de la sonde D reste visible', hidden.visibility === 'hidden' && hidden.behind
  && await (await frameOf(D).frameElement()).evaluate(element => getComputedStyle(element).visibility === 'visible'), hidden);
check('un seul cadre de la sonde O pour toutes les demandes (elle est restée en place)', count(O) === 1);

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 4. des refus par événement, un silence, une erreur ===');
const start = (await table(TABLE)).length;
const mixed = await demander(asked([day('Bon'), day('Un [interdit]'), day('Agenda absent', { agenda: 'Inconnu' }), day('Ce [silence] est muet'), day('Bon aussi')]), 'mixte');
check('deux créés (0 et 4), trois refusés (1, 2, 3) : chaque événement est dans une liste', mixed.ok && sameJson(mixed.crees.map(each => each.index), [0, 4]) && sameJson(mixed.refuses.map(each => each.index), [1, 2, 3]), mixed);
const byIndex = Object.fromEntries((mixed.refuses || []).map(each => [each.index, each]));
check('le refus d\'accès garde son code et sa raison', byIndex[1] && byIndex[1].code === 'GFS_ACCES' && /lecture seule/.test(byIndex[1].raison), byIndex[1]);
check('l\'agenda absent : GFS_INTROUVABLE', byIndex[2] && byIndex[2].code === 'GFS_INTROUVABLE' && /Inconnu/.test(byIndex[2].raison), byIndex[2]);
check('l\'événement dont l\'app n\'a rien dit est compté refusé par GFS (GFS_ECHEC, la phrase de GFS)', byIndex[3] && byIndex[3].code === 'GFS_ECHEC' && byIndex[3].raison === t('dem.err.unanswered', { app: APP_O }), byIndex[3]);
check('seules les deux lignes créées sont dans la table', (await table(TABLE)).length === start + 2 && sameJson((await titles()).slice(start), ['Bon', 'Bon aussi']), (await titles()).slice(start));
const failed = await demander(asked([day('Un [erreur]')]), 'erreur');
check('une erreur de toute la demande garde son code et son texte', failed.ok === false && failed.code === 'GFS_ECHEC' && /ne peut pas être traitée/.test(failed.message), failed);
const next = await demander(asked([day('Après l\'erreur')]), 'suite');
check('l\'appel suivant réussit (la file n\'est pas bloquée)', next.ok && next.crees.length === 1, next);

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 5. deux demandes d\'un coup : une à la fois ===');
const known = (await sondeO()).demandes.length;
// Les phrases d'état que GFS dit pendant les deux demandes, dans l'ordre (la phrase s'efface quand ce qu'elle annonçait est fini).
await frame.evaluate(() => {
  window.__phrases = [];
  const status = document.getElementById('status');
  new MutationObserver(() => { if (!status.hidden && status.textContent) window.__phrases.push(status.textContent); }).observe(status, { childList: true, characterData: true, subtree: true, attributes: true });
});
check('l\'app est sous les yeux de la personne (la phrase d\'état de l\'app ne se cache que sous l\'explorateur)', await frame.locator('#floater-files').isVisible());
const started = Date.now();
const first = demander(asked([day('Premier [attend]')]), 'file-1');
const second = demander(asked([day('Second [attend]'), day('Second bis')]), 'file-2');
const [one, two] = await Promise.all([first, second]);
const phrases = await frame.evaluate(() => window.__phrases);
const wanted = [t('dem.status', { app: APP_O, name: t('dem.what.evenement.creer', { n: 1 }) }), t('dem.status', { app: APP_O, name: t('dem.what.evenement.creer', { n: 2 }) })];
check('la phrase de GFS dit l\'app et ce qu\'elle fait, pour chaque demande, dans l\'ordre', wanted.every(each => phrases.includes(each)) && phrases.indexOf(wanted[0]) < phrases.indexOf(wanted[1]), { phrases, wanted });
const took = Date.now() - started;
const demandes = (await sondeO()).demandes.slice(known);
check('les deux réussissent, dans l\'ordre d\'arrivée', one.ok && two.ok && sameJson(demandes.map(each => each.valeurs.evenements.map(event => event.titre)), [['Premier [attend]'], ['Second [attend]', 'Second bis']]), { one, two });
check(`une à la fois : la seconde attend la fin de la première (≥ 4 s, mesuré ${took} ms)`, took >= 3900, took);
await lab.shotPanel(run, '5-apres', frame);

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 6. l\'app qui demande n\'est plus l\'app active ===');
check('avant : la sonde O est encore en place (30 s)', count(O) === 1);
await lab.openApp('sonde-a', /a-self\//);
await page.waitForTimeout(800);
check('le cadre caché de la sonde O est détruit aussitôt', count(O) === 0 && count(D) === 0, { o: count(O), d: count(D) });

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 7. 30 s sans demande : le cadre caché est détruit ; la demande suivante le redémarre ===');
// La sonde A, qui n'a pas le kit, ne répond pas à « fermez-vous » : GFS le dit après 8 s et laisse choisir ; la personne ferme quand même.
const reopening = lab.openApp('sonde-zd', D);
await frame.locator('.ask [data-fk="ask-yes"]').click({ timeout: 25000 }).catch(() => {});
await reopening;
check('la sonde D est rouverte et a son contexte', await waitFor('le contexte', async () => (await sondeD()).contexte === true));
const firstAgain = await demander(asked([day('Avant le silence')]), 'avant');
check('une demande, la sonde O est en place', firstAgain.ok && count(O) === 1, firstAgain);
await page.waitForTimeout(15000);
check('après 15 s, elle est toujours en place', count(O) === 1);
await page.waitForTimeout(17000);
check('après 32 s sans demande, son cadre est détruit', count(O) === 0);
const again = await demander(asked([day('Après le silence')]), 'apres');
check('la demande suivante la redémarre et réussit', again.ok && again.crees.length === 1 && count(O) === 1, again);
check('toutes les lignes sont dans la table, rien d\'autre n\'a été écrit chez la sonde D', (await titles()).includes('Après le silence') && (await table('SondeD_Events')) === null);

// Ce que le kit dit en avertissement quand la sonde O échoue ou que la personne refuse les tables : ce sont les cas que le labo joue.
const allowed = /écriture demandée par GFS en échec|GristDocAPI\.applyUserActions refusé \(GFS_ANNULE\)/;
check('GFS n\'a écrit que ce qu\'il fallait : aucun avertissement inattendu dans la console', warnings.every(each => allowed.test(each)), warnings.filter(each => !allowed.test(each)));
await lab.shotPanel(run, '7-fin', frame);
await lab.browser.close();
