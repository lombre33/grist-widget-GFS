// La porte « ouvrir le lien » et le cadre sans `allow-popups` (contrats 1.3 point 1 et 5.4 point 31 ; audit de sécurité du 23/12 ; promesse au porteur : « je retire ce droit dès que les apps ont lu leurs
// consignes et répondu »), dans un VRAI Grist (grist-static), à 700 × 400, à la vraie souris. La sonde ZU (`labo/sondes/zu-ouvre-lien/`, sans la ligne `fenetres` du catalogue : comme une app qui l'a rendue) :
//   1. Le cadre : sans `allow-popups`, avec `allow-downloads` ; une app du catalogue qui garde la ligne (Publipostage+ : diaporama ; Board+ : transition) a le droit, le catalogue seul le dit.
//   2. La fuite de l'audit : `window.open` et un lien `_blank` depuis l'app ne font rien (aucune page, aucune requête) ; un téléchargement marche encore.
//   3. Les refus avant toute question : `javascript:`, `data:`, `blob:`, `file:`, une adresse avec identifiant, vide, trop longue, avec un caractère caché : `GFS_REFUSE`, aucune fenêtre.
//   4. La question : l'adresse ENTIÈRE (le nom du site en gras), le focus sur « Annuler », « Ouvrir » grisé une demi-seconde, un seul bouton bleu, elle tient à 700 × 400 et se lit (4,5:1).
//   5. « Ouvrir » : GFS ouvre un nouvel onglet à l'adresse, sans lien avec la page de GFS (`window.opener` nul) ; l'app reçoit `{ ouvert: true }` ; une seule question à la fois.
//   6. « Annuler » (et Échap) : rien ne s'ouvre, l'app reçoit `{ ouvert: false }` ; une demande tout de suite après est refusée, trois refus de suite ferment la porte.
//   REPO_DIR="$(realpath ../..)" node run-porte-lien.mjs        LAB_LANG=fr|en, LAB_SCHEME=light|dark, LAB_SANDBOX=... (contre-épreuve)
import { startLab } from './lab-setup.mjs';
import { say, check, probeDeclares } from './lab-common.mjs';
import { collectWarnings } from './lab-gestes.mjs';
import { windowFits, contrastProblems } from './lab-pdf.mjs';
import { createI18n } from '../js/i18n/i18n.js';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const ZU = /zu-ouvre-lien\//;
const SITE = 'https://exemple.test';
const LONG = `${SITE}/une/adresse/tres/longue/${'segment-'.repeat(30)}fin?a=1&b=${'x'.repeat(120)}#ancre`;
const IN_PANEL = '{"shown":true,"inPanel":true,"overflowing":[]}';
// LAB_SANDBOX : la contre-épreuve, avec les droits d'AVANT (`allow-popups` en plus) : les sections 1 et 2 doivent alors échouer, la fuite se voit.
const frameAttributes = process.env.LAB_SANDBOX ? { sandbox: process.env.LAB_SANDBOX } : null;
const lab = await startLab({ lang, colorScheme: scheme, probes: ['zu'], patches: [probeDeclares('sonde-zu', { permanente: true })], ordinaryFrame: true, frameAttributes });
await lab.fitPanel(undefined, 700, 400);
const { page, context, frame } = lab;
const warnings = collectWarnings(page, text => text.startsWith('GFS') || text.startsWith('[GfsLink]'));

