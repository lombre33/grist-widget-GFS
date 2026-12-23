// La fenêtre « Adresses à autoriser » (réglages ; demande du porteur du 23/12, « inclus-tu dans le kit les url à whitelist ? » ; choix « liste + fenêtre ») dans un VRAI Grist (grist-static,
// `REPO_DIR="$(realpath ../..)" node lab-server.mjs &` d'abord), à 700 × 400, à la vraie souris et au vrai clavier. LAB_LANG=fr|en, LAB_SCHEME=light|dark.
//   1. « Adresses à autoriser… » est une ligne du menu « Réglages », jamais grisée ; un clic ouvre la fenêtre (titre, phrase, deux blocs) ;
//   2. chaque adresse de la liste du kit est là, avec ce qu'elle sert à faire ; le site de GFS (la page elle-même) est la première ; aucune adresse n'est écrite deux fois ;
//   3. la fenêtre tient dans 700 × 400, son titre et ses boutons restent en place pendant que le contenu défile, rien ne sort de côté, les textes ont le contraste voulu (4,5:1) ;
//   4. un seul bouton bleu (« Copier la liste »), « Fermer » neutre, à droite ; le clavier part sur « Copier la liste », Tab tourne dans la fenêtre ;
//   5. (LAB_COPY=refused : l'API et la copie par le champ refusent) « Copier la liste » ne finit jamais en impasse : la liste est dans le presse-papiers, ou affichée en texte sélectionné avec la phrase qui le dit ; le texte est celui de la fenêtre ;
//   6. un clic sur le voile ne ferme rien ; Échap ferme et rend le clavier au bouton « Réglages » ;
//   7. à 480 px de large : une adresse par ligne, ce qu'elle sert à faire dessous, rien ne déborde ; aucun avertissement ni erreur de GFS dans la console.
import { startLab } from './lab-setup.mjs';
import { say, check, contrastAudit } from './lab-common.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { Adresses } from '../kit/js/adresses.js';
import { ROW, settingsButton, settingsRows, openSettings } from './reglages-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const run = `adresses-${lang}-${scheme}${process.env.LAB_COPY === 'refused' ? '-refus' : ''}`;
const { t } = createI18n(lang);

const lab = await startLab({ lang, colorScheme: scheme, probes: false });
const { page } = lab;
const problems = [];
page.on('console', m => { if ((m.type() === 'warning' || m.type() === 'error') && /GFS/.test(m.text())) problems.push(m.text().slice(0, 200)); });
await lab.context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
const frame = lab.frame;
// La première fenêtre que GFS ouvre est « Apps et extensions » : la personne la ferme (Échap) pour arriver à l'explorateur.
await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await page.keyboard.press('Escape');
await frame.locator('.mod').waitFor({ state: 'detached' }).catch(() => {});
await page.waitForTimeout(600);
await lab.fitPanel(frame, 700, 400);

// Ce que la fenêtre montre.
const read = () => frame.evaluate(() => {
  const clean = node => (node ? node.textContent.replace(/\s+/g, ' ').trim() : null);
  const win = document.querySelector('.mod.ad');
  if (!win) return null;
  const btn = node => ({ text: clean(node), primary: node.classList.contains('primary'), right: Math.round(win.getBoundingClientRect().right - node.getBoundingClientRect().right) });
  return {
    title: clean(win.querySelector('h2')), lead: clean(win.querySelector('.ad-lead')), sections: [...win.querySelectorAll('.ad-sec')].map(sec => clean(sec.querySelector('h3'))),
    rows: [...win.querySelectorAll('.ad-row')].map(row => ({ id: row.dataset.id, hosts: [...row.querySelectorAll('code')].map(clean), what: clean(row.querySelector('.ad-what')), section: clean(row.closest('.ad-sec').querySelector('h3')) })),
    buttons: [...win.querySelectorAll('.mod-foot .btn')].map(btn), focus: document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.fk : null,
    state: win.querySelector('.ad-state').hidden ? null : clean(win.querySelector('.ad-state')), ok: clean(win.querySelector('.ad-ok')) || null, field: win.querySelector('.ad-field').hidden ? null : win.querySelector('.ad-field').value,
    fieldSelected: (() => { const field = win.querySelector('.ad-field'); return !field.hidden && field.selectionStart === 0 && field.selectionEnd === field.value.length; })(),
  };
});
const fits = () => frame.evaluate(() => {
  const mod = document.querySelector('.mod.ad');
  const box = mod.getBoundingClientRect();
  const head = mod.querySelector('.mod-head').getBoundingClientRect();
  const foot = mod.querySelector('.mod-foot').getBoundingClientRect();
  const outside = [...mod.querySelectorAll('.ad-body *, .mod-head *, .mod-foot *')].filter(node => { const at = node.getBoundingClientRect(); return at.width > 0 && (at.right > box.right + 1 || at.left < box.left - 1); }).map(node => node.className || node.tagName);
  const body = mod.querySelector('.ad-body');
  return { inPanel: box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth && box.bottom <= window.innerHeight, sticky: head.bottom <= foot.top + 1 && foot.bottom <= box.bottom + 1 && head.top >= box.top - 1,
    outside, scrolls: body.scrollHeight > body.clientHeight, box: [Math.round(box.width), Math.round(box.height)] };
});

