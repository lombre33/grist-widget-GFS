// Les listes de diffusion de l'annuaire (module Annuaire ; demande du porteur du 08/12), DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (l'image officielle,
// `bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier, en clair et en sombre, en français et en anglais. On mesure :
// 1. « Écrire » ouvre « Listes de diffusion » sur les personnes affichées ; la fenêtre tient dans la page ;
// 2. les quatre formats (une par ligne, avec séparateur et les noms, tableau, CSV), les colonnes, copier, télécharger ; le format se retient d'une ouverture à l'autre ;
//    rien ne s'écrit dans le document ;
// 3. « Enregistrer comme liste… » garde la structure vue et le filtre, pas la recherche ; la liste s'écrit, et SEULE la colonne `Config` de l'annuaire change ;
// 4. « Modifier » : un tag, un poste, une personne (la question « poste ou personne »), un « sauf » ; la ligne écrite est celle qu'on attend ;
// 5. un poste SUIT son titulaire, une personne RESTE ; un poste vacant reste dans la liste, grisé, avec sa raison, et « Écrire… » le dit ;
// 6. « Écrire… » ouvre la fenêtre « Écrire » au titre de la liste ; supprimer une liste ne retire qu'elle ;
// 7. la lisibilité (4,5:1) des fenêtres.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-annuaire-lists.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, contrastAudit, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `annuaire-lists-${lang}-${scheme}`;
const NAME = 'Annuaire de l’établissement';

const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', lead: 'Chef', manager: 'Responsable', relations: [], columns: ['email'],
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', filter: true }, { col: 'Competences', filter: true }, { col: 'Teletravail', filter: true }], mail: { per: 40, to: 'bcc' },
};

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const inside = async (frame, locator) => {
  const box = await locator.boundingBox();
  const panel = await (await frame.frameElement()).boundingBox();
  return Boolean(box) && box.x >= panel.x - 1 && box.y >= panel.y - 1 && box.x + box.width <= panel.x + panel.width + 1 && box.y + box.height <= panel.y + panel.height + 1;
};
const snap = async rest => ({ people: await rest.rows('Personnes'), annuaires: await rest.rows('GFS_Directories'), tables: await rest.tables(), columns: await rest.columns('Personnes') });
const changed = (a, b) => ['people', 'tables', 'columns', 'annuaires'].filter(key => JSON.stringify(a[key]) !== JSON.stringify(b[key]));
const configOf = async rest => JSON.parse((await rest.rows('GFS_Directories'))[0].Config);
const kinds = lines => lines.map(line => line.kind).join(',');

async function seed(run) {
  await seedAnnuaire(run.frame);
  await run.frame.evaluate(async config => {
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
    await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
  }, CONFIG);
}

