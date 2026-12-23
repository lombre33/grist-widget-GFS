// Ce que chaque app peut faire (onglet « Accès » de la fenêtre « Sécurité ») : lu des permissions de son manifeste, celles que le courtier applique
// (js/broker/filter.js, `makePolicy`) : ce qui n'est pas déclaré est refusé. GFS n'a pas de manifeste : sa liste est écrite ici. Du code sans effet de bord.

import { label } from './manifest.js';

// Ce que GFS fait lui-même, dans le même ordre que pour une app.
const GFS_EXTRAS = Object.freeze([{ key: 'formulas' }, { key: 'identity' }, { key: 'files', add: true }, { key: 'tables', create: true }, { key: 'rights' },
  { key: 'sharing' }]);

const every = list => Array.isArray(list) && list.includes('*');

// « all » : l'app lit et modifie toutes les tables du document ; « some » : pas toutes.
export function tableAccess(permissions) {
  const perm = permissions || {};
  return perm.acces === 'full' && every(perm.lit) && every(perm.ecrit) ? 'all' : 'some';
}

const movesPages = perm => (perm.gristInterne || []).some(entry => Array.isArray(entry.ecrit) && entry.tables.includes('_grist_Pages'));

// Un geste que le manifeste déclare, et la ligne qu'il donne : du plus sensible au moins sensible. Publier un formulaire comprend sa section.
const RULES = Object.freeze([
  perm => (perm.partage || perm.lienPublic ? { key: 'forms', public: Boolean(perm.lienPublic) } : null),
  perm => (perm.formules ? { key: 'formulas' } : null),
  perm => (perm.identite ? { key: 'identity' } : null),
  perm => (perm.jeton ? { key: 'files', write: perm.jeton.lectureSeule === false } : null),
  perm => (perm.renommage || movesPages(perm) ? { key: 'tables', rename: Boolean(perm.renommage), pages: movesPages(perm) } : null),
  perm => (perm.structure && !perm.partage && !perm.lienPublic ? { key: 'sections' } : null),
  perm => (perm.lecteurs ? { key: 'players', sites: perm.lecteurs.fournisseurs } : null),
  (perm, securite) => {
    const hosts = ((securite && securite.exceptions) || []).map(each => each.source.replace(/^[a-z]+:\/\//i, ''));
    return hosts.length ? { key: 'network', hosts } : null;
  },
]);

// Ce qu'une app peut faire en plus de lire et de modifier ses tables : [{ key, … }].
export function extrasOf(manifest) {
  const perm = manifest.permissions || {};
  return RULES.map(rule => rule(perm, manifest.securite)).filter(Boolean);
}

const bannerOf = apps => {
  const all = apps.filter(app => app.scope === 'all');
  if (!all.length) return { kind: 'none' };
  return all.length === apps.length ? { kind: 'all' } : { kind: 'some', names: all.map(app => app.name) };
};

// `modules` : modulesModel (js/apps/modules-model.js). Rend { banner: { kind: 'all'|'some'|'none', names? }, cards: [{ id, name (null pour GFS), scope,
// extras }] } : les apps installées, puis GFS.
export function appsAccessOf({ modules, lang }) {
  const apps = modules.items.filter(item => item.kind === 'app' && item.ok && item.installed).map(item => ({ id: item.id,
    name: label(item.manifest.nom, lang), scope: tableAccess(item.manifest.permissions), extras: extrasOf(item.manifest) }));
  return { banner: bannerOf(apps), cards: [...apps, { id: 'gfs', name: null, scope: 'all', extras: [...GFS_EXTRAS] }] };
}
