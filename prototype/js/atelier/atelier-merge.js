// La phrase que dit l'atelier quand plusieurs PDF choisis dans l'explorateur s'y assemblent (js/atelier/atelier-control.js, `assemble`) : ce qui est fait, puis
// ce qui est resté de côté (des fichiers qui ne sont pas des PDF) et ce que l'atelier n'a pas pu lire (des PDF protégés ou abîmés : leur nom, pour les ouvrir
// un par un et savoir pourquoi). Du code sans écran : rien ne se perd sans que la personne le sache.

const SHOWN = 3; // les noms dits en toutes lettres ; les autres se comptent

// Une liste de noms pour une phrase : les premiers, « et 2 autres » pour la suite.
export function namesOf(t, names) {
  const shown = names.slice(0, SHOWN).join(', ');
  return names.length > SHOWN ? `${shown} ${t('at.merged.more', { n: names.length - SHOWN })}` : shown;
}

// `said` : ce qui est fait (peut être vide : rien n'a pu se lire) ; `skipped` : le nombre de fichiers qui ne sont pas des PDF ; `failed` : les noms des PDF que
// le moteur n'a pas lus. Rend la phrase, ou '' quand il n'y a rien à dire.
export function mergeNote(t, said, skipped, failed) {
  const parts = [said];
  if (skipped > 0) parts.push(t('at.merged.skipped', { n: skipped }));
  if (failed.length) parts.push(t('at.merged.failed', { n: failed.length, names: namesOf(t, failed) }));
  return parts.filter(Boolean).join(' ');
}