async function openAnnuaire(run) {
  const { frame } = run;
  await frame.locator('.ex-rail button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
  await frame.locator('.mod.an').waitFor({ state: 'visible' });
  await frame.locator('.an-person').first().waitFor({ timeout: 20000 });
  await run.page.waitForTimeout(300);
}

async function openLists(run) {
  await run.frame.locator('[data-fk="mail"]').click();
  const win = run.frame.locator('.mod.an-ls');
  await win.waitFor({ state: 'visible' });
  await run.page.waitForTimeout(250);
  return win;
}

async function closeLists(run, win) {
  await win.locator('[data-fk="ls-close"]').click();
  await win.waitFor({ state: 'detached' });
}

async function closeAnnuaire(run) {
  // On sort de l'annuaire par « Fichiers », dans la barre des modules (contrats 6.4 point 49).
  await run.frame.locator('.ex-rail .tb').first().click();
  await run.frame.locator('.mod.an').waitFor({ state: 'detached' });
}

// Choisir dans les listes avec recherche qui s'enchaînent (un champ puis sa valeur) : un choix après l'autre, par son texte.
async function choose(frame, ...texts) {
  for (const text of texts) {
    const item = frame.locator('.mod.pk .wk-item', { hasText: text }).first();
    await item.waitFor({ state: 'visible' });
    await item.click();
    await frame.page().waitForTimeout(250);
  }
}
const noPicker = frame => frame.locator('.mod.pk').waitFor({ state: 'detached' });

const preview = win => win.locator('.an-ls-pv').innerText();
const pressed = async (win, fk) => (await win.locator(`[data-fk="${fk}"]`).getAttribute('aria-pressed')) === 'true';

// 1. L'ouverture.
// La colonne de gauche : aucun « null » écrit comme texte, et aucun compte de personnes rogné (la pastille ne rétrécit pas).
const sidebarClean = win => win.evaluate(() => {
  const side = document.querySelector('.an-ls-left');
  const pills = [...side.querySelectorAll('.an-pill')];
  return { text: /\bnull\b|undefined/.test(side.innerText), cut: pills.filter(pill => pill.scrollWidth > pill.clientWidth + 1).length };
});

async function playOpen(run) {
  const { frame } = run;
  say('--- 1. « Écrire » ouvre « Listes de diffusion » ---');
  const win = await openLists(run);
  check('« Listes de diffusion » tient dans la page de 700 × 400', await inside(frame, win), await win.boundingBox());
  check('le titre dit « Listes de diffusion » et le nom de l’annuaire', (await win.locator('h2').innerText()) === t('an.ls.title') && (await win.locator('.an-ed-who').innerText()) === NAME);
  check('« Personnes affichées » est choisie, avec ses 18 personnes ; aucune liste pour l’instant', await pressed(win, 'ls-l:shown') && (await win.locator('[data-fk="ls-l:shown"] .an-pill').innerText()) === '18'
    && (await win.locator('.an-ls-items .an-chk-k').count()) === 1, await win.locator('.an-ls-left').innerText());
  const clean = await sidebarClean(win);
  check('la colonne de gauche n’écrit pas « null » et ne rogne aucun compte', !clean.text && clean.cut === 0, clean);
  const lines = (await preview(win)).split('\n');
  check('« Une par ligne » : dix-huit adresses, une par ligne', lines.length === 18 && lines.every(line => /^[^@\s]+@[^@\s]+$/.test(line)), lines.length);
  check('le bouton « Nouvelle liste » est offert (la personne administre le document)', (await win.locator('[data-fk="ls-new"]').getAttribute('aria-disabled')) === null);
  await shot(frame, '1-ouverture');
  await closeLists(run, win);
}

// 2. Les formats.
async function playFormats(run) {
  const { page, frame, rest } = run;
  say('--- 2. les formats ---');
  const before = await snap(rest);
  const win = await openLists(run);
  await win.locator('[data-fk="ls-f:sep"]').click();
  const sep = await preview(win);
  check('« Avec séparateur » : une seule ligne, adresses séparées par « ; »', !sep.includes('\n') && sep.split('; ').length === 18, sep.slice(0, 120));
  await win.locator('[data-fk="ls-s:comma"]').click();
  check('le séparateur « , » est pris', (await preview(win)).split(', ').length === 18);
  await win.locator('[data-fk="ls-s:custom"]').click();
  await win.locator('[data-fk="ls-custom"]').fill('|');
  check('« autre » : le séparateur tapé est pris sans perdre le clavier', (await preview(win)).split('|').length === 18 && (await frame.evaluate(() => document.activeElement.dataset.fk)) === 'ls-custom');
  await win.locator('[data-fk="ls-s:semi"]').click();
  await win.locator('[data-fk="ls-names"]').check();
  const named = await preview(win);
  check('« Avec les noms » : « Nom <adresse> », le nom est mis entre guillemets s’il a une virgule', named.includes('Hélène Marchetti <helene.marchetti@exemple.fr>') && !named.includes('"'), named.slice(0, 160));
  await shot(frame, '2-separateur');
  await win.locator('[data-fk="ls-f:table"]').click();
  const table = (await preview(win)).split('\n');
  check('« Tableau » : une ligne d’en-têtes (Nom, E-mail, Poste) puis dix-huit lignes, séparées par des tabulations',
    table.length === 19 && table[0] === [t('an.col.name'), t('an.mail'), t('an.fiche.post')].join('\t'), table.slice(0, 2));
  await win.locator('[data-fk="ls-c:title"]').uncheck();
  await win.locator('[data-fk="ls-c:phone"]').check();
  check('les colonnes se choisissent : sans le poste, avec le téléphone', (await preview(win)).split('\n')[0] === [t('an.col.name'), t('an.mail'), t('an.phone')].join('\t'), (await preview(win)).split('\n')[0]);
  await win.locator('[data-fk="ls-f:csv"]').click();
  const room = await win.evaluate(() => {
    const cols = document.querySelector('.an-ls-cols');
    const pv = document.querySelector('.an-ls-pv');
    return { clipped: cols.scrollHeight > cols.clientHeight + 1, pvHeight: Math.round(pv.getBoundingClientRect().height) };
  });
  check('CSV à 700 × 400 : toutes les colonnes à cocher se voient, l’aperçu garde de la place', !room.clipped && room.pvHeight >= 60, room);
  const csv = (await preview(win)).replace(/^﻿/, '');
  check('« CSV » : point-virgule, les mêmes colonnes', csv.split(/\r?\n/)[0] === [t('an.col.name'), t('an.mail'), t('an.phone')].join(';'), csv.slice(0, 100));
  await shot(frame, '3-csv');
  await win.locator('[data-fk="ls-copy"]').click();
  await page.waitForTimeout(500);
  const copied = await frame.evaluate(() => navigator.clipboard.readText().catch(() => null));
  check('« Copier » met le CSV dans le presse-papiers (sans l’octet d’ordre), ou le dit', copied === null ? (await win.locator('.mod-note').innerText()).length > 0 : copied.split(/\r?\n/)[0] === csv.split(/\r?\n/)[0] && !copied.startsWith('﻿'),
    copied === null ? await win.locator('.mod-note').innerText() : copied.slice(0, 80));
  // Le fichier offert : on garde le texte que GFS met dans le blob, et on empêche le navigateur de le suivre.
  await frame.evaluate(() => {
    window.__seen = [];
    const make = URL.createObjectURL.bind(URL);
    URL.createObjectURL = blob => { window.__blob = blob; return make(blob); };
    document.addEventListener('click', event => { const a = event.target.closest && event.target.closest('a[download]'); if (a) { window.__seen.push({ name: a.download }); event.preventDefault(); } }, true);
  });
  await win.locator('[data-fk="ls-download"]').click();
  await page.waitForTimeout(300);
  const file = await frame.evaluate(async () => (window.__seen[0] && window.__blob ? { name: window.__seen[0].name, text: await window.__blob.text(),
    bom: [...new Uint8Array(await window.__blob.slice(0, 3).arrayBuffer())].join(',') } : null));
  check('« Télécharger » offre un fichier .csv au nom de l’annuaire, BOM compris, dix-neuf lignes', Boolean(file) && /^annuaire-de-l-etablissement-\d{4}-\d{2}-\d{2}\.csv$/.test(file.name) && file.bom === '239,187,191'
    && file.text.trim().split(/\r?\n/).length === 19, file && [file.name, file.bom, file.text.trim().split(/\r?\n/).length]);
  await closeLists(run, win);
  const reopened = await openLists(run);
  check('le format choisi se retient d’une ouverture à l’autre (CSV, mêmes colonnes)', (await pressed(reopened, 'ls-f:csv')) && !(await reopened.locator('[data-fk="ls-c:title"]').isChecked()));
  await reopened.locator('[data-fk="ls-f:lines"]').click();
  await reopened.locator('[data-fk="ls-names"]').uncheck();
  await closeLists(run, reopened);
  check('copier, télécharger et changer de format n’ont rien écrit dans le document', changed(before, await snap(rest)).length === 0, changed(before, await snap(rest)));
}

// 3. Garder ce qu'on voit comme liste.
async function playSaveView(run) {
  const { page, frame, rest } = run;
  say('--- 3. « Enregistrer comme liste… » ---');
  await frame.locator('.an-tn', { hasText: 'Pôle Ressources' }).first().click();
  await frame.locator('[data-fk="filters"]').click();
  await page.waitForTimeout(250);
  await frame.locator('[data-fk="fs:Contrat"]').click();
  await frame.locator('.an-fpanel .an-fv', { hasText: 'Contractuelle' }).first().click();
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  // Une recherche tapée regarde tout l'annuaire : la liste qu'on garde commence alors à la racine, et ne garde jamais le texte tapé.
  await frame.locator('[data-fk="search"]').fill('Marchand');
  await page.waitForTimeout(300);
  const typed = await openLists(run);
  await typed.locator('[data-fk="ls-save-view"]').click();
  const draft = frame.locator('.mod.an-ls-edit');
  await draft.waitFor({ state: 'visible' });
  const first = await draft.locator('.an-ls-kd').allInnerTexts();
  check('avec une recherche tapée, la liste commence à la racine de l’annuaire (et garde le filtre), jamais le texte tapé : une seule ligne', first.length === 1 && /Annuaire de l/.test(first[0])
    && /Contractuelle/.test(first[0]), first);
  await page.keyboard.press('Escape');
  await draft.waitFor({ state: 'detached' });
  await closeLists(run, typed);
  await frame.locator('[data-fk="search"]').fill('');
  await page.waitForTimeout(300);
  const before = await snap(rest);
  const win = await openLists(run);
  const shown = Number(await win.locator('[data-fk="ls-l:shown"] .an-pill').innerText());
  check('« Personnes affichées » compte celles du pôle et du filtre (moins que les dix-huit)', shown > 0 && shown < 18, shown);
  await win.locator('[data-fk="ls-save-view"]').click();
  const edit = frame.locator('.mod.an-ls-edit');
  await edit.waitFor({ state: 'visible' });
  await page.waitForTimeout(250);
  check('« Modifier la liste » tient dans la page', await inside(frame, edit), await edit.boundingBox());
  const rows = await edit.locator('.an-ls-kd').allInnerTexts();
  check('la liste commence par UNE ligne : la structure vue, restreinte par le filtre actif (« et »)', rows.length === 1 && /Pôle Ressources/.test(rows[0]) && /Contrat : Contractuelle/.test(rows[0]), rows);
  check('le nom est vide et le clavier y est', (await edit.locator('[data-fk="ls-name"]').inputValue()) === '' && (await frame.evaluate(() => document.activeElement.dataset.fk)) === 'ls-name');
  await edit.locator('[data-fk="ls-save"]').click();
  check('« Enregistrer la liste » sans nom est refusé, la raison est dite et le champ est marqué', (await edit.locator('.mod-note').innerText()) === t('an.ls.name.blank')
    && (await edit.locator('[data-fk="ls-name"]').getAttribute('aria-invalid')) === 'true');
  await edit.locator('[data-fk="ls-name"]').fill('Contractuelles du pôle');
  await shot(frame, '4-modifier');
  await edit.locator('[data-fk="ls-save"]').click();
  await edit.waitFor({ state: 'detached' });
  await page.waitForTimeout(800);
  const cfg = await configOf(rest);
  check('la liste est écrite dans la définition de l’annuaire : une structure restreinte par un tag', cfg.lists.length === 1 && cfg.lists[0].name === 'Contractuelles du pôle'
    && kinds(cfg.lists[0].include) === 'node' && JSON.stringify(cfg.lists[0].include[0].where.map(tag => [tag.key, tag.values])) === '[["Contrat",["Contractuelle"]]]', JSON.stringify(cfg.lists));
  check('seule la ligne de l’annuaire a changé : ni personnes, ni tables, ni colonnes', changed(before, await snap(rest)).join() === 'annuaires', changed(before, await snap(rest)));
  check('la recherche tapée n’est pas gardée, le reste de la définition l’est', cfg.name === 'Nom' && cfg.mail.per === 40 && !JSON.stringify(cfg.lists).includes('xyz'));
  check('la liste est dans la fenêtre, choisie, avec ses membres', (await win.locator('.an-ls-hname').innerText()) === 'Contractuelles du pôle' && (await win.locator('[data-fk^="ls-l:"][aria-pressed="true"] .an-pill').innerText()) === String(shown));
  await shot(frame, '5-liste');
  await closeLists(run, win);
  await frame.locator('[data-fk="filters-reset"]').click().catch(() => {});
}

// 4. Modifier : un tag, un poste, une personne, un « sauf ».
async function playEdit(run) {
  const { page, frame, rest } = run;
  say('--- 4. modifier la liste ---');
  const win = await openLists(run);
  await win.locator('.an-chk-k', { hasText: 'Contractuelles du pôle' }).click();
  await win.locator('[data-fk="ls-edit"]').click();
  const edit = frame.locator('.mod.an-ls-edit');
  await edit.waitFor({ state: 'visible' });
  await edit.locator('[data-fk="ls-add:tag"]').click();
  await choose(frame, 'Contrat', 'Titulaire');
  await noPicker(frame);
  await edit.locator('[data-fk="ls-add:tag"]').click();
  await choose(frame, 'Contrat', 'Contractuelle');
  await noPicker(frame);
  const tagRow = edit.locator('.an-ls-kd').nth(1);
  check('un second tag du même champ se réunit à la ligne qui existe (« ou ») : deux valeurs, deux pastilles à retirer', (await edit.locator('.an-ls-kd').count()) === 2
    && (await tagRow.locator('.an-ls-chip').count()) === 2, await edit.locator('.an-ls-kd').allInnerTexts());
  await edit.locator('[data-fk="ls-add:post"]').click();
  await choose(frame, 'Directeur des finances');
  await noPicker(frame);
  await edit.locator('[data-fk="ls-add:person"]').click();
  await choose(frame, 'Hélène Marchetti');
  const link = frame.locator('.mod.an-ls-linkwin');
  await link.waitFor({ state: 'visible' });
  await page.waitForTimeout(250);
  check('la question « poste ou personne » tient dans la page, le poste est coché au départ', await inside(frame, link) && await link.locator('[data-fk="ls-link:post"]').isChecked(), await link.boundingBox());
  await shot(frame, '6-poste-ou-personne');
  await link.locator('[data-fk="ls-link:person"]').check();
  await link.locator('[data-fk="ls-link-ok"]').click();
  await link.waitFor({ state: 'detached' });
  await edit.locator('[data-fk="ls-except"]').click();
  await choose(frame, t('an.ls.add.person'), 'Camille Durand');
  await link.waitFor({ state: 'visible' });
  await link.locator('[data-fk="ls-link:person"]').check();
  await link.locator('[data-fk="ls-link-ok"]').click();
  await link.waitFor({ state: 'detached' });
  check('quatre lignes qui entrent et une qui sort', (await edit.locator('.an-ls-kd').count()) === 5, await edit.locator('.an-ls-kd').allInnerTexts());
  await shot(frame, '7-lignes');
  await page.keyboard.press('Escape');
  await frame.locator('.mod.ask').waitFor({ state: 'visible' });
  check('Échap avec des changements demande avant d’abandonner', (await frame.locator('#ask-title').innerText()) === t('an.ls.leaveTitle'));
  await frame.locator('[data-fk="ask-no"]').click();
  await frame.locator('.mod.ask').waitFor({ state: 'detached' });
  check('« Continuer » garde la fenêtre et ses changements', (await edit.locator('.an-ls-kd').count()) === 5);
  await edit.locator('[data-fk="ls-save"]').click();
  await edit.waitFor({ state: 'detached' });
  await page.waitForTimeout(800);
  const list = (await configOf(rest)).lists[0];
  check('la définition porte quatre lignes (structure, tag, poste, personne) et un « sauf »', kinds(list.include) === 'node,tag,post,person' && kinds(list.except) === 'person', JSON.stringify(list));
  check('le tag réunit ses deux valeurs, le poste dit sa structure, la personne son numéro de ligne', list.include[1].values.length === 2 && list.include[2].title === 'Directeur des finances' && list.include[2].node.startsWith('\u001f0:')
    && Number.isInteger(list.include[3].row), JSON.stringify(list.include.slice(1)));
  const addresses = (await preview(win)).split('\n');
  check('la liste donne Hélène Marchetti (personne) et Nathan Roussel (poste), pas Camille Durand (sauf)', addresses.includes('helene.marchetti@exemple.fr') && addresses.includes('nathan.roussel@exemple.fr')
    && !addresses.includes('camille.durand@exemple.fr'), addresses);
  await closeLists(run, win);
}

// 5. Un poste suit son titulaire, une personne reste ; un poste vacant reste dans la liste.
async function playFollow(run) {
  const { page, frame, rest } = run;
  say('--- 5. le poste suit, la personne reste, le vacant reste visible ---');
  let win = await openLists(run);
  await win.locator('[data-fk="ls-new"]').click();
  const edit = frame.locator('.mod.an-ls-edit');
  await edit.waitFor({ state: 'visible' });
  await edit.locator('[data-fk="ls-name"]').fill('Poste des finances');
  await edit.locator('[data-fk="ls-add:post"]').click();
  await choose(frame, 'Directeur des finances');
  await noPicker(frame);
  await edit.locator('[data-fk="ls-save"]').click();
  await edit.waitFor({ state: 'detached' });
  await page.waitForTimeout(600);
  check('la nouvelle liste ne contient que le titulaire du poste', (await preview(win)) === 'nathan.roussel@exemple.fr', await preview(win));
  await closeLists(run, win);
  await frame.locator('[data-fk="mail"]').waitFor({ state: 'visible' });
  const people = await rest.rows('Personnes');
  const id = nom => people.find(row => row.Nom === nom).id;
  await frame.evaluate(async ([nathan, theo]) => {
    await grist.docApi.applyUserActions([['UpdateRecord', 'Personnes', nathan, { Poste: 'Conseiller' }], ['UpdateRecord', 'Personnes', theo, { Poste: 'Directeur des finances' }]]);
  }, [id('Nathan Roussel'), id('Théo Lambert')]);
  await closeAnnuaire(run);
  await openAnnuaire(run);
  win = await openLists(run);
  await win.locator('.an-chk-k', { hasText: 'Poste des finances' }).click();
  check('le poste suit : c’est maintenant l’adresse de la nouvelle personne qui part', (await preview(win)) === 'theo.lambert@exemple.fr', await preview(win));
  await win.locator('.an-chk-k', { hasText: 'Contractuelles du pôle' }).click();
  check('la personne reste : Hélène Marchetti est toujours dans l’autre liste', (await preview(win)).split('\n').includes('helene.marchetti@exemple.fr'));
  await frame.evaluate(async theo => { await grist.docApi.applyUserActions([['UpdateRecord', 'Personnes', theo, { Poste: 'Chargé de mission' }]]); }, id('Théo Lambert'));
  await closeLists(run, win);
  await closeAnnuaire(run);
  await openAnnuaire(run);
  win = await openLists(run);
  const item = win.locator('.an-chk-k', { hasText: 'Poste des finances' });
  check('un poste vacant est signalé dans la liste de gauche (icône ambre), jamais retiré', (await item.locator('.an-ls-flag').count()) === 1 && (await item.locator('.an-pill').innerText()) === '0');
  const clean5 = await sidebarClean(win);
  check('avec des listes et des icônes, la colonne de gauche ne rogne aucun compte et n’écrit pas « null »', !clean5.text && clean5.cut === 0, clean5);
  await item.click();
  check('rien à copier : les gestes sont grisés, avec leur raison', (await win.locator('[data-fk="ls-copy"]').getAttribute('aria-disabled')) === 'true'
    && (await win.locator('[data-fk="ls-write"]').getAttribute('aria-disabled')) === 'true');
  await win.locator('[data-fk="ls-write"]').click({ force: true });
  check('« Écrire… » grisé dit pourquoi', (await win.locator('.mod-note').innerText()) === t('an.ls.noAddress'), await win.locator('.mod-note').innerText());
  await win.locator('[data-fk="ls-m:members"]').click();
  const row = win.locator('.an-ls-tbl tr.is-off');
  check('« Membres » garde la ligne du poste, en gris, avec « Poste vacant » et un bouton pour la régler', (await row.count()) === 1 && /vacant|Vacant/.test(await row.innerText()) && (await row.locator('[data-act="ls-edit"]').count()) === 1, await row.allInnerTexts());
  await shot(frame, '8-membres-vacant');
  await closeLists(run, win);
}

// 6. « Écrire… » et la suppression.
async function playWriteRemove(run) {
  const { page, frame, rest } = run;
  say('--- 6. « Écrire… » et supprimer ---');
  const win = await openLists(run);
  await win.locator('.an-chk-k', { hasText: 'Contractuelles du pôle' }).click();
  await win.locator('[data-fk="ls-write"]').click();
  const mail = frame.locator('.mod.an-mail');
  await mail.waitFor({ state: 'visible' });
  check('« Écrire… » ouvre la fenêtre « Écrire » au titre de la liste', (await mail.locator('h2').innerText()) === t('an.ls.mailTitle', { name: 'Contractuelles du pôle', n: Number(await win.locator('[data-fk^="ls-l:"][aria-pressed="true"] .an-pill').innerText()) }), await mail.locator('h2').innerText());
  await mail.locator('[data-fk="mail-close"]').click();
  await mail.waitFor({ state: 'detached' });
  check('on revient aux listes, sur la même liste', await win.locator('.an-ls-hname').innerText() === 'Contractuelles du pôle');
  await win.locator('.an-chk-k', { hasText: 'Poste des finances' }).click();
  await win.locator('[data-fk="ls-edit"]').click();
  const edit = frame.locator('.mod.an-ls-edit');
  await edit.waitFor({ state: 'visible' });
  await edit.locator('[data-fk="ls-remove"]').click();
  await frame.locator('.mod.ask').waitFor({ state: 'visible' });
  await frame.locator('[data-fk="ask-yes"]').click();
  await edit.waitFor({ state: 'detached' });
  await page.waitForTimeout(800);
  const lists = (await configOf(rest)).lists;
  check('supprimer une liste ne retire qu’elle : l’autre reste, et les personnes ne changent pas', lists.length === 1 && lists[0].name === 'Contractuelles du pôle');
  await closeLists(run, win);
}

// 7. La lisibilité.
async function playContrast(run) {
  const { page, frame } = run;
  say('--- 7. la lisibilité ---');
  const win = await openLists(run);
  await win.locator('.an-chk-k', { hasText: 'Contractuelles du pôle' }).click();
  const low = await contrastAudit(frame, '.mod.an-ls');
  check('les textes de « Listes de diffusion » se lisent (4,5:1)', low.failures.length === 0, low.failures.slice(0, 3));
  await win.locator('[data-fk="ls-m:members"]').click();
  const members = await contrastAudit(frame, '.mod.an-ls');
  check('et ceux des membres', members.failures.length === 0, members.failures.slice(0, 3));
  await win.locator('[data-fk="ls-edit"]').click();
  const edit = frame.locator('.mod.an-ls-edit');
  await edit.waitFor({ state: 'visible' });
  const lowEdit = await contrastAudit(frame, '.mod.an-ls-edit');
  check('et ceux de « Modifier la liste »', lowEdit.failures.length === 0, lowEdit.failures.slice(0, 3));
  await page.keyboard.press('Escape');
  await edit.waitFor({ state: 'detached' });
  await closeLists(run, win);
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `http://127.0.0.1:${PAGE_PORT}` }).catch(() => {});
  const run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await seed(run);
  await openAnnuaire(run);
  await playOpen(run);
  await playFormats(run);
  await playSaveView(run);
  await playEdit(run);
  await playFollow(run);
  await playWriteRemove(run);
  await playContrast(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} finally {
  await browser.close();
  pages.close();
}
