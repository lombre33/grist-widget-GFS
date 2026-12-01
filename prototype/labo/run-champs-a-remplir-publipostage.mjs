// L'extension « Champs à remplir » de Publipostage+ (sa demande du 01/12, `GFS-ETAT.md`, `a90e501` et `64847e9` ; « Déclarer maintenant », choix du porteur le 01/12 ; manifeste `extensions[]`, contrats 2.6)
// dans un vrai Grist (grist-static), avec la vraie app (celle que GFS référence : l'extension n'y a pas son code, seul le contrat se mesure ici), à 700 × 400, à la vraie souris (Playwright : événements du
// pointeur du navigateur, jamais dispatchEvent). LAB_LANG=fr|en, LAB_SCHEME=light|dark. Ce que la passe mesure :
//   la fenêtre « Apps et extensions » a sa ligne « Champs à remplir » (jamais grisée, rien à choisir : pas de bibliothèque), le texte de GFS, son poids du manifeste (34 Ko), décochée au départ, tenue dans
//   le panneau. Que l'app reçoive l'extension à la case cochée, sans recharger son cadre, est la mécanique commune des extensions : `run-polices-publipostage.mjs` et `run-diapositives.mjs`.
// Le refus d'une écriture par une règle de ligne ne se mesure pas ici (grist-static n'applique pas les règles) : `run-refus-ligne.mjs`, dans un vrai serveur Grist à deux comptes.
import { startLab } from './lab-setup.mjs';
import { seedFiles } from './seed.mjs';
import { say, check } from './lab-common.mjs';
import { collectWarnings, showFiche } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const run = `champs-a-remplir-publipostage-${lang}-${scheme}`;
const FK = 'ext:publipostage/champs-a-remplir';
const WORDS = {
  fr: { name: 'Champs à remplir', text: /Une variable d.un modèle devient un champ que la personne remplit dans la Lecture : la valeur s.écrit dans une cellule de la ligne affichée/, size: /^≈\s34\sKo$/ },
  en: { name: 'Fill-in fields', text: /A template variable becomes a field the person fills in Reading mode: the value is written to a cell of the displayed row/, size: /^≈\s34\sKB$/ },
}[lang];

const lab = await startLab({ lang, colorScheme: scheme });
const { page } = lab;
const warnings = collectWarnings(page);
await lab.fitPanel(undefined, 700, 400);
await seedFiles(lab.frame);
const frame = lab.frame;
const line = () => frame.locator(`[data-row="${FK}"]`);
const box = () => frame.locator(`button[data-fk="${FK}"]`);
const isAdded = async () => (await box().getAttribute('data-on')) === 'false'; // « Retirer » : la carte est ajoutée

// ---------- 1. la ligne de la fenêtre ----------
await lab.openModules(frame);
await showFiche(frame, 'publipostage');
await line().waitFor();
const text = (await line().innerText()).replace(/\s+/g, ' ');
const sizes = await line().locator('.fp-ext-size').allInnerTexts();
const facts = await line().evaluate(node => ({ over: node.scrollWidth - node.clientWidth, modes: node.querySelectorAll('[data-mode-for]').length, libs: node.querySelectorAll('.fp-ext-libs').length }));
say('la ligne :', text, sizes, facts);
check('la ligne « Champs à remplir » dit ce qu\'elle apporte (le texte de GFS), sans choix de bibliothèque, avec son poids du manifeste', text.includes(WORDS.name) && WORDS.text.test(text)
  && facts.modes === 0 && facts.libs === 0 && sizes.length === 1 && WORDS.size.test(sizes[0].trim()), { text, sizes, facts });
check('décochée au départ, jamais grisée, tenue dans le panneau de 700 × 400', !(await isAdded()) && (await box().getAttribute('aria-disabled')) !== 'true' && facts.over <= 0, facts);
await lab.shotPanel(run, '1-ligne', frame);

check('aucun avertissement de GFS pendant la passe', warnings.length === 0, warnings.map(each => each.slice(0, 120)));
await lab.browser.close();
