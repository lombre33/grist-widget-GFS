// Remplir un formulaire dans l'atelier PDF (lot 4c ; atelier/forms.js, atelier/moteur.js, js/atelier/atelier-form-*.js, atelier-save-window.js) joué dans un VRAI serveur Grist
// (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier, avec le vrai moteur. Le PDF d'essai est un vrai formulaire (champ texte, champ prérempli, champ à
// plusieurs lignes, case, boutons radio, liste, champ en lecture seule) ; le PDF enregistré est relu par poppler, par pdf-lib et en pixels.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-atelier-form.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. La fenêtre : le bouton « Remplir le formulaire » et sa touche F, les champs posés sur la page, le curseur dans le premier, tout tient à 700 × 400, contrastes.
//   2. La frappe : taper, Tab, Entrée, la case, le bouton radio, la liste ; les lettres que la police ne trace pas sont signalées ; un champ en lecture seule est grisé et dit pourquoi.
//   3. Les pages : page suivante et retour gardent ce qui est rempli ; une page sans champ le dit et propose « Modifier la page ».
//   4. L'enregistrement : la fenêtre dit combien de champs sont remplis et que le formulaire est aplati ; elle tient à 700 × 400.
//   5. Le PDF enregistré : tout ce qui a été rempli est écrit, plus aucun champ ni renvoi cassé, la case est cochée, le bon bouton radio est plein ; le PDF d'origine n'a pas bougé.
import { createServer } from 'node:http';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check as report } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs, waitForNames, rowOf, contrastProblems, shot, waitFor } from './lab-pdf.mjs';
import { PDFDocument, StandardFonts, attachmentBytes, rowsByName, chromeFits, tiles, tool, openFromToolbar, importPdf, drawPdf, colorBox } from './lab-atelier.mjs';

const check = (label, ok, detail = '') => report(label, ok, detail);
const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const fk = (frame, key) => frame.locator(`[data-fk="${key}"]`);
const win = frame => frame.locator('.mod.at-fm');
const field = (frame, name) => frame.locator(`.at-fm-box[data-name="${name}"] .at-fm-input`);
const A4 = [595.28, 841.89];
// Les champs de la page 1 : [nom, x, haut, largeur, hauteur] (points, origine en haut à gauche).
const FIELDS = { nom: [140, 100, 220, 20], prenom: [140, 135, 220, 20], remarques: [140, 170, 300, 60], accord: [140, 250, 14, 14], madame: [140, 280, 14, 14],
  monsieur: [240, 280, 14, 14], ville: [140, 310, 160, 20], fixe: [140, 345, 160, 20] };

// Le PDF d'essai : trois pages. La 1re : un vrai formulaire ; la 2e : un champ ; la 3e : aucun champ.
async function makeForm() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const form = doc.getForm();
  const one = doc.addPage(A4);
  const at = ([x, top, w, h]) => ({ x, y: A4[1] - top - h, width: w, height: h });
  one.drawText('Formulaire d\'inscription', { x: 50, y: A4[1] - 70, size: 20, font });
  const label = (text, top) => one.drawText(text, { x: 50, y: A4[1] - top - 14, size: 11, font });
  [['Nom', 100], ['Prénom', 135], ['Remarques', 170], ['J\'accepte', 250], ['Civilité', 280], ['Ville', 310], ['Fixe', 345]].forEach(([text, top]) => label(text, top));
  form.createTextField('identite.nom').addToPage(one, at(FIELDS.nom));
  const prenom = form.createTextField('identite.prenom');
  prenom.setText('Camille');
  prenom.addToPage(one, at(FIELDS.prenom));
  const notes = form.createTextField('remarques');
  notes.enableMultiline();
  notes.addToPage(one, at(FIELDS.remarques));
  form.createCheckBox('accord').addToPage(one, at(FIELDS.accord));
  const radio = form.createRadioGroup('civilite');
  radio.addOptionToPage('madame', one, at(FIELDS.madame));
  radio.addOptionToPage('monsieur', one, at(FIELDS.monsieur));
  const city = form.createDropdown('ville');
  city.addOptions(['Paris', 'Lyon', 'Brest']);
  city.addToPage(one, at(FIELDS.ville));
  const fixed = form.createTextField('fixe');
  fixed.setText('verrouillé');
  fixed.enableReadOnly();
  fixed.addToPage(one, at(FIELDS.fixe));
  const two = doc.addPage(A4);
  two.drawText('Seconde page', { x: 50, y: A4[1] - 70, size: 20, font });
  form.createTextField('seconde').addToPage(two, at([140, 100, 200, 20]));
  const three = doc.addPage(A4);
  three.drawText('PAGESANSCHAMP', { x: 50, y: A4[1] - 120, size: 16, font });
  return { name: 'Formulaire.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save({ useObjectStreams: false })) };
}

