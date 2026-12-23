// Une couleur pour tous les types de fichier (demande du porteur, 03/12 : « il faudrait trouver une couleur pour tous les types de document » ; Formulaire, Rapport BI et Agenda étaient gris),
// jouée dans le vrai Grist du labo (grist-static), à 700 × 400, à la vraie souris, avec les vraies Form+, Grist-BI et Calendar+ (leurs copies, sous-modules `apps/`). Ce que ni les jetons ni les tests
// de contraste ne disent : ce que le navigateur PEINT pour l'icône de chaque article du menu « Nouveau » et de chaque fichier de la liste, une fois les trois apps installées.
//   node run-couleurs-types.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark ; REPO_DIR="$(realpath ../..)" comme les autres essais)
//   1. Les apps pas encore installées : Formulaire, Rapport BI et Agenda sont grisés dans « Nouveau » (cadenas, aucune famille : `data-fam` absent).
//   2. Les trois installées : chaque article porte sa famille (`form`, `bi`, `agenda`), et son icône est peinte du jeton de la famille (couleur calculée = `--t-form`, `--t-bi`, `--t-agenda`),
//      différente de celle du texte et des sept autres familles.
//   3. Le thème « Pop » (Réglages › Thème) : les trois icônes suivent l'ambiance (autres couleurs que celles d'origine, mais toujours celles du jeton de la famille).
//   4. Les fichiers eux-mêmes (un formulaire, un rapport, un agenda semés dans leurs tables) : leur ligne de l'explorateur porte la famille ; l'icône, le texte et le fond de la pastille sont peints des jetons.
import { startLab } from './lab-setup.mjs';
import { say, check } from './lab-common.mjs';
import { installApp, openLine, closeMenus } from './lab-gestes.mjs';
import { typeTokens, TYPES } from '../js/theme/ambiance-types.js';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const mode = scheme === 'dark' ? 'sombre' : 'clair';
const run = `couleurs-types-${lang}-${scheme}`;
const ITEMS = lang === 'fr'
  ? [['form', /^Formulaire/], ['bi', /^Rapport BI/], ['agenda', /^Agenda/]]
  : [['form', /^Form/], ['bi', /^BI report/], ['agenda', /^Calendar/]];
const rgbOf = hex => `rgb(${[1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16)).join(', ')})`;

const ANA = { Email: 'ana@exemple.org', Name: 'Ana', IsLoggedIn: true, UserID: 101 };
const lab = await startLab({ lang, colorScheme: scheme, user: ANA });
const { page } = lab;
await lab.fitPanel(undefined, 700, 400);
let frame = lab.frame;
const restart = async () => {
  await frame.evaluate(() => location.reload());
  await page.waitForTimeout(1000);
  frame = await lab.gfsFrame(/access=full/);
  await lab.gfsReady(frame);
  await page.waitForTimeout(800);
};

// Ce que le menu « Nouveau » montre de chaque article des trois types : { fam, aria, color } (la couleur que le navigateur a calculée pour l'icône).
const menuState = async () => {
  await frame.locator('.btn.primary').click();
  await frame.locator('.menu').waitFor();
  await openLine(frame, 'modules');
  const state = {};
  for (const [family, label] of ITEMS) {
    state[family] = await frame.locator('.menu-item', { hasText: label }).first().evaluate(item => ({
      fam: item.getAttribute('data-fam'), aria: item.getAttribute('aria-disabled'), color: getComputedStyle(item.querySelector('.ic')).color,
    }));
  }
  state.text = await frame.locator('.menu-item', { hasText: ITEMS[0][1] }).first().evaluate(item => getComputedStyle(item.querySelector('.menu-label') || item).color);
  await lab.shotPanel(run, 'menu', frame);
  await closeMenus(page, frame);
  return state;
};
const sameTokens = (state, id) => ITEMS.every(([family]) => state[family].color === rgbOf(typeTokens(id, mode)[`--t-${family}`]));

// ----- 1. Rien d'installé : les trois articles sont grisés, sans famille.
await restart();
let state = await menuState();
say('avant :', JSON.stringify(state));
check('avant l\'installation, les trois articles sont grisés et n\'ont aucune famille de couleur', ITEMS.every(([family]) => state[family].aria === 'true' && !state[family].fam), state);

// ----- 2. Les trois apps installées : chaque icône est peinte du jeton de sa famille.
await lab.openModules(frame);
for (const id of ['form', 'bi', 'calendrier']) {
  await installApp(frame, id);
  await lab.settle(frame); // chaque installation ouvre sa propre confirmation par-dessus : elle se règle avant l'app suivante
}
await page.keyboard.press('Escape');
await frame.locator('.mod').waitFor({ state: 'hidden' });
await restart();
state = await menuState();
say('après :', JSON.stringify(state));
check('installées, les trois articles ne sont plus grisés et portent leur famille', ITEMS.every(([family]) => state[family].aria !== 'true' && state[family].fam === family), state);
check(`l'icône de chaque article est peinte du jeton de sa famille (ambiance d'origine, ${mode})`, sameTokens(state, 'defaut'), { attendu: ITEMS.map(([family]) => rgbOf(typeTokens('defaut', mode)[`--t-${family}`])), vu: ITEMS.map(([family]) => state[family].color) });
const seen = new Set(ITEMS.map(([family]) => state[family].color));
check('les trois couleurs sont différentes l\'une de l\'autre et de celle du texte', seen.size === 3 && !seen.has(state.text), { couleurs: [...seen], texte: state.text });
const others = TYPES.filter(type => !ITEMS.some(([family]) => family === type)).map(type => rgbOf(typeTokens('defaut', mode)[`--t-${type}`]));
check('et de celles des sept autres familles', ITEMS.every(([family]) => !others.includes(state[family].color)), others);

