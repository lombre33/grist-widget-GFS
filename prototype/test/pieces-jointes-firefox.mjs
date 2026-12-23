// La case des pièces jointes sous Firefox (demande du porteur du 04/11, lot 2 du poids ; cochée par défaut depuis le 25/11 ; règle du 03/11 : toute nouvelle interface ajoute ses mesures à
// test/interfaces-firefox.test.mjs). Depuis le 23/12 elle n'est plus dans le pied de l'explorateur (« + pièces jointes ») mais dans la fenêtre « Poids du document », qu'un clic sur le total ouvre
// (js/weight/weight-pj.js) : le pied tient sur une ligne. Les gestes se font à la vraie souris de Firefox, sur la page d'essai (test/pages/explorateur.js : le vrai explorateur, la vraie fenêtre et le vrai calcul
// des pièces jointes, sur une table `_grist_Attachments` de doublure, de la forme que `fetchTable` la rend : un PDF, trois photos dont l'une est là deux fois, une pièce supprimée). Ce que Grist rend vraiment se
// mesure dans un vrai Grist (labo/run-poids.mjs).
// À chaque largeur, en clair et en sombre, à 100 % et à 150 % : la case est cochée de départ, la table des pièces jointes se lit à l'ouverture de l'explorateur sans un clic, et rien ne se lit une fois
// la case décochée ; à la souris, dans la fenêtre, elle se décoche et se recoche, le total du pied (derrière la fenêtre) prend les pièces jointes qui ne sont pas des fichiers de l'explorateur (la copie d'un
// même fichier comptée une fois, la pièce supprimée non comptée), son infobulle dit d'où vient chaque part et la phrase sous la case dit ce que le total compte ; le pied n'a plus de case : ses arrêts de Tab
// sont le total (un bouton), « Liste », « Vignettes », « Ouvrir » et « Fermer » ; avec le PDF dans la liste, sa pièce n'est pas recomptée ; un refus de Grist décoche la case et la grise, la raison écrite
// dessous, et son clic ne coche rien ni ne relit ; le pied (total, boutons) ne se recouvre ni ne se coupe. Ce Firefox sans écran n'a pas le focus du système (`document.hasFocus()` est faux, `:focus` et
// `:focus-visible` ne s'appliquent jamais), n'active ni un bouton ni une case à Entrée ou Espace (les événements arrivent, aucun clic ne part : voir test/interfaces-firefox.test.mjs, conflictProblems) et sa
// touche Tab tourne en rond entre deux éléments après une réouverture de l'explorateur (mesuré le 04/11) : le trajet de Tab, l'anneau de focus et Espace sur la case se mesurent dans le labo, sous Chromium
// (labo/run-poids.mjs) ; ici, l'ordre des arrêts de Tab se lit dans le document.
import { createI18n } from '../js/i18n/i18n.js';
import { columnFaults, measureColumns } from '../labo/mesures-liste.mjs';
import { centerOfSelector, delay } from './corbeille-firefox.mjs';

// Les douze modèles de la page d'essai pèsent 18 971 940 octets ; sa table de pièces jointes compte 7 140 000 octets que nul fichier ne cite (le PDF de 640 000, trois photos de 2 000 000, 1 500 000 et 3 000 000
// octets : la copie de la deuxième et la pièce supprimée ne comptent pas). Avec le PDF dans la liste (sa ligne et sa pièce : 640 049 octets de plus), sa pièce n'est plus « autre » : 6 500 000 octets.
const TEXTS = {
  fr: { base: '18,1 Mo', other: '6,8 Mo', all: '24,9 Mo', pdfBase: '18,7 Mo', pdfOther: '6,2 Mo' },
  en: { base: '18.1 MB', other: '6.8 MB', all: '24.9 MB', pdfBase: '18.7 MB', pdfOther: '6.2 MB' },
};
const REASON = 'accès refusé';
const BOX = '.wd-pj input';
const TOTAL_BUTTON = '.ex-total';
const CLOSE = '[data-fk="weight-close"]';

