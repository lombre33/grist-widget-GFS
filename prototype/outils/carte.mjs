// La page du cadre de carte (carte/index.html ; lot 5 du plan des bâtiments, choix du porteur du 01/12 : « une case dans le réglage de l'annuaire ») : l'outil en écrit le bloc
// que le catalogue des bibliothèques décide, pour que les adresses de Leaflet et leurs empreintes ne soient écrites qu'une fois, dans bibliotheques/catalogue.json :
//   - la politique de sécurité du contenu de ce cadre : le CDN de Leaflet (le fichier et sa feuille, chacun à son adresse exacte), rien d'autre (les tuiles d'OpenStreetMap ne
//     passent pas par lui : js/annuaire/annuaire-geo-tiles.js) ;
//   - le descripteur lu par carte.js : pour le script et pour la feuille, l'adresse du CDN avec son empreinte et la copie de GFS avec la sienne.
// Le résultat est commité : aucune étape de construction pour servir. À lancer après `node outils/bibliotheques.mjs` (une montée de version de Leaflet).
//
//   node outils/carte.mjs             réécrit le bloc de carte/index.html
//   node outils/carte.mjs --verifier  dit si la page est à jour, sans rien écrire (code de sortie 1 sinon)

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const PAGE = 'carte/index.html';
const BEGIN = '<!-- carte:debut -->';
const END = '<!-- carte:fin -->';
const LIBRARIES = Object.freeze({ js: 'leaflet', css: 'leaflet-css' });

// Le descripteur de carte.js d'après le catalogue : { js: { cdn: { src, integrite }, copie: { chemin, integrite } }, css: { … } }. Le chemin de la copie est
// relatif à la page (carte/ est à côté de vendor/).
export function descriptorOf(catalogue) {
  const find = id => {
    const entry = (catalogue.bibliotheques || []).find(each => each.id === id);
    if (!entry || !entry.cdn) throw new Error(`${id} : absent du catalogue, ou sans adresse de CDN (node outils/bibliotheques.mjs)`);
    return { cdn: { src: entry.cdn.src, integrite: entry.cdn.integrite }, copie: { chemin: `../${entry.vendorise.chemin}`, integrite: entry.vendorise.integrite } };
  };
  return { js: find(LIBRARIES.js), css: find(LIBRARIES.css) };
}

// La politique de sécurité du contenu du cadre : les deux fichiers de Leaflet à leur adresse exacte, et le reste fermé (aucune image : les tuiles lui sont remises décodées).
export function policyOf(descriptor) {
  return ["default-src 'none'", `script-src 'self' ${descriptor.js.cdn.src}`, `style-src 'self' ${descriptor.css.cdn.src}`, "base-uri 'none'",
    "form-action 'none'"].join('; ');
}

// Le bloc généré, tel qu'il s'écrit entre les deux marques.
export function blockOf(catalogue) {
  const descriptor = descriptorOf(catalogue);
  return [BEGIN, `<meta http-equiv="Content-Security-Policy" content="${policyOf(descriptor)}">`,
    `<script type="application/json" id="carte-lib">${JSON.stringify(descriptor)}</script>`, END].join('\n');
}

const BLOCK_RE = new RegExp(`${BEGIN}[\\s\\S]*?${END}`);

// La page telle qu'elle doit être pour ce catalogue.
export function applyBlock(html, catalogue) {
  if (!BLOCK_RE.test(html)) throw new Error(`${PAGE} : les marques « carte:debut » et « carte:fin » manquent`);
  return html.replace(BLOCK_RE, () => blockOf(catalogue));
}

// Ce qui est périmé dans la page (liste vide : à jour).
export function staleBlock(html, catalogue) {
  const found = (html.match(BLOCK_RE) || [''])[0];
  return found === blockOf(catalogue) ? [] : [`${PAGE} : le bloc de carte n'est pas celui du catalogue (node outils/carte.mjs)`];
}

const readCatalogue = (root = ROOT) => JSON.parse(readFileSync(join(root, 'bibliotheques/catalogue.json'), 'utf8'));

function main(argv) {
  const path = join(ROOT, PAGE);
  const html = readFileSync(path, 'utf8');
  const catalogue = readCatalogue();
  if (argv.includes('--verifier')) {
    const stale = staleBlock(html, catalogue);
    stale.forEach(item => process.stderr.write(`périmé : ${item}\n`));
    process.stdout.write(stale.length ? `${stale.length} périmé(s)\n` : 'la page de carte est à jour\n');
    process.exitCode = stale.length ? 1 : 0;
    return;
  }
  const next = applyBlock(html, catalogue);
  if (next === html) { process.stdout.write('la page de carte était déjà à jour\n'); return; }
  writeFileSync(path, next);
  process.stdout.write('la page de carte est mise à jour\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
