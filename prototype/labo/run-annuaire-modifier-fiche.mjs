// La fenêtre « Modifier » d'une fiche de l'annuaire, reprise le 14/12 (module Annuaire ; demande du porteur : « rework et améliorer un peu la modale qui permet de corriger sa
// fiche », puis « ce qui était bien : une fois les modifs faites, on valide une première fois, la carte s'affiche avec le delta des modifs avant/après, et on peut valider ou
// revenir en arrière »), DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`), à la vraie souris et au vrai clavier, en clair et en sombre, en
// français et en anglais. On mesure :
// 1. à 700 × 400 : le haut du formulaire (nom et poste de la personne, qui suivent la frappe), la marque « Modifié » d'une ligne (le mot, pas la couleur seule) qui se pose et
//    se retire avec la valeur, le pied qui compte les champs changés ;
// 2. « Relire la fiche » : la fiche telle qu'elle sera (son nom, ses groupes), chaque valeur changée avec l'avant barré et l'après, les autres valeurs lisibles sans marque ; deux
//    gestes : « Revenir à la fiche » (le formulaire revient avec ce qui était écrit, rien n'est écrit dans Grist) et « Valider et enregistrer » (une ligne, les colonnes changées) ;
// 3. à 1100 × 700 : les groupes du formulaire sur deux colonnes, la fiche relue aussi ; la lisibilité (4,5:1) du formulaire et de la fiche.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-annuaire-modifier-fiche.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, contrastAudit, SHOTS } from './lab-common.mjs';
import { abandonLeave } from './lab-saisie.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, fitPanel } from './lab-pdf.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `annuaire-modifier-${lang}-${scheme}`;

const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', manager: 'Responsable', relations: [], columns: ['email'], filterMode: 'bar', look: { style: 'vitrine' },
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', card: true }, { col: 'Competences', card: true }, { col: 'Teletravail' }, { col: 'Arrivee' }],
};

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const snap = async rest => ({ people: await rest.rows('Personnes'), annuaires: await rest.rows('GFS_Directories'), tables: await rest.tables(), columns: await rest.columns('Personnes') });
const diff = (a, b) => {
  const out = [];
  for (const row of b.people) {
    const before = a.people.find(each => each.id === row.id);
    if (!before) { out.push(`+${row.Nom}`); continue; }
    for (const key of Object.keys(row)) if (JSON.stringify(row[key]) !== JSON.stringify(before[key])) out.push(`${row.Nom}.${key}`);
  }
  if (a.people.length !== b.people.length) out.push('lignes ajoutées ou retirées');
  if (JSON.stringify(a.tables) !== JSON.stringify(b.tables)) out.push('tables changées');
  if (JSON.stringify(a.columns) !== JSON.stringify(b.columns)) out.push('colonnes changées');
  if (JSON.stringify(a.annuaires) !== JSON.stringify(b.annuaires)) out.push('annuaires changés');
  return out;
};

async function seed(run) {
  await seedAnnuaire(run.frame);
  await run.frame.evaluate(async config => {
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
    await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
  }, CONFIG);
}