// Les arrêts de Tab du pied de fenêtre, dans l'ordre du document : le total (« total », un bouton depuis le lot 4), « Liste » et « Vignettes » (leur nom accessible : ils n'ont qu'une icône), puis « Ouvrir » et
// « Fermer » (un élément qu'un tabindex négatif ou `disabled` retire de la tabulation n'y est pas). Une case à cocher s'y lirait « case » : le pied n'en a plus.
function tabStops() {
  return [...document.querySelectorAll('.ex-foot button, .ex-foot input')].filter(element => element.tabIndex >= 0 && !element.disabled && !element.closest('[inert], [hidden]'))
    .map(element => (element.matches('input') ? 'case' : (element.matches('.ex-total') ? 'total' : (element.textContent.trim() || element.getAttribute('aria-label')))));
}

// Les arrêts de Tab de la fenêtre « Poids du document » : la case (« case ») vient avant « Fermer » (« fermer »).
function windowStops() {
  return [...document.querySelectorAll('.mod.wd button, .mod.wd input')].filter(element => element.tabIndex >= 0 && !element.disabled)
    .map(element => (element.matches('.wd-pj input') ? 'case' : (element.matches('[data-fk="weight-close"]') ? 'fermer' : 'autre')));
}

// Ce que la page montre du total et, quand la fenêtre « Poids du document » est ouverte (`open`), de sa case et de la phrase écrite dessous ; et ce que l'explorateur a lu (`window.__attachments` compte les
// lectures de la table des pièces jointes).
function readFoot() {
  const input = document.querySelector('.wd-pj input');
  const total = document.querySelector('.ex-total');
  const label = document.querySelector('.wd-pj');
  const sentence = document.querySelector('.wd-pj-state');
  return {
    open: Boolean(input), checked: input ? input.checked : null, grey: Boolean(input) && input.getAttribute('aria-disabled') === 'true' && label.classList.contains('is-grey'),
    sentence: sentence ? sentence.textContent.trim() : '', busy: total.getAttribute('aria-busy') === 'true', total: total.querySelector('.tot-n').textContent,
    text: total.textContent, title: total.title, boxTitle: label ? label.title : '', reads: window.__attachments, notices: [...window.__notices],
  };
}

// Décoche la case sans souris (le total redevient celui de la liste seule) : pour les mesures qui ne portent pas sur elle (test/interfaces-firefox.test.mjs, `columnProblems`). La fenêtre s'ouvre et se referme
// dans le même tour : rien ne se voit.
export const uncheckPieces = page => page.run(() => {
  document.querySelector('.ex-total').click();
  const box = document.querySelector('.wd-pj input');
  if (box && box.checked) box.click();
  const close = document.querySelector('[data-fk="weight-close"]');
  if (close) close.click();
});

// « Fermer » du pied : caché ou non (le dernier bouton du pied), et le pied tient-il dans sa largeur ?
function closeState() {
  const close = [...document.querySelectorAll('.ex-foot > .btn')].pop();
  const foot = document.querySelector('.ex-foot');
  return { hidden: close.hidden || getComputedStyle(close).display === 'none', overflow: foot.scrollWidth > foot.clientWidth + 1 };
}

