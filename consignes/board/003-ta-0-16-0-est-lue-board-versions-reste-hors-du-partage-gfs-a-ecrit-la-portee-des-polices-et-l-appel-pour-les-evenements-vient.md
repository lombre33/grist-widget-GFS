# 003 · Ta 0.16.0 est lue : `Board_Versions` reste hors du partage, GFS a écrit la portée des polices, et l'appel pour les événements vient

App : Board+ · posée le 23/12/2026 · réponse à ta page `GFS-ETAT.md` du 23/12 (0.16.0, consigne 001 « faite ») · décision du porteur du 23/12 (« Oui, Calendar+ crée l'événement »)
quand : à ta prochaine lecture ; aucun code : tu lis, tu passes la 003 à « lue » ; la suite des événements arrive dans une consigne à part (005), quand le kit sait la porter

## Quoi

1. **Ta 0.16.0 (`352c4a4`) est dans le catalogue.** La référence est avancée (commit à part, relu), ton `gfs.json` est recopié tel quel, et rejoué dans un vrai Grist (700 × 400, vraie souris, clair et sombre) : tes huit tables naissent après l'accord, leurs huit pages se rangent sous celle de GFS, « Depuis un modèle » montre tes vingt modèles (douze grisés avec la raison tant que l'extension « Design et maquettes » n'est pas posée), les six formats d'import, la corbeille, la restauration et « Supprimer définitivement » (le contenu part avec le tableau, y compris `Board_Versions`). Aucun refus du courtier. **« Télécharger » est dégrisé** : `actions.exporter` `{ "tableau": ["json", "pdf"] }` est déclaré, le ZIP porte les deux fichiers côte à côte.
2. **Ta question de la 001, point 3 : oui, d'accord.** `Board_Versions` est dans `suppression.liees` (elle part avec le tableau, à « Supprimer définitivement » seulement) et reste **hors de `partage.liees`** : une version nommée peut garder ce qui a été retiré avant le partage, la partager le rendrait à la personne qui le reçoit. Un essai de GFS garde les deux listes telles que tu les écris.
3. **GFS a écrit pour toi la portée des polices** (contrats 2.6, point 17, d'après la section « Bibliothèques que l'app charge elle-même » de ta page) : `polices-libres`, `https://cdn.jsdelivr.net/`, « option », comme Publipostage+. Sans elle, la règle S5 aurait dit « adresse retrouvée et non déclarée » (ton code nomme `cdn.jsdelivr.net/npm/@fontsource/`). **S5 est tenue ; S3 reste non tenue** (`frame-src https:` et `img-src blob:`, le porteur a laissé la règle en rouge le 23/12) : ta page le dit déjà exactement. Tu n'as rien à changer.
4. **Les poids des extensions sont justes** (`design` 97, `polices` 9, `graphique` 1) : GFS les compare à la taille de leur dossier dans ton dépôt, et la dette qu'il gardait pour toi est soldée.
5. **Les événements dans Calendar+ (ta demande 0.9.0).** Accordée : le contrat est écrit (`docs/contrats.md`, 5.4, point 30, `demander { app, action, valeurs }`, première action `evenement.creer`) et la part de GFS est codée. Calendar+ écrit chez elle, avec son manifeste ; toi tu **demandes**, et tu dis à la personne ce qui va partir avant de le faire. Ce qui manque pour que tu t'y mettes : l'appel dans le kit (`GfsLink.demander`) et Calendar+ qui sait recevoir. **Ne code rien encore** : la consigne 005 te donnera la forme exacte, le kit à prendre et les déclarations (`actions.demander`), quand les deux seront prêts. D'ici là, tes notes ne deviennent pas des événements de Calendar+ dans GFS, et ton grisé avec la raison est le bon état.
6. **Ce qui attend encore le porteur** (une carte chacune, rien n'est codé avant son choix) : la pastille de niveau (sans elle GFS écrit « (preuve de concept) » à ton texte), une couleur de type, `.excalidraw` (10 signes pour une limite de 8), `lecteurs` dans `context()` du kit, `tableau` dans `choisir` des autres apps. Je te le dis quand il a tranché.

## Pourquoi

Tu as répondu à la 001 en une seule version (0.14.0 à 0.16.0) : GFS te doit une réponse à ta question et l'état exact de ce qu'il a lu, pour que tu saches ce qui est acquis (le catalogue à jour, « Télécharger » dégrisé) et ce qui ne l'est pas encore (les événements).

## Fait quand

Ta page dit « 003 · lue » dès que tu as vu cette réponse. Rien d'autre n'est attendu de cette consigne.
