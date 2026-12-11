// La page du moteur de l'atelier PDF (atelier/index.html ; demande du porteur du 08/12) : l'outil en écrit le bloc que le catalogue des bibliothèques décide, pour que les
// adresses de pdf-lib et de pdf.js et leurs empreintes ne soient écrites qu'une fois, dans bibliotheques/catalogue.json :
//   - la politique de sécurité du contenu de ce cadre : le CDN de pdf-lib (à son adresse exacte), rien d'autre ; pdf.js n'a pas de CDN (« copie seulement », contrats 2.6, point
//     12) : sa copie de GFS est de même origine que la page, `'self'` la couvre ;
//   - le descripteur lu par moteur.js : pour pdf-lib, l'adresse du CDN avec son empreinte et la copie de GFS avec la sienne ; pour pdf.js, la copie de GFS avec son empreinte.
// Le résultat est commité : aucune étape de construction pour servir. À lancer après `node outils/bibliotheques.mjs` (une montée de version de pdf-lib ou de pdf.js).
//
//   node outils/atelier.mjs             réécrit le bloc de atelier/index.html
//   node outils/atelier.mjs --verifier  dit si la page est à jour, sans rien écrire (code de sortie 1 sinon)

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const PAGE = 'atelier/index.html';
const BEGIN = '<!-- atelier:debut -->';
const END = '<!-- atelier:fin -->';

// Le descripteur de moteur.js d'après le catalogue : { pdflib: { cdn: { src, integrite }, copie: { chemin, integrite } }, pdfjs: { copie: { chemin, integrite } }, docx: { copie: … } }
// (`docx` : la copie de GFS, chargée au premier « Ouvrir comme document », atelier/docconv.js). Le chemin de
// la copie est relatif à la page (atelier/ est à côté de vendor/).
export function descriptorOf(catalogue) {
  const find = id => {
    const entry = (catalogue.bibliotheques || []).find(each => each.id === id);
    if (!entry || !entry.vendorise) throw new Error(`${id} : absent du catalogue, ou sans copie de GFS (node outils/bibliotheques.mjs)`);
    return entry;
  };
  const copy = entry => ({ chemin: `../${entry.vendorise.chemin}`, integrite: entry.vendorise.integrite });
  const lib = find('pdf-lib');
  if (!lib.cdn) throw new Error('pdf-lib : sans adresse de CDN dans le catalogue (node outils/bibliotheques.mjs)');
  return { pdflib: { cdn: { src: lib.cdn.src, integrite: lib.cdn.integrite }, copie: copy(lib) }, pdfjs: { copie: copy(find('pdfjs')) }, docx: { copie: copy(find('docx')) } };
}

// La politique de sécurité du contenu du cadre : le fichier de pdf-lib à son adresse exacte, et le reste fermé (ni image, ni connexion, ni style : le cadre ne dessine rien à
// l'écran, il rend des images décodées par le canal).
export function policyOf(descriptor) {
  return ["default-src 'none'", `script-src 'self' ${descriptor.pdflib.cdn.src}`, "base-uri 'none'", "form-action 'none'"].join('; ');
}

// Le bloc généré, tel qu'il s'écrit entre les deux marques.
export function blockOf(catalogue) {
  const descriptor = descriptorOf(catalogue);
  return [BEGIN, `<meta http-equiv="Content-Security-Policy" content="${policyOf(descriptor)}">`,
    `<script type="application/json" id="atelier-lib">${JSON.stringify(descriptor)}</script>`, END].join('\n');
}

const BLOCK_RE = new RegExp(`${BEGIN}[\\s\\S]*?${END}`);

// La page telle qu'elle doit être pour ce catalogue.
export function applyBlock(html, catalogue) {
  if (!BLOCK_RE.test(html)) throw new Error(`${PAGE} : les marques « atelier:debut » et « atelier:fin » manquent`);
  return html.replace(BLOCK_RE, () => blockOf(catalogue));
}

// Ce qui est périmé dans la page (liste vide : à jour).
export function staleBlock(html, catalogue) {
  const found = (html.match(BLOCK_RE) || [''])[0];
  return found === blockOf(catalogue) ? [] : [`${PAGE} : le bloc de l'atelier n'est pas celui du catalogue (node outils/atelier.mjs)`];
}

const readCatalogue = (root = ROOT) => JSON.parse(readFileSync(join(root, 'bibliotheques/catalogue.json'), 'utf8'));

function main(argv) {
  const path = join(ROOT, PAGE);
  const html = readFileSync(path, 'utf8');
  const catalogue = readCatalogue();
  if (argv.includes('--verifier')) {
    const stale = staleBlock(html, catalogue);
    stale.forEach(item => process.stderr.write(`périmé : ${item}\n`));
    process.stdout.write(stale.length ? `${stale.length} périmé(s)\n` : 'la page de l\'atelier est à jour\n');
    process.exitCode = stale.length ? 1 : 0;
    return;
  }
  const next = applyBlock(html, catalogue);
  if (next === html) { process.stdout.write('la page de l\'atelier était déjà à jour\n'); return; }
  writeFileSync(path, next);
  process.stdout.write('la page de l\'atelier est mise à jour\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