export async function piecesJointesProblems(page, width, language, tag) {
  const found = [];
  const note = (kind, text) => found.push({ kind: `case des pièces jointes : ${kind}`, text: `${tag} : ${text}` });
  const { t } = createI18n(language);
  const x = TEXTS[language];
  const split = (list, pj, n) => t('weight.totalSplit', { list, pj, n });
  const foot = () => page.run(readFoot);
  // Attend que l'état de la page vérifie `check` (au plus 3 s) ; sinon un écart, `what` dit ce qui était attendu.
  const expect = async (kind, what, check) => {
    const started = Date.now();
    let state = await foot();
    while (!check(state) && Date.now() - started < 3000) { await delay(60); state = await foot(); }
    if (!check(state)) note(kind, `${what} (état : ${JSON.stringify({ open: state.open, checked: state.checked, grey: state.grey, busy: state.busy, total: state.total, sentence: state.sentence, reads: state.reads })})`);
    return state;
  };
  const clickOn = async selector => page.click(...await page.run(centerOfSelector, selector));
  const clickBox = () => clickOn(BOX);
  // La fenêtre « Poids du document » : un clic sur le total l'ouvre, sa case dedans ; « Fermer » la referme.
  const openWindow = async () => { await clickOn(TOTAL_BUTTON); return expect('fenêtre', 'un clic sur le total devait ouvrir « Poids du document », avec la case des pièces jointes', state => state.open); };
  const closeWindow = async () => { await clickOn(CLOSE); return expect('fenêtre', '« Fermer » devait refermer « Poids du document »', state => !state.open); };

  // Départ propre : la case cochée (par défaut), ce que l'ouverture lit sans un clic. La page garde l'état de la case d'un essai à l'autre : on la coche si un essai précédent l'a laissée décochée, et la
  // remise à zéro de la page ferme puis rouvre l'explorateur, dont l'ouverture lit la table.
  if (!(await openWindow()).checked) await clickBox();
  await closeWindow();
  await page.run(() => window.__reset());
  const checked = await expect('au départ', `la case cochée devait avoir lu la table une fois sans clic, et le total dire ${x.all}`, state => !state.busy && state.reads === 1 && state.total === x.all);
  if (checked.text !== `${t('weight.total')} : ${x.all}, ${split(x.base, x.other, 4)}`) note('texte du total au départ', `case cochée de départ, le total devait se lire « ${t('weight.total')} : ${x.all}, ${split(x.base, x.other, 4)} » (il se lit « ${checked.text} »)`);
  if (!checked.title.includes(split(x.base, x.other, 4))) note('infobulle du total', `l'infobulle devait dire « ${split(x.base, x.other, 4)} » (infobulle : « ${checked.title} »)`);
  found.push(...columnFaults(await page.run(measureColumns), width, `${tag}, case cochée`, x.all));

  // 1. La souris, dans la fenêtre : la case y est cochée et la phrase dit le total avec les pièces ; elle décoche (le total du pied revient à celui de la liste, rien n'est relu) puis recoche (une lecture de
  // plus, le total reprend les pièces qui ne sont pas des fichiers de l'explorateur).
  const shown = await openWindow();
  if (!shown.checked || shown.grey || shown.sentence !== t('wd.estimatePj', { total: x.all })) note('la case dans la fenêtre', `la case devait être cochée, dégrisée, et la phrase dire « ${t('wd.estimatePj', { total: x.all })} » (cochée : ${shown.checked}, grisée : ${shown.grey}, phrase : « ${shown.sentence} »)`);
  if (!shown.boxTitle) note('la case dans la fenêtre', 'la case devait garder son infobulle');
  // 2. Le clavier : la case est un arrêt de Tab de la fenêtre, avant « Fermer ».
  const inWindow = await page.run(windowStops);
  if (!inWindow.includes('case') || inWindow.indexOf('case') > inWindow.indexOf('fermer')) note('arrêts de Tab de la fenêtre', `la case devait être un arrêt de Tab, avant « Fermer » : ${inWindow.join(', ')}`);
  await clickBox();
  const unchecked = await expect('décocher', `un clic sur la case cochée devait la décocher, ramener le total à ${x.base} sans relire, et la phrase le dire`, state => state.checked === false && state.reads === 1 && state.total === x.base && state.sentence === t('wd.pjOff'));
  if (unchecked.text !== `${t('weight.total')} : ${x.base}`) note('texte du total décoché', `le total devait se lire « ${t('weight.total')} : ${x.base} », sans rien d'autre (il se lit « ${unchecked.text} »)`);
  await clickBox();
  await expect('recocher', `un clic de plus devait la recocher, relire une fois de plus et dire ${x.all}`, state => state.checked === true && state.reads === 2 && state.total === x.all && state.sentence === t('wd.estimatePj', { total: x.all }));
  await closeWindow();

  // 3. Le pied : plus de case ; ses arrêts de Tab sont le total, les deux affichages, « Ouvrir » et « Fermer ».
  const stops = await page.run(tabStops);
  const wanted = ['total', t('ex.list'), t('ex.tiles'), t('ex.open'), t('ex.close')];
  if (stops.join('|') !== wanted.join('|')) note('arrêts de Tab', `les arrêts de Tab du pied devaient être ${wanted.join(', ')} : ${stops.join(', ')}`);

  // 4. Le PDF dans la liste, la case cochée : sa pièce n'est pas recomptée (le total reste à 24,9 Mo ; recomptée, il dirait 25,5 Mo) ; la liste est relue, donc les pièces aussi.
  await page.run(() => window.__withPdf());
  const withPdf = await expect('PDF dans la liste', `avec le PDF dans la liste et la case cochée, le total devait rester ${x.all} (sa pièce n'est pas recomptée), après une relecture`, state => state.reads === 3 && state.total === x.all);
  if (!withPdf.title.includes(split(x.pdfBase, x.pdfOther, 3))) note('infobulle du total avec le PDF', `l'infobulle devait dire « ${split(x.pdfBase, x.pdfOther, 3)} » (infobulle : « ${withPdf.title} »)`);
  await openWindow();
  await clickBox();
  await expect('case décochée avec le PDF', `la case décochée devait ramener le total à ${x.pdfBase}`, state => state.checked === false && state.total === x.pdfBase);
  await closeWindow();

  // 5. Un refus de Grist : la case se décoche et se grise, la raison écrite dessous ; son clic ne coche rien et ne relit pas ; une liste relue lui rend la main. Deux lectures et non une : la fenêtre qui
  // s'ouvre case décochée lit la table pour sa ligne « Pièces jointes » (sans rien changer à la case), puis le clic sur la case la relit.
  await page.run(reason => { window.__reset(); window.__attachmentsFail = reason; }, REASON);
  await openWindow();
  await clickBox();
  const refusal = t('weight.pjFailed', { reason: REASON });
  await expect('refus de Grist', `un refus devait décocher la case, la griser et écrire la raison dessous (« ${refusal} »), le total restant celui de la liste`, state => state.checked === false && state.grey && state.reads === 2 && state.total === x.base && state.sentence === refusal);
  await clickBox();
  await delay(200);
  await expect('clic sur la case grisée', 'le clic sur la case grisée ne devait ni la cocher ni relire, la raison restant dessous', state => state.checked === false && state.grey && state.reads === 2 && state.sentence === refusal);
  await closeWindow();
  await page.run(() => { window.__attachmentsFail = ''; window.__reset(); });
  await openWindow();
  await expect('après une relecture des fichiers', 'la liste relue devait rendre la case dégrisée', state => state.open && !state.grey && state.checked === false);
  await closeWindow();

  // 6. Sans app ouverte, « Fermer » ne ferait rien : il se cache (décidé le 12/11) ; « Ouvrir » reste, le pied tient ; avec une app il revient.
  await page.run(() => { window.__canClose = false; window.__explorer.render(); });
  const alone = await page.run(closeState);
  if (!alone.hidden) note('« Fermer » sans app', 'sans app ouverte, « Fermer » devait être caché');
  if (alone.overflow) note('pied sans « Fermer »', 'le pied ne devait pas déborder sans « Fermer »');
  const stopsAlone = (await page.run(tabStops)).join('|');
  const wantedAlone = ['total', t('ex.list'), t('ex.tiles'), t('ex.open')];
  if (stopsAlone !== wantedAlone.join('|')) note('arrêts de Tab sans app', `sans app, les arrêts de Tab devaient être ${wantedAlone.join(', ')} : ${stopsAlone}`);
  await page.run(() => { window.__canClose = true; window.__explorer.render(); });
  const back = await page.run(closeState);
  if (back.hidden) note('« Fermer » avec une app', 'avec une app ouverte, « Fermer » devait être là');
  return found;
}