async function openAnnuaire(frame, page) {
  await frame.locator('.ex-title-row button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
  await frame.locator('.mod.an').waitFor({ state: 'visible' });
  await frame.locator('.an-person').first().waitFor({ timeout: 25000 });
  await page.waitForTimeout(500);
}

// Ouvre « Modifier » sur la fiche de la personne dont le nom contient `who`.
async function openEdit(frame, page, who) {
  const side = frame.locator('.an-side');
  if (await side.isVisible().catch(() => false)) { await frame.locator('.an-side [data-fk="side-x"]').click(); await page.waitForTimeout(200); }
  await frame.locator('.an-search input').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type(who);
  await page.waitForTimeout(400);
  await frame.locator('.an-person, .an-vcard', { hasText: who }).first().click();
  await page.waitForTimeout(400);
  await frame.locator('.an-side [data-fk="edit"]').click();
  await frame.locator('.mod.an-edit').waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
}

const noteOf = async frame => (await frame.locator('.mod.an-edit .mod-note').innerText()).replace(/\s+/g, ' ').trim();
const tagsIn = (frame, scope) => frame.locator(`${scope} .an-set-row.is-changed .an-ed-tag`);

// 1. Le formulaire.
async function playForm(run) {
  const { page, frame, rest } = run;
  say('--- 1. le formulaire : le haut, la marque « Modifié » ---');
  await openEdit(frame, page, 'Camille Durand');
  const win = frame.locator('.mod.an-edit');
  const top = win.locator('.an-ed-top');
  check('le haut du formulaire dit le nom et le poste de la personne', (await top.locator('[data-live="name"]').innerText()) === 'Camille Durand'
    && (await top.locator('[data-live="title"]').innerText()).length > 0, await top.innerText());
  check('rien n’a changé : aucune ligne marquée, le pied le dit, « Relire la fiche » est grisé', (await win.locator('.is-changed').count()) === 0
    && (await noteOf(frame)) === t('an.edit.nothing') && (await frame.locator('[data-fk="ed-next"]').getAttribute('aria-disabled')) === 'true'
    && (await frame.locator('[data-fk="ed-next"]').innerText()).trim() === t('an.edit.review'));
  const title = win.locator('[data-fk="ef:title"]');
  const was = await title.inputValue();
  await title.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Cheffe du budget et des marchés');
  check('taper le poste le change en haut aussitôt (le clavier reste dans la case)', (await top.locator('[data-live="title"]').innerText()) === 'Cheffe du budget et des marchés'
    && (await frame.evaluate(() => document.activeElement.dataset.fk)) === 'ef:title');
  const row = title.locator('xpath=ancestor::div[contains(@class,"an-set-row")][1]');
  check('la ligne du poste est marquée : le mot « Modifié » (pas la couleur seule) et un filet', ((await row.getAttribute('class')) || '').includes('is-changed')
    && (await row.locator('.an-ed-tag').innerText()) === t('an.edit.changed'), await row.innerText());
  check('le pied compte un champ modifié', (await noteOf(frame)) === t('an.edit.count', { n: 1 }), await noteOf(frame));
  await page.keyboard.press('Control+A');
  await page.keyboard.type(was);
  check('retaper la valeur d’avant retire la marque et le compte', (await win.locator('.is-changed').count()) === 0 && (await noteOf(frame)) === t('an.edit.nothing'));
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Cheffe du budget et des marchés');
  await win.locator('[data-fk="ef:email"]').fill('c.durand@exemple.fr');
  await win.locator('[data-fk="ef:Teletravail"]').click();
  await page.waitForTimeout(200);
  const marked = await win.locator('.an-set-row.is-changed').count();
  check('trois lignes marquées (poste, e-mail, télétravail), chacune avec son mot « Modifié »', marked === 3 && (await tagsIn(frame, '.mod.an-edit').count()) === 3, marked);
  check('le pied compte trois champs', (await noteOf(frame)) === t('an.edit.count', { n: 3 }), await noteOf(frame));
  await shot(frame, '1-formulaire');
  const low = await contrastAudit(frame, '.mod.an-edit');
  check('le formulaire se lit (4,5:1), lignes marquées comprises', low.failures.length === 0, low.failures.slice(0, 4));
  check('le formulaire ne défile pas de côté', await frame.evaluate(() => { const body = document.querySelector('.mod.an-edit .an-ed-body'); return body.scrollWidth - body.clientWidth <= 1; }));
  return { was };
}

// 2. La relecture en fiche, « Revenir », puis « Valider ».
async function playReview(run) {
  const { page, frame, rest } = run;
  say('--- 2. « Relire la fiche » : la fiche, l’avant et l’après, deux gestes ---');
  const win = frame.locator('.mod.an-edit');
  const before = await snap(rest);
  await frame.locator('[data-fk="ed-next"]').click();
  await page.waitForTimeout(300);
  const card = win.locator('.an-ed-card');
  check('la relecture montre la fiche : un en-tête avec le nom, puis des groupes', (await card.count()) === 1 && (await card.locator('.an-ed-card-name').innerText()) === 'Camille Durand'
    && (await card.locator('.an-ed-card-sec').count()) >= 2, (await card.innerText()).slice(0, 160));
  const changed = card.locator('.an-ed-change');
  const texts = (await changed.allInnerTexts()).map(each => each.replace(/\s+/g, ' '));
  check('trois valeurs changées, chacune avec l’avant puis l’après', (await changed.count()) === 3 && (await card.locator('.an-ed-was').count()) === 3 && (await card.locator('.an-ed-now').count()) === 3
    && texts.some(each => each.includes('Cheffe du budget et des marchés')) && texts.some(each => each.includes('c.durand@exemple.fr')), texts);
  check('l’ancienne valeur est barrée', await frame.evaluate(() => [...document.querySelectorAll('.mod.an-edit .an-ed-was')].every(node => getComputedStyle(node).textDecorationLine.includes('line-through'))));
  const same = await card.locator('.an-ed-same').count();
  check('les valeurs qui ne changent pas se lisent aussi, sans marque', same >= 2 && (await card.locator('.an-ed-same .an-ed-was, .an-ed-same .an-ed-tag').count()) === 0, same);
  check('les deux gestes : « Revenir à la fiche » et « Valider et enregistrer », le titre dit qu’on relit',
    (await frame.locator('[data-fk="ed-cancel"]').innerText()).trim() === t('an.edit.backCard') && (await frame.locator('[data-fk="ed-next"]').innerText()).trim() === t('an.edit.save')
    && (await win.locator('h2').innerText()) === t('an.edit.reviewTitle'), await frame.locator('[data-fk="ed-next"]').innerText());
  await shot(frame, '2-relecture');
  const low = await contrastAudit(frame, '.mod.an-edit');
  check('la fiche relue se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
  check('la relecture ne défile pas de côté', await frame.evaluate(() => { const body = document.querySelector('.mod.an-edit .an-ed-body'); return body.scrollWidth - body.clientWidth <= 1; }));
  check('rien n’est écrit dans Grist tant qu’on n’a pas validé', diff(before, await snap(rest)).length === 0, diff(before, await snap(rest)));
  await frame.locator('[data-fk="ed-cancel"]').click();
  await page.waitForTimeout(300);
  check('« Revenir à la fiche » rend le formulaire avec ce qui était écrit, les marques et le pied',
    (await win.locator('[data-fk="ef:title"]').inputValue()) === 'Cheffe du budget et des marchés' && (await win.locator('.an-set-row.is-changed').count()) === 3
    && (await noteOf(frame)) === t('an.edit.count', { n: 3 }) && (await win.locator('.an-ed-card').count()) === 0);
  check('et rien n’est écrit dans Grist', diff(before, await snap(rest)).length === 0);
  await frame.locator('[data-fk="ed-next"]').click();
  await page.waitForTimeout(300);
  await frame.locator('[data-fk="ed-next"]').click();
  await win.waitFor({ state: 'detached', timeout: 20000 });
  await page.waitForTimeout(1200);
  const written = diff(before, await snap(rest));
  check('« Valider et enregistrer » écrit UNE ligne, les trois colonnes changées, rien d’autre', written.length === 3 && written.every(each => each.startsWith('Camille Durand.'))
    && written.join().includes('Poste') && written.join().includes('Email') && written.join().includes('Teletravail'), written);
  const foot = (await frame.locator('.an-foot, .mod-foot').first().innerText()).replace(/\s+/g, ' ');
  check('le pied de l’annuaire dit que la fiche est enregistrée', foot.includes(t('an.edit.saved', { name: 'Camille Durand' })), foot.slice(0, 160));
}

// 3. Large : deux colonnes.
async function playWide(run) {
  const { page, frame } = run;
  say('--- 3. une fenêtre large : deux colonnes ---');
  await fitPanel(page, frame, 1100, 700);
  await page.waitForTimeout(500);
  await openEdit(frame, page, 'Emma Rolland');
  const win = frame.locator('.mod.an-edit');
  const box = await win.boundingBox();
  const sections = win.locator('.an-ed-sec');
  const n = await sections.count();
  const [a, b] = [await sections.nth(0).boundingBox(), await sections.nth(1).boundingBox()];
  check('la fenêtre est plus large que les 664 px des autres', box.width > 700, box.width);
  check('les groupes se posent sur deux colonnes (le deuxième à côté du premier)', n >= 3 && b.x > a.x + a.width - 2 && Math.abs(b.y - a.y) <= 2, [a, b]);
  check('le haut du formulaire garde toute la largeur', (await win.locator('.an-ed-top').boundingBox()).width > a.width * 1.8);
  await win.locator('[data-fk="ef:title"]').fill('Cheffe du pôle');
  await shot(frame, '3-large');
  const low = await contrastAudit(frame, '.mod.an-edit');
  check('le formulaire large se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
  await frame.locator('[data-fk="ed-next"]').click();
  await page.waitForTimeout(300);
  const card = win.locator('.an-ed-card');
  const [one, two] = [await card.locator('.an-ed-card-sec').nth(0).boundingBox(), await card.locator('.an-ed-card-sec').nth(1).boundingBox()];
  check('la fiche relue pose aussi ses groupes sur deux colonnes', two.x > one.x + one.width - 2 && Math.abs(two.y - one.y) <= 2, [one, two]);
  await shot(frame, '3-large-relecture');
  const lowCard = await contrastAudit(frame, '.mod.an-edit');
  check('la fiche large se lit (4,5:1)', lowCard.failures.length === 0, lowCard.failures.slice(0, 4));
  await frame.locator('[data-fk="ed-cancel"]').click();
  await frame.locator('[data-fk="ed-cancel"]').click();
  await abandonLeave(frame, t, '« Modifier » une fiche dont le titre est retouché'); // « Cheffe du pôle » n'est pas enregistré
  await win.waitFor({ state: 'detached' });
  await fitPanel(page, frame, 700, 400);
  await page.waitForTimeout(300);
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  const run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await seed(run);
  await openAnnuaire(run.frame, run.page);
  await playForm(run);
  await playReview(run);
  await playWide(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)) && !/la lecture légère des fichiers est éteinte pour cette session/.test(problem));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  say('ÉCHEC de l\'essai :', String(error && error.message).slice(0, 400));
  for (const page of browser.contexts().flatMap(context => context.pages())) await page.screenshot({ path: join(SHOTS, `${TAG}-erreur.png`) }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
  pages.close();
}