say('--- le menu « Réglages » ---');
await openSettings(frame);
const rows = settingsRows(frame);
const labels = await rows.evaluateAll(nodes => nodes.map(node => ({ text: node.textContent.trim(), greyed: node.getAttribute('aria-disabled') === 'true', icon: Boolean(node.querySelector('svg')) })));
check(`la ligne « ${t('addr.menu')} » est au rang prévu, jamais grisée, avec son icône`, labels[ROW.addresses] && labels[ROW.addresses].text.startsWith(t('addr.menu')) && !labels[ROW.addresses].greyed && labels[ROW.addresses].icon, labels);
await rows.nth(ROW.addresses).click();
await frame.locator('.mod.ad').waitFor({ timeout: 10000 });

say('--- la fenêtre ---');
const seen = await read();
check('le titre, la phrase et les deux blocs, dans la langue choisie', seen.title === t('addr.title') && seen.lead === t('addr.intro') && seen.sections.join('|') === [t('addr.sec.must'), t('addr.sec.optional')].join('|'), seen);
const hosts = seen.rows.flatMap(row => row.hosts);
check('chaque adresse de la liste du kit est là, une seule fois', Adresses.hotes().every(host => hosts.filter(each => each === host).length === 1) && new Set(hosts).size === hosts.length, hosts);
check('le site de GFS (la page elle-même) est la première ligne, dans le bloc à autoriser', seen.rows[0].id === 'site' && seen.rows[0].section === t('addr.sec.must') && seen.rows[0].hosts[0] === new URL(page.url()).hostname, seen.rows[0]);
check('chaque ligne dit ce qu\'elle sert à faire, dans la langue choisie, sans clé ni nom de suite resté à écrire', seen.rows.every(row => row.what && !row.what.startsWith('addr.') && !/[{}]/.test(row.what)), seen.rows.map(row => row.what));
check('les fonctions facultatives (fond de carte, vidéos, agendas) sont dans le second bloc, les bibliothèques dans le premier', seen.rows.filter(row => ['fond-de-carte', 'videos', 'agendas'].includes(row.id)).every(row => row.section === t('addr.sec.optional')) && seen.rows.find(row => row.id === 'bibliotheques').section === t('addr.sec.must'), seen.rows.map(row => [row.id, row.section]));
const box = await fits();
check('la fenêtre tient dans 700 × 400, titre et boutons en place, rien ne sort de côté', box.inPanel && box.sticky && box.outside.length === 0, box);
say(`  fenêtre : ${box.box.join(' × ')} px, le contenu défile : ${box.scrolls}`);
const contrast = await contrastAudit(frame, '.mod.ad');
check('les textes ont le contraste voulu (4,5:1 au moins)', contrast.failures.length === 0 && contrast.seen > 10, contrast);
check('un seul bouton bleu (« Copier la liste »), « Fermer » neutre et le dernier, contre le bord droit', seen.buttons.length === 2 && seen.buttons[0].primary && seen.buttons[0].text === t('addr.copy') && !seen.buttons[1].primary && seen.buttons[1].text === t('addr.close') && seen.buttons[1].right <= 20, seen.buttons);
check('le clavier est sur « Copier la liste »', seen.focus === 'addr-copy', seen.focus);
for (let i = 0; i < 5; i++) await page.keyboard.press('Tab');
check('Tab reste dans la fenêtre', await frame.evaluate(() => document.querySelector('.mod.ad').contains(document.activeElement)));
await lab.shotPanel(run, 'fenetre', frame);