// Le choix de la personne, tel que GFS le garde dans le document (sa ligne `gfs-choix` / `gfs` de `GFS_Filing`, contrats 5.2 point 10) : posé là, sans passer par la fenêtre « Thème ».
const keepTheme = values => frame.evaluate(async ([email, value]) => {
  const data = await grist.docApi.fetchTable('GFS_Filing');
  const at = data.id.findIndex((id, i) => data.User[i] === email && data.App[i] === 'gfs-choix' && data.File[i] === 'gfs');
  await grist.docApi.applyUserActions([at >= 0 ? ['UpdateRecord', 'GFS_Filing', data.id[at], { Value: value }] : ['AddRecord', 'GFS_Filing', null, { User: email, App: 'gfs-choix', File: 'gfs', Value: value }]]);
}, [ANA.Email, JSON.stringify(values)]);

// ----- 3. Le thème « Pop » : les icônes suivent l'ambiance.
await keepTheme({ theme: 'pop' });
await restart();
state = await menuState();
say('Pop :', JSON.stringify(state));
check('avec « Pop », l\'icône de chaque article prend le jeton de Pop', sameTokens(state, 'pop'), { attendu: ITEMS.map(([family]) => rgbOf(typeTokens('pop', mode)[`--t-${family}`])), vu: ITEMS.map(([family]) => state[family].color) });

// ----- 4. Les fichiers eux-mêmes : un formulaire, un rapport et un agenda dans la liste de l'explorateur (lignes semées comme celles d'une version d'avant), au thème d'origine.
await keepTheme({});
await frame.evaluate(async () => {
  const run = actions => grist.docApi.applyUserActions(actions);
  await run([['AddTable', 'FormPlus_Formulaires', [{ id: 'Nom', type: 'Text' }, { id: 'TypeFormulaire', type: 'Text' }, { id: 'DateModif', type: 'Numeric' }, { id: 'ModifiePar', type: 'Text' }]]]);
  await run([['AddRecord', 'FormPlus_Formulaires', null, { Nom: 'Inscription', TypeFormulaire: 'formulaire', DateModif: 1764700000, ModifiePar: '' }]]);
  await run([['AddTable', 'BI_Dashboard_Config', [{ id: 'Name', type: 'Text' }, { id: 'TableId', type: 'Text' }, { id: 'ConfigJSON', type: 'Text' }]]]);
  await run([['AddRecord', 'BI_Dashboard_Config', null, { Name: 'Ventes', TableId: 'FormPlus_Formulaires', ConfigJSON: '{}' }]]);
  await run([['AddTable', 'Calendrier_Agendas', [{ id: 'Name', type: 'Text' }, { id: 'Kind', type: 'Text' }, { id: 'ModifiedAt', type: 'Numeric' }, { id: 'ModifiedBy', type: 'Text' }]]]);
  await run([['AddRecord', 'Calendrier_Agendas', null, { Name: 'Réunions', Kind: 'agenda', ModifiedAt: 1764700000, ModifiedBy: '' }]]);
});
await restart();
if (await frame.locator('.ex').isHidden()) await frame.locator('#floater-files').click();
await frame.locator('.ls-row').first().waitFor();
await page.waitForTimeout(600);
const rows = await frame.locator('.ls-row').evaluateAll(list => list.map(row => ({
  nom: row.querySelector('.t')?.textContent, fam: row.getAttribute('data-fam'), icone: getComputedStyle(row.querySelector('.nm .ic')).color,
  pastille: row.querySelector('.pill') ? getComputedStyle(row.querySelector('.pill')).color : null, fond: row.querySelector('.pill') ? getComputedStyle(row.querySelector('.pill')).backgroundColor : null,
})));
say('lignes :', JSON.stringify(rows));
await lab.shotPanel(run, 'liste', frame);
const row = name => rows.find(item => item.nom === name);
const defaults = typeTokens('defaut', mode);
for (const [name, family] of [['Inscription', 'form'], ['Ventes', 'bi'], ['Réunions', 'agenda']]) {
  const found = row(name);
  check(`le fichier « ${name} » : famille « ${family} », icône et pastille peintes des jetons de la famille`,
    Boolean(found) && found.fam === family && found.icone === rgbOf(defaults[`--t-${family}`]) && found.pastille === rgbOf(defaults[`--t-${family}-ink`]) && found.fond === rgbOf(defaults[`--t-${family}-soft`]), found);
}
await lab.browser.close();