function poppler(tool, args, bytes) {
  const dir = mkdtempSync(join(tmpdir(), 'gfs-form-'));
  writeFileSync(join(dir, 'a.pdf'), bytes);
  const run = spawnSync(tool, [...args, join(dir, 'a.pdf'), ...(tool === 'pdftotext' ? ['-'] : [])], { encoding: 'utf8' });
  return { out: run.stdout || '', err: run.stderr || '' };
}
const textOf = (bytes, at) => poppler('pdftotext', ['-f', String(at), '-l', String(at)], bytes).out.replace(/\s+/g, ' ');
const noteOf = frame => fk(frame, 'at-fm-note').textContent();
const focused = frame => frame.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label'));

async function openForm(run, at = 0) {
  const { page, frame } = run;
  await tiles(frame).nth(at).click();
  await tool(frame, 'form').click();
  await win(frame).waitFor();
  // « La page se dessine… » est aussi une phrase de `.at-ed-msg` : la page est prête quand la feuille paraît, ou quand la phrase n'est plus celle de l'attente.
  await waitFor(page, 'la page est dessinée', async () => await win(frame).locator('.at-ed-sheet:not([hidden])').count() === 1
    || !/se dessine|Drawing the page/i.test(await win(frame).locator('.at-ed-msg p').first().textContent({ timeout: 500 }).catch(() => 'se dessine')), 30000);
}

async function closeForm(run) {
  await fk(run.frame, 'at-fm-done').click();
  await win(run.frame).waitFor({ state: 'detached' });
}

// ---------- 1. la fenêtre ----------

