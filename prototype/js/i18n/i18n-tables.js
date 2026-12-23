// Les tables qu'une question propose de créer (js/ui/ask-tables.js) : l'annonce, la phrase de fin et le rôle de chaque table de GFS, en quelques mots, sans
// majuscule ni point (il suit le nom de la table, après deux points).

export const TABLES_STRINGS = Object.freeze({
  fr: Object.freeze({
    'ask.tables.lead': '{nom.gfs} ajoute {n|cette table|ces tables} à votre document :',
    'ask.tables.keep': 'Vos autres tables ne changent pas.',
    'ask.tables.create': 'Créer les tables',
    'ask.details': 'Détails',
    'tbl.GFS_Filing': 'les apps installées, les dossiers, les favoris et les réglages de chacun',
    'tbl.GFS_Files': 'les PDF gardés dans ce document',
    'tbl.GFS_Fichiers': 'les PDF gardés dans ce document',
    'tbl.GFS_Trash': 'une copie des fichiers supprimés, pour les restaurer',
    'tbl.GFS_Directories': 'la définition de chaque annuaire (sa table, ses niveaux, ses champs)',
    'tbl.GFS_Guides': 'la définition de chaque guide (sa table, ses colonnes, ses rôles)',
    'tbl.GFS_Shares': 'qui peut lire ou modifier chaque fichier',
    'tbl.GFS_Groups': 'les groupes de personnes',
    'tbl.GFS_Spaces': 'les espaces partagés',
    'tbl.GFS_Placement': 'la place des fichiers dans les espaces',
    'tbl.GFS_Notifications': 'ce qui est signalé à chacun',
  }),
  en: Object.freeze({
    'ask.tables.lead': '{nom.gfs} adds {n|this table|these tables} to your document:',
    'ask.tables.keep': 'Your other tables do not change.',
    'ask.tables.create': 'Create the tables',
    'ask.details': 'Details',
    'tbl.GFS_Filing': 'installed apps, folders, favorites and each person’s settings',
    'tbl.GFS_Files': 'the PDFs kept in this document',
    'tbl.GFS_Fichiers': 'the PDFs kept in this document',
    'tbl.GFS_Trash': 'a copy of deleted files, so they can be restored',
    'tbl.GFS_Directories': 'the definition of each directory (its table, levels and fields)',
    'tbl.GFS_Guides': 'the definition of each guide (its table, columns and roles)',
    'tbl.GFS_Shares': 'who can read or edit each file',
    'tbl.GFS_Groups': 'the groups of people',
    'tbl.GFS_Spaces': 'the shared spaces',
    'tbl.GFS_Placement': 'where files sit in the spaces',
    'tbl.GFS_Notifications': 'what each person is notified about',
  }),
});
