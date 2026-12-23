// Les titulaires d'un poste, pour une info-bulle (23/12, « quand j'ai “3 titulaires”, je voudrais les voir au survol ») : un nom par ligne, quinze au plus,
// puis « … et n autres » ; vide quand le poste est vacant (le mot « vacant » se lit déjà à côté). Du texte pur : la liste du formulaire
// (js/sharing/poste-field.js) et la fenêtre « Choisir dans l'organigramme » (js/sharing/org-pick-model.js) la posent sur leurs lignes.

const SHOWN = 15;

export function holdersTip(names, t) {
  const list = (names || []).map(name => String(name || '').trim()).filter(Boolean);
  if (!list.length) return '';
  return [...list.slice(0, SHOWN), ...(list.length > SHOWN ? [t('orgpick.holders.more', { n: list.length - SHOWN })] : [])].join('\n');
}
