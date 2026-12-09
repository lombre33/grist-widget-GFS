// Le caviardage de l'atelier PDF (lot 4b-2 ; atelier/redact.js, atelier/moteur.js, atelier/edits.js, js/atelier/atelier-edit-*.js, atelier-save-window.js) joué dans un VRAI serveur
// Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier, avec le vrai moteur. Le PDF d'essai porte des mots secrets (un faux IBAN, des mots-clés) ; le PDF
// enregistré est relu OCTET PAR OCTET (le texte de chaque flux, décompressé) et par poppler : rien de ce qui est sous le noir n'y est, ni le texte de la page caviardée.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-atelier-redact.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. La fenêtre : l'outil « Caviarder » (huit outils, dix boutons, touche C), son mode d'emploi, tout tient à 700 × 400, contrastes.
//   2. Le geste : une zone tracée à la souris est un rectangle noir plein ; la même au clavier ; déplacer, Suppr, Annuler ; un clic en pose une ; la phrase du pied dit que la page
//      deviendra une image.
//   3. L'enregistrement : la fenêtre dit combien de pages deviennent des images et que le PDF d'origine garde ce qui était caché ; la mesure des poids marche avec des zones.
//   4. Le PDF enregistré : aucun mot secret dans aucun octet, aucun texte sur les pages caviardées, une image par page caviardée, le noir est plein, là où la fenêtre le plaçait
//      (page tournée comprise), le reste de la page est intact et lisible, la page non caviardée garde son texte sélectionnable.
import { createServer } from 'node:http';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check as report } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs, waitForNames, rowOf, contrastProblems, shot, waitFor } from './lab-pdf.mjs';
import { PDFDocument, PDFRawStream, decodePDFRawStream, StandardFonts, attachmentBytes, rowsByName, chromeFits, tiles, tool, openFromToolbar, importPdf, drawPdf, geometry, drag, near, colorBox, boxInPdf, sameBox } from './lab-atelier.mjs';

const check = (label, ok, detail = '') => report(label, ok, detail);
const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const fk = (frame, key) => frame.locator(`[data-fk="${key}"]`);
const ed = frame => frame.locator('.mod.at-ed');
const A4 = [595.28, 841.89];
const LINE_TOP = i => 110 + 22 * i;
const SECRETS = ['SECRETALPHA', 'SECRETBRAVO', 'ANNEXESECRET', 'FR7630006000011234567890189'];

