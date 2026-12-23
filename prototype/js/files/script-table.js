// La table `GFS_Scripts` vue du reste de GFS (console, lot 3 du 23/12) : la table de GFS qui garde les scripts Python enregistrés, créée avec l'accord de la
// personne au premier script (js/files/own-table.js), et ce qu'on en lit sans charger la console : le texte d'un script pour le ZIP et « Télécharger ». Lire ne
// crée rien. Les écritures sont dans js/console/script-store.js, qui ne se charge qu'avec la console.

import { OwnTable } from './own-table.js';
import { SCRIPTS_TABLE, SCRIPT_COLUMNS, SCRIPT_EXTENSION } from './script-files.js';

const text = value => (typeof value === 'string' ? value : '');
const cell = (data, column, i) => (data && Array.isArray(data[column]) ? data[column][i] : undefined);

// La table de GFS ; `consent()` : une promesse, vraie quand la personne accepte qu'on la crée (rien ne s'écrit sans elle).
export const scriptTable = ({ port, consent = () => Promise.resolve(false) }) => new OwnTable({ port, name: SCRIPTS_TABLE, columns: SCRIPT_COLUMNS, consent });

// Les scripts d'une lecture de la table : [{ row, name, code, date }] (la date en secondes, ou null).
export function scriptsOf(data) {
  const rows = data && Array.isArray(data.id) ? data.id : [];
  return rows.map((row, i) => ({ row, name: text(cell(data, 'Name', i)), code: text(cell(data, 'Code', i)),
    date: Number.isFinite(cell(data, 'Date', i)) ? cell(data, 'Date', i) : null }));
}

// Le script d'une ligne, ou null quand la table n'existe pas ou que la ligne n'y est plus.
export async function readScript(own, row) {
  const state = await own.existing(['Name', 'Code']);
  return state ? scriptsOf(state.data).find(each => String(each.row) === String(row)) || null : null;
}

const endsWith = (name, extension) => String(name).toLowerCase().endsWith(extension);

// Le script comme fichier à télécharger (js/explorer/download-assembly.js) : son texte en UTF-8, et l'extension à poser au nom (sauf s'il la porte déjà). Un
// script qui n'existe plus dit pourquoi, comme une pièce qui ne se lit pas.
export async function scriptFile(own, file) {
  const script = await readScript(own, file.id);
  if (!script) throw new Error('Le script n’existe plus dans le document.');
  return { blob: new Blob([script.code], { type: 'text/x-python;charset=utf-8' }),
    extension: endsWith(file.name, SCRIPT_EXTENSION) ? undefined : SCRIPT_EXTENSION.slice(1) };
}