async function playWindow(run) {
  const { page, frame } = run;
  say('--- 1. la fenêtre ---');
  await rowOf(frame, 'Formulaire.pdf').click();
  await openFromToolbar(frame);
  await waitFor(page, 'les 3 pages', async () => await tiles(frame).count() === 3);
  const bar = await chromeFits(frame, '.mod.at');
  check('l\'atelier tient à 700 × 400 avec son bouton de plus', bar.inPanel && bar.overflowing.length === 0 && bar.cut.length === 0, bar);
  check('le bouton « Remplir le formulaire » est là, avec son nom, son icône', await tool(frame, 'form').count() === 1 && await tool(frame, 'form').locator('svg').count() === 1
    && (await tool(frame, 'form').getAttribute('title')) === (lang === 'fr' ? 'Remplir le formulaire' : 'Fill in the form'), await tool(frame, 'form').getAttribute('title'));
  await tiles(frame).nth(0).click();
  await page.keyboard.press('f');
  await win(frame).waitFor();
  await waitFor(page, 'la page est dessinée', async () => await win(frame).locator('.at-ed-sheet:not([hidden])').count() === 1, 30000);
  check('la touche F ouvre la fenêtre', true);
  await waitFor(page, 'les champs sont posés', async () => await frame.locator('.at-fm-box').count() === 8, 10000);
  check('huit champs sur la page : le texte, le prérempli, les lignes, la case, deux boutons radio, la liste, le champ verrouillé', await frame.locator('.at-fm-box').count() === 8);
  check('le curseur est dans le premier champ qu\'on peut remplir', await focused(frame) === 'identite.nom', await focused(frame));
  check('le champ prérempli montre sa valeur', await field(frame, 'identite.prenom').inputValue() === 'Camille');
  const font = await field(frame, 'identite.nom').evaluate(node => parseFloat(getComputedStyle(node).fontSize));
  check('les lettres du champ se lisent (10 pixels ou plus)', font >= 10, font);
  const sizes = await frame.evaluate(() => [...document.querySelectorAll('.at-fm-box')].map(box => { const r = box.getBoundingClientRect(); const s = document.querySelector('.at-ed-sheet').getBoundingClientRect(); return { n: box.dataset.name, inside: r.left >= s.left - 1 && r.top >= s.top - 1 && r.right <= s.right + 1 && r.bottom <= s.bottom + 1 }; }));
  check('chaque champ est sur la page', sizes.every(one => one.inside), sizes.filter(one => !one.inside));
  const fits = await chromeFits(frame, '.mod.at-fm');
  check('la fenêtre tient dans le panneau, son cadre ne déborde pas', fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
  const problems = await contrastProblems(frame, '.mod.at-fm');
  check('contrastes de la fenêtre (4,5:1)', problems.length === 0, problems);
  await shot(frame, `atelier-formulaire-${lang}-${scheme}`);
}

// ---------- 2. la frappe ----------

async function playTyping(run) {
  const { page, frame } = run;
  say('--- 2. la frappe ---');
  await field(frame, 'identite.nom').click();
  await page.keyboard.type('Éloïse Œuvre');
  check('on tape dans un champ texte (accents et œ compris)', await field(frame, 'identite.nom').inputValue() === 'Éloïse Œuvre');
  check('la phrase du pied compte les champs remplis', /1 champ rempli|1 field filled/.test(await noteOf(frame)), await noteOf(frame));
  await page.keyboard.press('Enter');
  check('Entrée passe au champ suivant', await focused(frame) === 'identite.prenom', await focused(frame));
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Zoé');
  check('on remplace le texte d\'un champ prérempli', await field(frame, 'identite.prenom').inputValue() === 'Zoé');
  await page.keyboard.type('日');
  check('une lettre que la police ne trace pas est signalée, en rouge, pendant la frappe', /« \?? »|“\?”/.test(await fk(frame, 'at-fm-warn').textContent()) || /\?/.test(await fk(frame, 'at-fm-warn').textContent()), await fk(frame, 'at-fm-warn').textContent());
  await page.keyboard.press('Backspace');
  check('le signalement disparaît avec la lettre', (await fk(frame, 'at-fm-warn').textContent()) === '');
  await page.keyboard.press('Tab');
  check('Tab passe au champ suivant, dans l\'ordre de lecture', await focused(frame) === 'remarques', await focused(frame));
  await page.keyboard.type('ligne 1');
  await page.keyboard.press('Enter');
  await page.keyboard.type('ligne 2');
  check('Entrée coupe une ligne dans un champ à plusieurs lignes', await field(frame, 'remarques').inputValue() === 'ligne 1\nligne 2', await field(frame, 'remarques').inputValue());
  await page.keyboard.press('Tab');
  check('Tab arrive sur la case', await focused(frame) === 'accord', await focused(frame));
  await page.keyboard.press('Space');
  check('Espace coche la case', await field(frame, 'accord').isChecked());
  await frame.locator('.at-fm-box[data-option="monsieur"] .at-fm-input').click();
  check('un clic choisit un bouton radio, l\'autre reste vide', await frame.locator('.at-fm-box[data-option="monsieur"] input').isChecked()
    && !await frame.locator('.at-fm-box[data-option="madame"] input').isChecked());
  await page.keyboard.press('Tab');
  check('Tab arrive sur la liste', await focused(frame) === 'ville', await focused(frame));
  await page.keyboard.type('Ly');
  check('on choisit dans la liste au clavier', await field(frame, 'ville').inputValue() === 'Lyon', await field(frame, 'ville').inputValue());
  check('la phrase du pied compte six champs remplis et dit que le formulaire sera aplati', /6 champs remplis/.test(await noteOf(frame)) && /aplati/.test(await noteOf(frame))
    || /6 fields filled/.test(await noteOf(frame)) && /flattened/.test(await noteOf(frame)), await noteOf(frame));
  const lock = frame.locator('.at-fm-box.is-off .at-fm-lock');
  check('le champ en lecture seule est grisé (en pointillés), jamais caché', await lock.count() === 1 && (await lock.getAttribute('aria-disabled')) === 'true');
  await lock.click({ force: true });
  check('un clic dit pourquoi', /lecture seule|read-only/.test(await noteOf(frame)), await noteOf(frame));
  await shot(frame, `atelier-formulaire-rempli-${lang}-${scheme}`);
}

// ---------- 3. les pages ----------

async function playPages(run) {
  const { page, frame } = run;
  say('--- 3. les pages ---');
  await fk(frame, 'at-fm-next').click();
  await waitFor(page, 'la page 2 arrive', async () => await frame.locator('.at-fm-box[data-name="seconde"]').count() === 1, 20000);
  check('la page suivante montre son champ', await frame.locator('.at-fm-box').count() === 1);
  await field(frame, 'seconde').click();
  await page.keyboard.type('deux');
  await fk(frame, 'at-fm-prev').click();
  await waitFor(page, 'la page 1 revient', async () => await frame.locator('.at-fm-box').count() === 8, 20000);
  check('revenir garde ce qui est rempli', await field(frame, 'identite.nom').inputValue() === 'Éloïse Œuvre' && await field(frame, 'ville').inputValue() === 'Lyon'
    && await field(frame, 'accord').isChecked());
  await page.keyboard.press('Escape');
  await win(frame).waitFor({ state: 'detached' });
  check('Échap ferme la fenêtre', true);
  // une page sans champ
  await openForm(run, 2);
  check('une page sans champ le dit', /aucun champ|no form field/.test(await win(frame).locator('.at-ed-msg').textContent()), await win(frame).locator('.at-ed-msg').textContent());
  await fk(frame, 'at-fm-add').click();
  await frame.locator('.mod.at-ed').waitFor();
  check('et propose « Modifier la page »', true);
  await fk(frame, 'at-ed-done').click();
  await frame.locator('.mod.at-ed').waitFor({ state: 'detached' });
}

// ---------- 4. l'enregistrement ----------

async function playSave(run) {
  const { page, frame } = run;
  say('--- 4. l\'enregistrement ---');
  await page.waitForTimeout(500);
  await frame.locator('[data-fk="at-save"]').click();
  await frame.locator('.at-save').waitFor();
  const note = await fk(frame, 'at-save-filled').textContent();
  check('la fenêtre compte les champs remplis et dit que le formulaire est aplati, le PDF d\'origine intact', lang === 'fr'
    ? /7 champs remplis/.test(note) && /aplati/.test(note) && /d’origine/.test(note) : /7 fields filled/.test(note) && /flattened/.test(note) && /original PDF/.test(note), note);
  const fits = await chromeFits(frame, '.mod.at-save');
  check('la fenêtre d\'enregistrement tient à 700 × 400', fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
  const problems = await contrastProblems(frame, '.mod.at-save');
  check('contrastes de la fenêtre d\'enregistrement (4,5:1)', problems.length === 0, problems);
  await shot(frame, `atelier-formulaire-enregistrer-${lang}-${scheme}`);
  await frame.locator('[data-fk="at-save-name"]').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Formulaire-rempli.pdf');
  await frame.locator('[data-fk="at-save-confirm"]').click();
  await frame.locator('.at-save').waitFor({ state: 'detached', timeout: 180000 });
}

// ---------- 5. le PDF enregistré ----------

const dark = (png, [x, top, w, h]) => colorBox(png, [0, 0, 0], 120, [Math.round(x), Math.round(top), Math.round(x + w), Math.round(top + h)]).n;

async function playSaved(run) {
  const { frame } = run;
  say('--- 5. le PDF enregistré ---');
  await waitForNames(frame, ['Formulaire-rempli.pdf', 'Formulaire.pdf']);
  const rows = await rowsByName(run);
  const saved = await attachmentBytes(run, rows['Formulaire-rempli.pdf'].Content[1]);
  const original = await attachmentBytes(run, rows['Formulaire.pdf'].Content[1]);
  writeFileSync(`/tmp/form-saved-${lang}-${scheme}.pdf`, saved);
  const doc = await PDFDocument.load(saved, { updateMetadata: false });
  check('trois pages', doc.getPageCount() === 3);
  const first = textOf(saved, 1);
  for (const word of ['Éloïse Œuvre', 'Zoé', 'ligne 1', 'ligne 2', 'Lyon', 'verrouillé']) check(`« ${word} » est écrit dans la page 1`, first.includes(word), first);
  check('la valeur d\'avant (« Camille ») est remplacée', !first.includes('Camille'), first);
  check('« deux » est écrit dans la page 2', textOf(saved, 2).includes('deux'), textOf(saved, 2));
  check('la page 3 est intacte', textOf(saved, 3).includes('PAGESANSCHAMP'));
  check('le PDF enregistré n\'a plus aucun champ', doc.getForm().getFields().length === 0);
  const probe = poppler('pdfinfo', [], saved);
  check('aucun lecteur ne signale un fichier abîmé (poppler : pas une erreur de syntaxe)', !/Syntax Error|Internal Error/.test(probe.err + probe.out), probe.err);
  const after = drawPdf(saved, 1);
  const before = drawPdf(original, 1);
  const tick = dark(after, FIELDS.accord) - dark(before, FIELDS.accord);
  check('la case est cochée (de l\'encre de plus dans sa boîte)', tick >= 8, tick);
  const dot = (name) => dark(after, FIELDS[name]) - dark(before, FIELDS[name]);
  check('le bouton radio « monsieur » est plein, « madame » reste vide', dot('monsieur') >= 8 && dot('madame') <= 2, [dot('monsieur'), dot('madame')]);
  check('le texte tient dans son champ (de l\'encre dans le champ du nom)', dark(after, FIELDS.nom) - dark(before, FIELDS.nom) >= 60, dark(after, FIELDS.nom) - dark(before, FIELDS.nom));
  // le PDF d'origine n'a pas bougé : ses champs et ses valeurs sont là
  const origin = await PDFDocument.load(original, { updateMetadata: false });
  const originForm = origin.getForm();
  check('le PDF d\'origine garde ses huit champs et sa valeur « Camille »', originForm.getFields().length === 8 && originForm.getTextField('identite.prenom').getText() === 'Camille'
    && originForm.getTextField('identite.nom').getText() === undefined, originForm.getFields().length);
}

// ---------- 0. ----------

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  run.file = await makeForm();
  await importPdf(run.page, run.frame, run.file);
  await run.frame.locator('.mod.ask').waitFor();
  await run.frame.locator('[data-fk="ask-yes"]').click();
  check('Formulaire.pdf est dans l\'explorateur', JSON.stringify(await waitForNames(run.frame, ['Formulaire.pdf'])) === '["Formulaire.pdf"]');
  await playWindow(run);
  await playTyping(run);
  await playPages(run);
  await playSave(run);
  await playSaved(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  if (run) say('Ce que GFS a dit dans la console :', run.problems);
  throw error;
} finally {
  await browser.close();
  pages.close();
}