// Le PDF d'essai : trois pages. La 1re : un titre et douze lignes, dont deux portent un mot secret ; la 2e : un mot secret ; la 3e : une page publique, qu'on ne touche pas.
async function makeContract(spots) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  // la largeur d'un texte lettre à lettre (widthOfTextAtSize de pdf-lib crène, ce que `drawText` n'écrit pas) : où se trouvent les mots secrets
  const advance = (text, size) => Array.from(text).reduce((sum, letter) => sum + font.widthOfTextAtSize(letter, size), 0);
  spots.a = [50 + advance('Ligne 3 : ', 12), 50 + advance('Ligne 3 : SECRETALPHA', 12)];
  spots.b = [50 + advance('Ligne 4 : code ', 12), 50 + advance('Ligne 4 : code SECRETBRAVO', 12)];
  spots.annex = [50, 50 + advance('ANNEXESECRET', 14)];
  const first = doc.addPage(A4);
  first.drawText('Contrat de prestation', { x: 50, y: A4[1] - 60 - 22, size: 22, font });
  for (let i = 0; i < 12; i++) {
    const line = i === 2 ? 'Ligne 3 : SECRETALPHA reste a livrer dans les delais convenus.' : i === 3 ? 'Ligne 4 : code SECRETBRAVO a ne pas communiquer au public.'
      : `Ligne ${i + 1} : le prestataire s'engage a livrer les documents convenus.`;
    first.drawText(line, { x: 50, y: A4[1] - LINE_TOP(i) - 11.4, size: 12, font });
  }
  first.drawText('IBAN FR7630006000011234567890189', { x: 50, y: A4[1] - 400, size: 12, font });
  const second = doc.addPage(A4);
  second.drawText('Annexe', { x: 50, y: A4[1] - 82, size: 22, font });
  second.drawText('ANNEXESECRET', { x: 50, y: A4[1] - 148 - 11.4, size: 14, font });
  const third = doc.addPage(A4);
  third.drawText('PAGEPUBLIQUE', { x: 50, y: A4[1] - 120, size: 16, font });
  return { name: 'Contrat.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

// ---------- ce que la fenêtre montre ----------

const itemsOf = frame => frame.evaluate(() => [...document.querySelectorAll('.at-ed-item')].map(group => {
  const visual = group.firstElementChild;
  return { id: group.dataset.id, label: group.getAttribute('aria-label'), tag: visual.tagName, attrs: Object.fromEntries([...visual.attributes].map(each => [each.name, each.value])),
    selected: group.classList.contains('is-selected') };
}));
const boxes = async frame => (await itemsOf(frame)).filter(item => item.tag === 'rect' && item.attrs.fill === '#000000');
const num = (item, name) => Number(item.attrs[name]);
const warn = frame => frame.locator('.at-dc-warn').textContent();
const pressedOf = (frame, key) => fk(frame, key).getAttribute('aria-pressed');

async function openEditor(run, at = 0) {
  const { page, frame } = run;
  await tiles(frame).nth(at).click();
  await tool(frame, 'edit').click();
  await ed(frame).waitFor();
  await waitFor(page, 'la page est dessinée', async () => await frame.locator('.at-ed-sheet:not([hidden])').count() === 1, 30000);
}

async function closeEditor(run) {
  await fk(run.frame, 'at-ed-done').click();
  await ed(run.frame).waitFor({ state: 'detached' });
}

// Les octets du PDF enregistré, flux décompressés compris, et le texte que pdftotext lit page par page.
function textOf(bytes, at) {
  const dir = mkdtempSync(join(tmpdir(), 'gfs-redact-'));
  writeFileSync(join(dir, 'a.pdf'), bytes);
  const run = spawnSync('pdftotext', ['-f', String(at), '-l', String(at), join(dir, 'a.pdf'), '-'], { encoding: 'utf8' });
  return run.stdout || '';
}
function imagesOf(bytes) {
  const dir = mkdtempSync(join(tmpdir(), 'gfs-redact-'));
  writeFileSync(join(dir, 'a.pdf'), bytes);
  const run = spawnSync('pdfimages', ['-list', join(dir, 'a.pdf')], { encoding: 'utf8' });
  return (run.stdout || '').split('\n').slice(2).filter(Boolean).map(row => row.trim().split(/\s+/)).map(cols => ({ page: Number(cols[0]), type: cols[2], width: Number(cols[3]),
    height: Number(cols[4]), enc: cols[8], ppi: Number(cols[12]) }));
}
async function everyByte(bytes) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false });
  const pieces = [Buffer.from(bytes).toString('latin1')];
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    try { pieces.push(Buffer.from(decodePDFRawStream(object).decode()).toString('latin1')); } catch (error) { /* un flux d'image : ses octets sont déjà dans le fichier */ }
  }
  // pdf-lib écrit le texte en chaînes hexadécimales `<53454352…> Tj` : on y ajoute leur lecture, sinon « aucun mot secret » serait vrai de tout PDF
  const hexRead = pieces.flatMap(piece => (piece.match(/<([0-9A-Fa-f\s]{4,})>/g) || []).map(one => Buffer.from(one.replace(/[<>\s]/g, ''), 'hex').toString('latin1')));
  return pieces.concat(hexRead).join('\n');
}

// ---------- 1. la fenêtre ----------

