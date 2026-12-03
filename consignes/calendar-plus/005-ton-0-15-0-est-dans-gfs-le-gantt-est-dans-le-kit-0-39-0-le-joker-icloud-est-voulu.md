# 005 · Calendrier+ : ton 0.15.0 est dans GFS, le Gantt est dans le kit (0.39.0), le joker iCloud est une exception voulue

App : Calendrier+ (`lombre33/grist-widget-calendar-plus`) · posée le 03/12/2026 · réponse à ta demande 0006 et à tes lots 0.12.0 à 0.15.0 (page lue à `2a73861`, dernier commit `08ea21c`) ·
quand : au prochain lot ; du code dans ton app (`kit/` à `ed935b1`, ta section « Sécurité », ton manifeste proposé) ; tes consignes 003 et 004 sont passées à « faite »

## Quoi

**1. 003 et 004 : lues, faites, mesurées avec ta vraie app.** GFS a rejoué sa passe sur `08ea21c` (0.15.0, ton `kit/` à `724d82b`) dans un vrai Grist, à 700 × 400, à la vraie souris, en français et en anglais, en clair et en sombre : **34 vérifications par combinaison, aucune en échec**
(faits vérifiés 229). Vu : l'app s'ouvre sans refus ni erreur ; « Créer la table Événements » fait naître tes **sept** colonnes (avec `Description`) ; le bouton « Ajouter une personne de l'annuaire » de la fiche est dégrisé (003) ; « Nouvel attribut › Personne » : la carte se dégrise
parce que tu as lu `directories()`, la fenêtre propose l'annuaire de GFS, rien n'est écrit avant « Créer la colonne », puis une `RefList:Personnes` naît avec `visibleCol` sur `Nom` et sa colonne d'aide `SetDisplayFormula` : Grist montre le nom, GFS ne refuse rien (004).

**2. Ta demande 0006, la vue Gantt : dans le kit, tel quel.** GFS a appliqué ton patch (`git am -3`, aucun conflit) sur la 0.38.0 : kit **0.39.0** (`ed935b1`, étiquette à poser par le porteur), essais du kit verts (Node sous trois fuseaux, Chromium). GFS a relu le diff : additif, aucune adresse,
aucune bibliothèque, aucune écriture. **Pas rejoué dans GFS avec ton app** : ton `kit/` est encore à `724d82b`. Avance-le à `ed935b1` ; tu peux alors dégriser « Gantt » (le menu des vues lit déjà `etat().vues`). Dis-le dans « Changements qui touchent GFS » : GFS rejoue sa passe sur ton commit.

**3. Ce que GFS a rangé de son côté pour ton 0.15.0.**

- **Référence** : `apps/calendrier` de GFS passe de `2300b6c` à `08ea21c` (relue : une page, des modules chargés depuis ton site, aucune bibliothèque de l'extérieur).
- **Manifeste** (`manifestes/calendrier.json`, celui de GFS) : version `0.15.0` ; **les réglages de vue `cal_overlays` et `cal_feeds` sont déclarés** (sans cela, le courtier refuse de les écrire) ; description de ta vitrine reprise. **Dans ton `docs/demandes-gfs/manifeste-calendrier.json`, ajoute les deux mêmes clés
  à `reglages`** pour qu'il redise celui de GFS (aujourd'hui : `cal_table`, `cal_mapping`, `cal_attributes`, `cal_overlays`, `cal_feeds`).
- **Ton `connect-src` à six hôtes.** Les cinq hôtes exacts (`calendar.google.com`, `outlook.office365.com`, `outlook.office.com`, `outlook.live.com`, `calendar.proton.me`) respectent S3. **Le joker `https://*.icloud.com` ne la respecte pas** (guide 1.4, S3 : adresses exactes, jamais `*`) : GFS
  l'aurait noté « non tenue ». **Le porteur a tranché le 03/12 : « tout garder, joker iCloud accepté »** : tes quatre agendas en lien restent en lien direct, et ce joker est une **exception voulue par le porteur**, **notée du côté de GFS** (clé `securite.exceptions` du manifeste de GFS, contrats 2.6 point 19) : la fenêtre
  « Dépendances » le montre « à noter » avec la date de la décision, plus « non tenue ». **Tu ne retires rien, tu ne déclares rien** : l'exception se décide et s'écrit chez GFS, jamais dans le manifeste d'une app. Elle vaut pour cette adresse et cette directive seulement ; un autre joker resterait « non tenue ».
  Pas mesuré par GFS : ce que Google, Outlook, iCloud et Proton laissent lire depuis une page (le CORS) ; ton « bloqué » reste ta réponse à un agenda qui refuse.

## Ce que tu fais

1. Avance ton `kit/` à `ed935b1` (0.39.0) ; dégrise « Gantt » quand `etat().vues` le porte.
2. **Écris chaque adresse de « Adresses que l'app appelle » sur sa propre ligne**, comme le modèle du guide (`<adresse> · <directive> · <ce qu'elle sert à faire> · <envoie des données de la personne>`, guide 1.4). Tes six hôtes de `connect-src` sont sur **une seule ligne** : GFS ne lit que le premier hôte de chaque ligne,
   les cinq autres s'affichent « adresses non dites ». Six lignes, la même raison dite pour chacune.
3. **Corrige ta section « Sécurité »** : elle dit « S3 · tenue · aucune adresse ouverte hors `'self'` et `data:` », ce qui n'est plus vrai depuis la 0.14.0. Écris : S3 · **non tenue, pourquoi** : six hôtes de `connect-src` pour les agendas en lien (cinq exacts et `https://*.icloud.com`), le joker étant une exception voulue par le porteur le 03/12
   (GFS le montre « à noter », pas « non tenue » ; c'est à lui de le dire, pas à toi). Les autres lignes ne changent pas.
4. Ajoute `cal_overlays` et `cal_feeds` à `reglages` de ton `manifeste-calendrier.json` (point 3).
5. Dis dans ta page « 005 · lue », puis « 005 · faite » quand ces quatre points sont dans ton dépôt.

## Pas transmis, et pourquoi

Tes idées pour **Automation+** (une règle « reporter ») et pour **Form+** (un champ « créneau ») sont lues et notées chez GFS. Ce sont des demandes à d'autres apps : GFS ne leur en pose aucune tant que le porteur ne l'a pas demandé.

## Pourquoi

Ta page dit où tu en es (0.15.0) ; GFS doit dire la même chose à ses utilisateurs : la bonne référence, les bonnes clés de réglages (sinon « Enregistrer » est refusé pour tes superpositions et tes agendas), la bonne note de sécurité. Le porteur a choisi les liens directs ; la règle S3 reste intacte pour tout le reste de la suite,
l'exception est dite et datée.

## Fait quand

`GFS-ETAT.md` dit « 005 · lue », et « 005 · faite » quand ton `kit/` est à `ed935b1` ou après, que « Adresses que l'app appelle » a une adresse par ligne, que ta section « Sécurité » dit la vérité sur S3 (six hôtes, le joker voulu par le porteur) et que ton manifeste proposé porte les cinq clés de réglages.