// Tout ce qui arrive chez « le site » : une fenêtre de plus serait une requête ici.
const hits = [];
await context.route(`${SITE}/**`, route => { hits.push(route.request().url()); return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>ok</title><p>ok</p>' }); });
const opened = [];
context.on('page', each => opened.push(each));

const probe = () => lab.page.frames().find(each => ZU.test(each.url()) && !each.isDetached());
const ask = (address, label) => probe().evaluate(([a, l]) => window.sondeZu.ouvrirLien(a, l), [address, label]);
const asking = () => frame.locator('.mod.ask');
const seen = () => frame.evaluate(() => {
  const box = document.querySelector('.mod.ask');
  const address = box.querySelector('[data-fk="ask-address"]');
  const yes = box.querySelector('[data-fk="ask-yes"]');
  return { title: box.querySelector('h2').innerText, text: box.innerText, address: address ? address.textContent : null, host: address && address.querySelector('b') ? address.querySelector('b').textContent : null,
    focus: document.activeElement && document.activeElement.dataset.fk, yesDisabled: yes.getAttribute('aria-disabled') === 'true', blue: [...box.querySelectorAll('.btn.primary')].map(each => each.innerText.trim()),
    hidden: box.querySelector('.ask-body').scrollHeight - box.querySelector('.ask-body').clientHeight };
});
const after = async (promise, ms = 700) => { await page.waitForTimeout(ms); return promise; };

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 1. le cadre de l\'app ===');
await lab.openApp('sonde-zu', ZU);
const sandbox = await frame.evaluate(() => [...document.querySelectorAll('iframe.app-frame')].map(each => each.getAttribute('sandbox')));
check('le cadre de la sonde (sans ligne `fenetres`) n\'a pas allow-popups, a allow-downloads, jamais allow-same-origin',
  sandbox.length === 1 && !/allow-popups/.test(sandbox[0]) && /allow-downloads/.test(sandbox[0]) && !/allow-same-origin/.test(sandbox[0]), sandbox);

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 2. la fuite de l\'audit, rejouée ===');
const pagesBefore = context.pages().length;
const tried = await probe().evaluate(() => window.sondeZu.essais());
await page.waitForTimeout(1500);
check('`window.open` depuis l\'app ne rend aucune fenêtre', tried.fenetre === false, tried);
check('un lien `_blank` cliqué dans l\'app n\'ouvre rien : aucune page de plus, aucune requête chez le site', context.pages().length === pagesBefore && hits.length === 0, { pages: context.pages().length - pagesBefore, hits });
const downloading = page.waitForEvent('download', { timeout: 10000 }).catch(() => null);
await probe().evaluate(() => window.sondeZu.telecharger());
const download = await downloading;
check('un export reste un téléchargement (`allow-downloads`)', download !== null && download.suggestedFilename() === 'essai.txt', download && download.suggestedFilename());

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 3. les refus avant toute question ===');
const refused = [['javascript:alert(1)', 'javascript'], ['data:text/html,<p>x</p>', 'data'], ['blob:https://exemple.test/uuid', 'blob'], ['file:///etc/passwd', 'file'],
  ['https://moi:secret@exemple.test/', 'identifiant'], ['', 'vide'], [`${SITE}/${'a'.repeat(2100)}`, 'trop longue'], [`${SITE}/a\u202eb`, 'caractère caché'], [`${SITE}/a\nb`, 'saut de ligne'],
  ['/relatif', 'relative'], ['ftp://exemple.test/x', 'ftp'], ['mailto:', 'mailto sans destinataire']];