async function playWindow(run) {
  const { page, frame } = run;
  say('--- 1. la fenêtre ---');
  await rowOf(frame, 'Contrat.pdf').click();
  await openFromToolbar(frame);
  await waitFor(page, 'les 3 pages', async () => await tiles(frame).count() === 3);
  await openEditor(run);
  check('huit outils et deux gestes ; « Caviarder » est le huitième', await frame.locator('.at-ed-tool').count() === 8 && await frame.locator('.at-ed-act').count() === 2
    && await fk(frame, 'at-ed-tool-redact').count() === 1);
  const name = await fk(frame, 'at-ed-tool-redact').getAttribute('aria-label');
  check('l\'outil a son nom accessible', name === (lang === 'fr' ? 'Caviarder' : 'Redact'), name);
  check('son icône se voit (un dessin dans le bouton, assez large)', await fk(frame, 'at-ed-tool-redact').locator('svg').count() === 1
    && (await fk(frame, 'at-ed-tool-redact').boundingBox()).width >= 30);
  const rail = await frame.evaluate(() => {
    const box = document.querySelector('.at-ed-tools').getBoundingClientRect();
    const body = document.querySelector('.at-ed-body').getBoundingClientRect();
    const buttons = [...document.querySelectorAll('.at-ed-tools .btn')].map(node => node.getBoundingClientRect());
    const overlaps = buttons.some((a, i) => buttons.some((b, j) => i < j && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
    return { inside: buttons.every(each => each.left >= box.left - 1 && each.right <= box.right + 1 && each.bottom <= body.bottom + 1 && each.top >= body.top - 1), overlaps,
      n: buttons.length, rows: new Set(buttons.map(each => Math.round(each.top))).size };
  });
  check('dix boutons sur deux colonnes, dans la fenêtre, sans se chevaucher', rail.n === 10 && rail.inside && !rail.overlaps && rail.rows === 5, rail);
  await fk(frame, 'at-ed-tool-redact').click();
  check('l\'outil est pris (aria-pressed) et son mode d\'emploi est là', await pressedOf(frame, 'at-ed-tool-redact') === 'true'
    && /disparaître|disappear/.test(await frame.locator('.at-ed-props').textContent()), await frame.locator('.at-ed-props').textContent());
  check('la phrase du pied dit comment tracer', /cadre|frame/.test(await frame.locator('.mod-foot .mod-note').last().textContent()));
  const fits = await chromeFits(frame, '.mod.at-ed');
  check('la fenêtre tient dans le panneau, son cadre ne déborde pas', fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
  const problems = await contrastProblems(frame, '.mod.at-ed');
  check('contrastes de la fenêtre (4,5:1)', problems.length === 0, problems);
}

// ---------- 2. le geste ----------

async function playGesture(run) {
  const { page, frame } = run;
  say('--- 2. le geste ---');
  let g = await geometry(frame);
  // la zone A : sur « SECRETALPHA » de la ligne 3, à la souris (3 points de marge de chaque côté)
  const { a: wordA, b: wordB } = run.spots;
  const top3 = LINE_TOP(2) - 1;
  await drag(page, g, [wordA[0] - 3, top3], [wordA[1] + 3, top3 + 17]);
  let list = await boxes(frame);
  check('une zone tracée à la souris est un rectangle noir plein, choisi', list.length === 1 && list[0].selected, list);
  const a = list[0];
  check('elle est là où on l\'a tracée (à un point et demi près)', near(num(a, 'x'), wordA[0] - 3, 1.5) && near(num(a, 'y'), top3, 1.5) && near(num(a, 'width'), wordA[1] - wordA[0] + 6, 1.5)
    && near(num(a, 'height'), 17, 1.5), a.attrs);
  check('le pied dit que la page sera enregistrée comme une image', /image/.test(await warn(frame)), await warn(frame));
  check('l\'ajout se nomme (« Zone caviardée »)', a.label.includes(lang === 'fr' ? 'caviardée' : 'Redacted'), a.label);
  // la zone B : au clavier, « V » puis « C »
  await frame.locator('.at-ed-sheet').focus();
  await page.keyboard.press('v');
  check('« V » reprend l\'outil « Choisir »', await pressedOf(frame, 'at-ed-tool-select') === 'true');
  await page.keyboard.press('c');
  check('« C » prend l\'outil « Caviarder »', await pressedOf(frame, 'at-ed-tool-redact') === 'true');
  g = await geometry(frame);
  const top4 = LINE_TOP(3) - 1;
  await drag(page, g, [wordB[0] - 3, top4], [wordB[1] + 3, top4 + 17]);
  list = await boxes(frame);
  check('une seconde zone, sur « SECRETBRAVO » de la ligne 4', list.length === 2, list.length);
  const b = list.find(item => item.selected);
  // déplacer au clavier, retirer, annuler
  await page.keyboard.press('v');
  await frame.locator(`.at-ed-item[data-id="${b.id}"]`).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowDown');
  const moved = (await boxes(frame)).find(item => item.id === b.id);
  check('les flèches déplacent la zone choisie (1 point, 10 avec Maj)', near(num(moved, 'x'), num(b, 'x') + 1, 0.2) && near(num(moved, 'y'), num(b, 'y') + 10, 0.2), [b.attrs, moved.attrs]);
  await page.keyboard.press('Delete');
  check('Suppr retire la zone choisie', (await boxes(frame)).length === 1);
  await page.keyboard.press('Control+z');
  check('Ctrl + Z la ramène, là où elle était', (await boxes(frame)).length === 2);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Shift+ArrowUp');
  const back = (await boxes(frame)).find(item => item.id === b.id);
  check('remise à sa place (les deux flèches contraires)', near(num(back, 'x'), num(b, 'x'), 0.2) && near(num(back, 'y'), num(b, 'y'), 0.2), [b.attrs, back.attrs]);
  // un clic pose une zone d'une ligne de texte
  await frame.locator('.at-ed-sheet').focus();
  await page.keyboard.press('c');
  g = await geometry(frame);
  await page.mouse.click(...g.at(400, 600));
  list = await boxes(frame);
  const clicked = list.find(item => item.selected);
  check('un clic pose une zone de 160 × 16 points, centrée sur le clic', list.length === 3 && near(num(clicked, 'width'), 160, 0.5) && near(num(clicked, 'height'), 16, 0.5)
    && near(num(clicked, 'x') + 80, 400, 1) && near(num(clicked, 'y') + 8, 600, 1), clicked && clicked.attrs);
  await page.keyboard.press('Control+z');
  check('« Annuler » retire la zone posée d\'un clic', (await boxes(frame)).length === 2);
  await shot(frame, `atelier-caviarder-${lang}-${scheme}`);
  const problems = await contrastProblems(frame, '.mod.at-ed');
  check('contrastes avec des zones posées (4,5:1)', problems.length === 0, problems);
  await closeEditor(run);
  // la grille montre le noir : le centre de la zone A dans la vignette de la page 1
  const seen = await waitFor(page, 'la vignette montre le noir', async () => {
    const pixel = await frame.evaluate(({ x, y, w, h }) => {
      const canvas = document.querySelectorAll('.at-line')[0].querySelectorAll('.at-page canvas.at-th')[0];
      if (!canvas || canvas.width < 2) return null;
      const data = canvas.getContext('2d').getImageData(Math.floor((x / w) * canvas.width), Math.floor((y / h) * canvas.height), 1, 1).data;
      return [data[0], data[1], data[2]];
    }, { x: (wordA[0] + wordA[1]) / 2, y: top3 + 8, w: A4[0], h: A4[1] });
    return pixel && pixel.every(value => value < 60) ? pixel : null;
  }, 20000);
  check('la vignette de la page 1 montre déjà le noir sur la zone', Boolean(seen), seen);
}

// ---------- 3. la page 2, tournée ; l'enregistrement ----------

async function playSave(run) {
  const { page, frame } = run;
  say('--- 3. l\'enregistrement ---');
  await openEditor(run, 1);
  await fk(frame, 'at-ed-tool-redact').click();
  const g = await geometry(frame);
  await drag(page, g, [run.spots.annex[0] - 3, 146], [run.spots.annex[1] + 3, 166]);
  check('une zone sur « ANNEXESECRET » de la page 2', (await boxes(frame)).length === 1);
  await closeEditor(run);
  await tiles(frame).nth(1).click();
  await tool(frame, 'rotateRight').click();
  await page.waitForTimeout(500);
  // les poids se mesurent avec des zones (la page caviardée n'est refaite qu'une fois pour les quatre poids)
  await tool(frame, 'compress').click();
  await frame.locator('.mod.at-cp').waitFor();
  await waitFor(page, 'les quatre poids sont mesurés', async () => (await frame.locator('.at-cp-row').allTextContents()).length === 4
    && (await frame.locator('.at-cp-row').allTextContents()).every(text => /\d+(,\d+)? (Ko|Mo|KB|MB)/.test(text)), 120000);
  const rows = await frame.locator('.at-cp-row').allTextContents();
  check('la mesure des poids marche avec des pages caviardées : quatre poids lus, et les deux images des pages sont vues (le gain se compte)', rows.length === 4 && rows.every(text => /\d/.test(text))
    && !/aucune image|no image/.test(rows[1]) && /2 images?/.test(rows.join(' ')), rows);
  await page.keyboard.press('Escape');
  await frame.locator('.mod.at-cp').waitFor({ state: 'detached' });
  await frame.locator('[data-fk="at-save"]').click();
  await frame.locator('.at-save').waitFor();
  const note = await fk(frame, 'at-save-redacted').textContent();
  check('la fenêtre dit combien de pages deviennent des images et que le PDF d\'origine garde ce qui était caché', lang === 'fr'
    ? /2 pages caviardées deviennent une image/.test(note) && /d’origine/.test(note) : /2 redacted pages become an image/.test(note) && /original PDF/.test(note), note);
  const fits = await chromeFits(frame, '.mod.at-save');
  check('la fenêtre d\'enregistrement tient à 700 × 400 avec cette phrase', fits.inPanel && fits.overflowing.length === 0 && fits.cut.length === 0, fits);
  const problems = await contrastProblems(frame, '.mod.at-save');
  check('contrastes de la fenêtre d\'enregistrement (4,5:1)', problems.length === 0, problems);
  await shot(frame, `atelier-caviarder-enregistrer-${lang}-${scheme}`);
  await frame.locator('[data-fk="at-save-name"]').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Contrat-caviarde.pdf');
  await frame.locator('[data-fk="at-save-confirm"]').click();
  await frame.locator('.at-save').waitFor({ state: 'detached', timeout: 180000 });
}

// ---------- 4. le PDF enregistré ----------

async function playSaved(run) {
  const { frame } = run;
  say('--- 4. le PDF enregistré ---');
  await waitForNames(frame, ['Contrat-caviarde.pdf', 'Contrat.pdf']);
  const rows = await rowsByName(run);
  const saved = await attachmentBytes(run, rows['Contrat-caviarde.pdf'].Content[1]);
  writeFileSync(`/tmp/redact-saved-${lang}-${scheme}.pdf`, saved);
  const doc = await PDFDocument.load(saved, { updateMetadata: false });
  check('trois pages', doc.getPageCount() === 3);
  const everything = await everyByte(saved);
  const found = SECRETS.filter(word => everything.includes(word));
  check('AUCUN mot secret dans aucun octet du PDF (fichier brut et flux décompressés)', found.length === 0, found);
  check('rien non plus du texte de la page 1 caviardée (« prestataire » n\'est nulle part)', !/prestataire/.test(everything) && !/Contrat de prestation/.test(everything));
  const texts = [1, 2, 3].map(at => textOf(saved, at));
  check('pas un mot de texte sur les pages 1 et 2 (des images)', texts[0].trim() === '' && texts[1].trim() === '', texts.slice(0, 2));
  check('la page 3, non caviardée, garde son texte sélectionnable', /PAGEPUBLIQUE/.test(texts[2]), texts[2]);
  const pics = imagesOf(saved);
  check('une image JPEG par page caviardée, à 200 points par pouce, aucune sur la page 3', pics.length === 2 && pics.every(one => one.type === 'image' && one.enc === 'jpeg' && near(one.ppi, 200, 3)) && pics[0].page === 1
    && pics[1].page === 2, pics);
  check('le fichier ne pèse pas une fortune (moins de 1,5 Mo pour deux pages en images)', saved.length < 1.5 * 1024 * 1024, saved.length);
  // le noir est plein et là où la fenêtre le plaçait
  const png = drawPdf(saved, 1);
  const { a: wordA, b: wordB, annex } = run.spots;
  const topA = LINE_TOP(2) - 1;
  const topB = LINE_TOP(3) - 1;
  const ints = list => list.map(Math.round);
  const dark = (x0, y0, x1, y1, tolerance = 110) => colorBox(png, [0, 0, 0], tolerance, ints([x0, y0, x1, y1])).n;
  const share = (x0, y0, x1, y1) => dark(x0, y0, x1, y1, 70) / (Math.round(x1 - x0) * Math.round(y1 - y0));
  const aFill = share(wordA[0] - 2, topA + 1, wordA[1] + 2, topA + 16);
  const bFill = share(wordB[0] - 2, topB + 1, wordB[1] + 2, topB + 16);
  check('le noir est plein sur la zone A et sur la zone B (au moins 97 % de pixels noirs, de bord à bord du mot)', aFill > 0.97 && bFill > 0.97, [aFill, bFill]);
  const above = share(wordA[0] + 4, topA - 3, wordA[1] - 4, topA - 1);
  const below = share(wordA[0] + 4, topA + 18, wordA[1] - 4, topA + 20);
  check('et il s\'arrête à la zone : rien de noir juste au-dessus ni juste dessous', above < 0.15 && below < 0.15, [above, below]);
  // le reste de la ligne et de la page est intact, lisible
  check('le reste de la ligne 3 est là : « Ligne 3 : » avant le noir, la fin après', dark(50, LINE_TOP(2) + 1, wordA[0] - 5, LINE_TOP(2) + 13) > 25 && dark(wordA[1] + 6, LINE_TOP(2) + 1, 460, LINE_TOP(2) + 13) > 150);
  check('les autres lignes et le titre sont intacts (de l\'encre sur chacune)', [0, 1, 4, 5, 11].every(i => dark(50, LINE_TOP(i) + 1, 460, LINE_TOP(i) + 13) > 200) && dark(50, 60, 300, 85) > 300);
  const ibanDark = dark(50, 400 - 12, 300, 400 + 2);
  check('l\'IBAN, non couvert (plus bas), est là en image mais plus en texte', ibanDark > 100 && !everything.includes('FR76'), ibanDark);
  // la page 2, tournée d'un quart de tour à droite dans l'atelier : la zone la suit
  const x0 = annex[0] - 3;
  const x1 = annex[1] + 3;
  const turned = [A4[1] - 166, x0, A4[1] - 146, x1]; // (x, y) devient (H − y, x) pour un quart de tour à droite
  const second = boxInPdf(drawPdf(saved, 2), '#000000', ints([turned[0] - 8, turned[1] - 8, turned[2] + 8, turned[3] + 8]));
  check('sur la page 2 tournée dans l\'atelier, la zone est tournée avec elle, au point près (2,5)', sameBox(second.box, turned, 2.5), [second.box, turned]);
  const original = await attachmentBytes(run, rows['Contrat.pdf'].Content[1]);
  check('le PDF d\'origine n\'a pas bougé (il garde ses secrets : la fenêtre l\'a dit)', (await everyByte(original)).includes('SECRETALPHA') && /SECRETBRAVO/.test(textOf(original, 1)));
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
  run.spots = {};
  run.file = await makeContract(run.spots);
  await importPdf(run.page, run.frame, run.file);
  await run.frame.locator('.mod.ask').waitFor();
  await run.frame.locator('[data-fk="ask-yes"]').click();
  check('Contrat.pdf est dans l\'explorateur', JSON.stringify(await waitForNames(run.frame, ['Contrat.pdf'])) === '["Contrat.pdf"]');
  await playWindow(run);
  await playGesture(run);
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