say('--- « Copier la liste » ---');
// LAB_COPY=refused : un cadre sans le droit du presse-papiers (l'API refuse, et la copie par le champ aussi) : la liste doit alors s'afficher en texte sélectionné.
if (process.env.LAB_COPY === 'refused') {
  await frame.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', { value: () => Promise.reject(new Error('refusé')), configurable: true });
    document.execCommand = () => false;
  });
}
await frame.locator('.mod.ad [data-fk="addr-copy"]').click();
await frame.waitForFunction(() => { const win = document.querySelector('.mod.ad'); return win && (win.querySelector('.ad-ok').textContent.trim() || !win.querySelector('.ad-state').hidden); }, null, { timeout: 10000 });
const after = await read();
const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => null));
const copied = after.ok === t('addr.copied');
say(`  retour : « ${after.ok || after.state} » ; presse-papiers lu : ${clip === null ? 'illisible' : `${clip.length} signes`} ; texte affiché : ${after.field === null ? 'non' : 'oui'}`);
check('jamais d\'impasse : la liste est copiée (la phrase est dans le pied, toujours visible), ou affichée en texte sélectionné avec la phrase qui le dit', (copied && after.field === null && after.state === null) || (after.state === t('addr.copy.failed') && after.ok === null && after.field !== null && after.fieldSelected), after);
const okBox = copied ? await frame.locator('.mod.ad .ad-ok').boundingBox() : null;
check('la phrase « Liste copiée. » se voit sans défiler : elle est dans le pied de la fenêtre, à gauche des boutons', !copied || (okBox !== null && okBox.width > 0 && okBox.y > (await frame.locator('.mod.ad .ad-body').boundingBox()).y + (await frame.locator('.mod.ad .ad-body').boundingBox()).height - 1), okBox);
const text = copied ? clip : after.field;
check('le texte à copier est complet : le titre, puis chaque adresse de la fenêtre avec ce qu\'elle sert à faire', text !== null && text.startsWith(t('addr.text.title')) && hosts.every(host => text.includes(`- ${host}\n`)) && seen.rows.every(row => text.includes(row.what)), text && text.slice(0, 240));
check('le bloc à autoriser vient avant le bloc facultatif dans le texte', text !== null && text.indexOf(t('addr.sec.must')) < text.indexOf(t('addr.sec.optional')));
await lab.shotPanel(run, 'copie', frame);

say('--- le voile, Échap ---');
const mod = await frame.locator('.mod.ad').boundingBox();
const scrim = await frame.locator('.mod-scrim').boundingBox();
await page.mouse.click(scrim.x + 3, scrim.y + 3);
check('un clic sur le voile ne ferme rien', await frame.locator('.mod.ad').count() === 1 && mod !== null);
await page.keyboard.press('Escape');
await frame.locator('.mod.ad').waitFor({ state: 'detached', timeout: 10000 });
check('Échap ferme la fenêtre et rend le clavier au bouton « Réglages »', await settingsButton(frame).evaluate(node => node === document.activeElement));

say('--- au clavier ---');
await settingsButton(frame).focus();
await page.keyboard.press('Enter');
await frame.locator('.menu:not(.menu-sub)').waitFor();
for (let i = 0; i < ROW.addresses; i++) await page.keyboard.press('ArrowDown');
await page.keyboard.press('Enter');
await frame.locator('.mod.ad').waitFor({ timeout: 10000 });
check('Entrée sur « Réglages », les flèches puis Entrée sur la ligne ouvrent la fenêtre, le clavier sur « Copier la liste »', (await read()).focus === 'addr-copy', (await read()).focus);
await page.keyboard.press('Tab');
await page.keyboard.press('Enter');
await frame.locator('.mod.ad').waitFor({ state: 'detached', timeout: 10000 });
check('Tab puis Entrée sur « Fermer » ferment la fenêtre', await frame.locator('.mod.ad').count() === 0);

say('--- 480 px de large ---');
await lab.fitPanel(frame, 480, 400);
await openSettings(frame);
await settingsRows(frame).nth(ROW.addresses).click();
await frame.locator('.mod.ad').waitFor({ timeout: 10000 });
const narrow = await fits();
const stacked = await frame.evaluate(() => [...document.querySelectorAll('.ad-row')].every(row => { const code = row.querySelector('.ad-hosts').getBoundingClientRect(); const what = row.querySelector('.ad-what').getBoundingClientRect(); return what.top >= code.bottom - 1; }));
check('à 480 px la fenêtre tient, rien ne sort de côté, et chaque ligne met ce qu\'elle sert à faire sous son adresse', narrow.inPanel && narrow.sticky && narrow.outside.length === 0 && stacked, { narrow, stacked });
await lab.shotPanel(run, 'etroit', frame);
await page.keyboard.press('Escape');

check('aucune erreur ni avertissement de GFS dans la console', problems.length === 0, problems);
await lab.browser.close();