for (const [address, label] of refused) {
  const answer = await ask(address, label);
  check(`refusée : ${label}`, answer.ok === false && answer.code === 'GFS_REFUSE' && await asking().count() === 0, answer);
}
const noAddress = await probe().evaluate(() => window.sondeZu.ouvrirLien(undefined, 'sans adresse'));
check('refusée : aucune adresse', noAddress.ok === false && noAddress.code === 'GFS_REFUSE', noAddress);
check('aucune de ces demandes n\'a ouvert de fenêtre ni de requête', context.pages().length === pagesBefore && hits.length === 0, { pages: context.pages().length - pagesBefore, hits });

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 4. la question ===');
const going = ask(LONG, 'adresse longue');
await asking().waitFor({ timeout: 30000 });
const q = await seen();
const href = new URL(LONG).href;
say(`   « ${q.title} » ; focus ${q.focus} ; « Ouvrir » grisé : ${q.yesDisabled}`);
check('le titre est une question', q.title === t('weblink.title'), q.title);
check('l\'adresse est écrite en entier, sans coupure, d\'après la forme que GFS ouvrira', q.address === href && href.length > 300, [q.address && q.address.length, href.length]);
check('le nom du site est en gras, seul', q.host === 'exemple.test', q.host);
check('le nom de l\'app qui demande est dans la question', q.text.includes(lang === 'fr' ? 'Sonde ZU' : 'Probe ZU'), q.text);
check('le focus est sur « Annuler », « Ouvrir » est grisé au départ', q.focus === 'ask-no' && q.yesDisabled === true, [q.focus, q.yesDisabled]);
check('un seul bouton bleu : « Ouvrir »', JSON.stringify(q.blue) === JSON.stringify([t('weblink.open')]), q.blue);
const fits = JSON.stringify(await windowFits(frame));
const problems = await contrastProblems(frame, '.mod.ask');
check('la fenêtre tient dans le panneau et se lit (4,5:1), l\'adresse défile dans sa boîte au lieu de sortir', fits === IN_PANEL && problems.length === 0, [fits, problems]);
await lab.shotPanel(`porte-lien-${lang}-${scheme}`, 'question', frame);
const second = await ask(`${SITE}/autre`, 'pendant la question');
check('une seule question à la fois : la deuxième demande est refusée', second.ok === false && second.code === 'GFS_REFUSE' && await asking().count() === 1, second);

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 5. « Ouvrir » ===');
const yesBox = await frame.locator('[data-fk="ask-yes"]').boundingBox();
await page.mouse.click(yesBox.x + yesBox.width / 2, yesBox.y + yesBox.height / 2);
await page.waitForTimeout(150);
check('un clic pendant la demi-seconde ne fait rien : la question reste, aucune page de plus', await asking().count() === 1 && context.pages().length === pagesBefore, context.pages().length);
await page.waitForTimeout(600);
check('une demi-seconde plus tard « Ouvrir » est actif', (await seen()).yesDisabled === false);
const newPage = context.waitForEvent('page', { timeout: 15000 });
await page.mouse.click(yesBox.x + yesBox.width / 2, yesBox.y + yesBox.height / 2);
const tab = await newPage;
const answer = await going;
await tab.waitForLoadState('domcontentloaded').catch(() => {});
check('l\'app reçoit { ouvert: true }, la question est fermée', answer.ok && answer.data.ouvert === true && await asking().count() === 0, answer);
check('un nouvel onglet est à l\'adresse, rien d\'autre ne s\'est ouvert', tab.url() === href && context.pages().length === pagesBefore + 1, [tab.url(), context.pages().length - pagesBefore]);
check('l\'onglet n\'a aucun lien avec la page de GFS (`window.opener` nul)', await tab.evaluate(() => window.opener === null), 'opener');
await tab.close();

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 6. « Annuler », Échap, et les refus qui se suivent ===');
const cancelling = ask(`${SITE}/non`, 'annuler');
await asking().waitFor({ timeout: 30000 });
await page.waitForTimeout(300);
const noBox = await frame.locator('[data-fk="ask-no"]').boundingBox();
await page.mouse.click(noBox.x + noBox.width / 2, noBox.y + noBox.height / 2);
const cancelled = await cancelling;
const hitsBefore = hits.length;
check('« Annuler » (vraie souris) : l\'app reçoit { ouvert: false }, la question est fermée, rien ne s\'est ouvert', cancelled.ok && cancelled.data.ouvert === false && await asking().count() === 0
  && context.pages().length === pagesBefore, [cancelled, context.pages().length - pagesBefore]);
const soon = await ask(`${SITE}/encore`, 'tout de suite');
check('une demande juste après un « Annuler » est refusée sans question', soon.ok === false && soon.code === 'GFS_REFUSE' && await asking().count() === 0, soon);
await page.waitForTimeout(10500);
const escaping = ask(`${SITE}/deux`, 'après la pause');
await asking().waitFor({ timeout: 30000 });
await page.keyboard.press('Escape');
const escaped = await escaping;
check('Échap ferme la question comme « Annuler » : { ouvert: false }, rien ne s\'ouvre', escaped.ok && escaped.data.ouvert === false && await asking().count() === 0 && context.pages().length === pagesBefore, escaped);
await page.waitForTimeout(10500);
const third = ask(`${SITE}/trois`, 'troisième');
await asking().waitFor({ timeout: 30000 });
await frame.locator('[data-fk="ask-no"]').click();
await third;
await page.waitForTimeout(10500);
const fourth = await ask(`${SITE}/quatre`, 'quatrième');
check('après trois refus de suite, la porte est fermée à cette app', fourth.ok === false && fourth.code === 'GFS_REFUSE' && await asking().count() === 0, fourth);
check('aucune requête n\'est partie chez le site après le seul « Ouvrir »', hits.length === hitsBefore && hits.every(each => each.startsWith(href.split('#')[0])), hits);
check('GFS n\'a rien signalé d\'inattendu dans la console', warnings.every(each => /ouvrirLien|GFS_REFUSE/.test(each)), warnings);
await lab.shotPanel(`porte-lien-${lang}-${scheme}`, 'fin', frame);
await lab.browser.close();
