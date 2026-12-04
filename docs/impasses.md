# Les impasses : ce que la personne voit sans bouton (relevé du 04/12)

Règle du porteur (04/12) : **« Jamais d'impasse pour l'utilisateur. Toujours un bouton pour le rediriger entre les apps quand il y a besoin. »** Elle est écrite en trois endroits : le guide des apps (1.1, règle 17), les contrats (1.6) et les consignes
génériques de développement (sections 9.6, 10 et 11). Ce fichier est le **relevé vivant** : chaque état où une phrase renvoie la personne ailleurs sans bouton, son état, et ce qui le règle. On le met à jour à chaque lot, jamais en silence.

Un état est une **impasse** quand la personne ne peut pas continuer et que le texte lui dit d'aller faire quelque chose ailleurs (créer, ouvrir, installer, activer) sans lui donner le geste. Ce n'est pas une impasse : un bouton grisé qui dit pourquoi et qu'**elle ne peut
vraiment pas** prendre (document en lecture), ni ce que seul Grist peut faire.

## Réglé

| État | Ce que la personne a maintenant | Mesuré |
|---|---|---|
| « Choisir une personne » dans un document sans annuaire (la capture du porteur, Calendrier+) | « Créer un annuaire… » ; « Annuler » ou le geste fait ramènent au choix | `labo/run-choisir-sans-impasse.mjs`, fait vérifié 260 |
| « Choisir une personne » dans un annuaire sans personne | « Ajouter des personnes… » ; retour au choix avec la personne ajoutée | idem |
| Le même bouton quand la personne ne peut pas ajouter (elle n'administre pas, copie, document en lecture) | grisé avec sa raison, un clic la redit | idem (fenêtre construite à la main avec la raison du contrôle) |
| Un document sans annuaire, depuis une app qui pose sa propre carte « Personne » | `GfsLink.createDirectory()` (kit 0.47.0) : la fenêtre « Nouvel annuaire » s'ouvre par-dessus l'app | `labo/run-creer-annuaire.mjs` (fait vérifié 233) ; l'enveloppe du kit a son essai |
| Un fichier d'une app non installée (`openFile`, `fabriquer`) | la fenêtre des apps s'ouvre sur sa ligne, la personne l'active, le geste continue | faits vérifiés 255 et `run-liens.mjs` |
| Une fonction d'extension grisée | `GfsLink.install` ouvre la fenêtre des apps sur l'extension | contrats 5.4 |

## Exceptions voulues (seul Grist peut agir)

| État | Pourquoi pas de bouton |
|---|---|
| « L'annuaire a besoin de l'accès complet au document » (`an.needsAccess`), « Le guide a besoin… » (`gd.needsAccess`) | le niveau d'accès du widget ne se change que dans le panneau de Grist ; la phrase dit où cliquer, avec les mots de son panneau |
| « Cette fonction demande {nom.gfs} » hors de GFS | seule, l'app ne sait pas ouvrir GFS ; la fenêtre explique le passage (changer l'adresse du widget dans Grist, jamais par la galerie) |

## À régler dans GFS (phrases seules, vues dans le code le 04/12)

| État | Texte (clé) | Où | Le bouton qui manque |
|---|---|---|---|
| Fiche d'une personne, bouton « Démarches » grisé : le document n'a pas de guide | « … créez-en un depuis l'explorateur (Nouveau > Guide) » (`an.guide.none`) | `annuaire/annuaire-guide-link.js` | « Créer un guide… » (l'assistant « Nouveau guide », puis retour à la fiche) |
| « Démarches » d'une fiche : aucun guide ne s'appuie sur cet annuaire | « Créez-en un depuis l'explorateur… » (`gd.person.noGuide`) | `guide/guide-control.js` | « Créer un guide… » |
| Groupes de l'organigramme : le document n'a pas d'annuaire | « … créez-en un d'abord » (`an.grp.noAnnuaire`) | `annuaire/annuaire-groups-control.js` | « Créer un annuaire… » (comme dans « Choisir une personne ») |
| Dupliquer ou mettre à la corbeille un fichier dont l'app ne sait pas le faire | « Dupliquer se fait dans {app} : ouvrez le fichier » ; « Ouvrez {app} pour… » (`ex.notice.appOnly`, `trash.appOnly`, `trash.openApp`, `copy.openApp`) | `explorer/explorer-clipboard.js`, `explorer-removal.js`, `files/app-files.js` | « Ouvrir le fichier » dans la phrase (un avis qui porte un bouton) |
| Lien vers un espace : le partage n'est pas activé, ou aucun espace n'existe | « activez-le d'abord par « Partager… » » ; « créez-en un dans « Gérer les partages… » » (`slink.why.off`, `slink.why.noSpace`) | `sharing/link-control.js` | « Activer le partage… » ; « Créer un espace… » |
| Options d'un annuaire : aucun groupe de l'organigramme, ou le partage n'est pas activé | « créez-en un avec le bouton « Groupe » de l'annuaire » (`an.opt.reGroupNone`, `an.opt.reGroupOff`) | `annuaire/annuaire-setup-group.js` | « Créer un groupe… » ; « Activer le partage… » |
| Plan des bâtiments sans lieu ; tracé d'un lieu sans local | « Ajoutez-y des sites… » (`an.plan.noPlaces`), « créez-en un avec « Nouveau local… » » (`an.tr.noRooms`) | `annuaire/annuaire-plan-view.js`, `annuaire-trace-window.js` | « Ajouter un lieu… » ; « Nouveau local… » à côté de la phrase |
| Liste vide de l'explorateur | « Aucun fichier. Créez-en un avec « Nouveau » » (`ex.emptyAll`) | `explorer/explorer-view.js` | le bouton « Nouveau » dans l'état vide |
| Raccourci d'un fichier reçu pas encore accepté | « Acceptez d'abord ce fichier dans « Partagés avec moi » » (`sc.why.pending`) | `explorer/shortcut-gestures.js` | « Aller à Partagés avec moi » |

*Ces neuf lignes attendent le choix du porteur sur l'ordre et le lot (carte posée le 04/12).*

## À régler dans les apps

Le relevé de chaque app (lu dans son code le 04/12) est ajouté ici dès que les cinq apps sont lues ; la consigne posée à chacune porte sa liste. Chaque app tient aussi sa propre liste « Impasses » dans son `GFS-ETAT.md` (état, bouton, appel du kit).
