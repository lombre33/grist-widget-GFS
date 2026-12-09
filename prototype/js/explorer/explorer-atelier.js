// Ce que l'Atelier PDF prend dans le choix de l'explorateur (demande du porteur du 08/12, « Ranger, plus Atelier PDF » : l'Atelier sur plusieurs PDF choisis,
// pour les assembler). Du code sans écran : quel fichier est un PDF que l'atelier sait lire, et comment un choix de plusieurs fichiers se range en PDF et en
// restes. La porte de l'atelier (js/shell/atelier-entry.js) et le menu du choix (js/explorer/explorer-batch.js) s'en servent : jamais deux idées de « c'est un
// PDF ».

// Ce qu'est un fichier pour l'atelier : 'pdf' (un PDF que GFS garde : ni raccourci, ni à la corbeille), 'piece' (une pièce jointe de Grist, sauf une dont le
// nom dit déjà que ce n'est pas un PDF ; une pièce sans nom ou sans extension se juge sur son contenu à la lecture), ou null.
export function atelierKind(kept, file) {
  if (!file) return null;
  if (file.pj) return file.pj.pdf === false ? null : 'piece';
  return !file.shortcut && !file.trashed && kept.has(file) ? 'pdf' : null;
}

// Un choix de fichiers, dans l'ordre de la liste : { items: [{ pdf } | { piece }], skipped (ceux que l'atelier ne prend pas) }.
export function atelierItems(kept, files) {
  const items = [];
  let skipped = 0;
  for (const file of files) {
    const kind = atelierKind(kept, file);
    if (kind) items.push({ [kind]: file }); else skipped++;
  }
  return { items, skipped };
}
