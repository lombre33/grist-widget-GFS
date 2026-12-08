// Les anciens formats d'Office (Word, Excel et PowerPoint d'avant 2007) : un `.doc`, un `.xls` ou un `.ppt` n'est pas un paquet de fichiers XML (un zip, comme
// un `.docx`) mais un conteneur binaire, que ni JSZip ni les lecteurs de Publipostage+ ne savent ouvrir ; l'app le reconnaît à sa signature et le refuse exprès
// (« enregistrez-le en .docx »). Avant le 08/12, GFS ne regardait que le nom : un `.doc` glissé ou choisi tombait sur « n'est pas un format que GFS sait
// importer », sans un mot de ce qui se passait ni un geste pour continuer (relevé du 08/12, `docs/impasses.md`). Ici : reconnaître ces noms, lire les premiers
// octets du fichier (un `.doc` qui est en fait un `.docx` mal nommé se lit très bien : il passe), et dire à la personne quoi faire. Du code sans effet de bord.

import { acceptsFile } from './import-file.js';

// Un ancien format : `valeur` est le format d'import de l'app qui reçoit son successeur (`actions.importer`, contrats 2.7 point 4), `format` le nom du
// logiciel, `target` l'extension à laquelle l'enregistrer.
export const LEGACY = Object.freeze([
  Object.freeze({ valeur: 'word', format: 'Word', target: '.docx', extensions: Object.freeze(['.doc', '.dot']) }),
  Object.freeze({ valeur: 'excel', format: 'Excel', target: '.xlsx', extensions: Object.freeze(['.xls', '.xlt']) }),
  Object.freeze({ valeur: 'powerpoint', format: 'PowerPoint', target: '.pptx', extensions: Object.freeze(['.ppt', '.pps', '.pot']) }),
]);

// L'ancien format que ce nom annonce (`.doc`, jamais `.docx`), ou `null`.
export function legacyOf(name) {
  const lower = String(name).toLowerCase();
  return LEGACY.find(item => item.extensions.some(extension => lower.endsWith(extension))) || null;
}

const OLE = [0xd0, 0xcf, 0x11, 0xe0]; // le conteneur binaire d'Office (et d'un fichier protégé par un mot de passe)
const ZIP = [0x50, 0x4b]; // « PK » : un paquet zip

// Ce que les premiers octets du fichier disent : `'ole'` (un ancien format, ou un fichier protégé), `'zip'` (un paquet XML : lisible par l'app, quel que soit
// le nom), `'other'` (autre chose, ou illisible). Quatre octets seulement : le fichier n'est pas lu.
export async function sniff(file) {
  try {
    const head = new Uint8Array(await file.slice(0, OLE.length).arrayBuffer());
    if (OLE.every((byte, at) => head[at] === byte)) return 'ole';
    if (ZIP.every((byte, at) => head[at] === byte)) return 'zip';
  } catch (error) {
    console.warn('GFS : les premiers octets du fichier n’ont pas pu être lus', error);
  }
  return 'other';
}

// Les extensions que le sélecteur d'un article « Importer » propose : celles du format, et les anciens noms du même logiciel (un `.doc` à côté des `.docx`) :
// sans eux, la personne qui n'a qu'un `.doc` ne le verrait pas dans la liste et n'apprendrait jamais pourquoi il ne s'importe pas.
export function pickerAccept(entry) {
  const legacy = LEGACY.find(item => item.valeur === entry.valeur);
  return [...entry.extensions, ...(legacy ? legacy.extensions : [])].join(',');
}

// La phrase qui dit pourquoi, avec le logiciel et l'extension à laquelle enregistrer.
export const legacyText = (t, name, legacy) => t('ex.drop.legacy', { name, format: legacy.format, target: legacy.target });

// Une ligne de la liste d'import dont le nom annonçait un ancien format (`item.legacy`) : rend l'échec à écrire (la phrase et le bouton « Choisir le fichier
// converti… », qui rouvre un sélecteur sur les extensions du format que reçoit l'app) quand le fichier est bien un ancien format ; `null` quand il se lit (un
// paquet zip) ou qu'on ne sait pas : l'app en décide alors, comme pour tout fichier.
export async function legacyRefusal({ file, entry, legacy }, t) {
  if ((await sniff(file)) !== 'ole') return null;
  return { state: 'failed', text: legacyText(t, file.name, legacy), help: { label: 'ex.imp.pickConverted', accept: entry.extensions.join(',') } };
}

// Le fichier que la personne a choisi pour un article du sous-menu « Importer » (`entry` : `valeur`, `extensions`) : `{ kind: 'ok' }` (il porte l'une des
// extensions du format, ou c'est l'ancien nom du même format sur un paquet zip), `{ kind: 'legacy', legacy }` (un ancien format du même logiciel) ou `{ kind:
// 'wrong' }`.
export async function judgePicked(file, entry) {
  if (acceptsFile(file.name, entry.extensions)) return { kind: 'ok' };
  const legacy = legacyOf(file.name);
  if (!legacy || legacy.valeur !== entry.valeur) return { kind: 'wrong' };
  const kind = await sniff(file);
  if (kind === 'zip') return { kind: 'ok' };
  return kind === 'ole' ? { kind: 'legacy', legacy } : { kind: 'wrong' };
}
