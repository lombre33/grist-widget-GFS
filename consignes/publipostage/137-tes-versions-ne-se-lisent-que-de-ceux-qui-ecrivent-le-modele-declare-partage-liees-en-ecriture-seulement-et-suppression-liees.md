# 137 · Tes versions ne se lisent que de ceux qui écrivent le modèle : déclare `partage.liees` (clé `Jeton`, écriture seulement) et `suppression.liees`

App : Publipostage+ · posée le 23/12/2026 · décision du porteur du 23/12 (étude « Historique des modifications par app » : « Sécuriser d'abord, puis le magasin ») · contrats 2.4 et 11.19 point 9, faits vérifiés 373
quand : à ton prochain lot ; deux déclarations dans ton `gfs.json`, aucune colonne, aucune table ; dis-le dans « Changements qui touchent GFS »

## Quoi

1. **Le défaut, mesuré le 23/12 dans un vrai Grist 1.7.19 (quatre comptes, ton vrai manifeste, le vrai plan de partage de GFS)** : `Publipostage_Versions` n'a aucune règle d'accès. Dans un document partagé, **tout le monde lit les versions de tous les modèles**, y compris celui qui n'a aucun partage et la personne qui ne fait que lire le document, avec ce qu'un auteur avait retiré avant de partager (ton Données est compressé, pas chiffré). Et un éditeur y ajoute (auteur et date de son choix), modifie et efface les versions d'un modèle qu'il ne possède pas.
2. **GFS sait maintenant relier tes versions à leur modèle par `Jeton`** (une clé de texte, pas une Référence : tu n'ajoutes **aucune colonne**) et ne les donner qu'à ceux qui **écrivent ou administrent** le modèle. Une lectrice du modèle lit le modèle, pas son passé. Ajoute à ton `gfs.json`, dans le fichier `Publipostage_Modeles` :
   - `partage: { liees: [{ table: "Publipostage_Versions", colonne: "Jeton", fichier: "Jeton", acces: "ecriture" }] }` ;
   - `suppression.liees: [{ table: "Publipostage_Versions", colonne: "Jeton", fichier: "Jeton" }]` : à « Supprimer définitivement », les versions du modèle partent avec lui (aujourd'hui elles restent, orphelines, dans le document). À la corbeille, elles restent : restaurer rend tout.
   GFS les déclare déjà dans **sa copie** de ton manifeste : tant que ton `gfs.json` ne les dit pas, l'essai « même manifeste que l'app » les écarte ; dès que tu les écris, ils se confondent. Les noms anglais (`Publipostage_Templates`, `Token`) passent par l'adaptation des noms, comme `poids`.
3. **Ce que ton code doit tenir** :
   - **Ne jamais écrire une version sans `Jeton`** : une version sans clé n'est lisible que du propriétaire du document.
   - **Ton enregistrement « modèle + version » dans la même liasse est bon** (mesuré : il passe pour qui écrit le modèle).
   - **Une lectrice du modèle ne lit aucune version et n'en ajoute aucune** : la liste de ses versions est vide et un ajout est refusé par Grist. Regarde ce que ton écran « Versions » montre dans ce cas ; la règle de la suite est « grisé, jamais masqué » avec la phrase qui dit pourquoi (« Seuls ceux qui modifient ce modèle voient ses versions ») plutôt qu'une liste vide qui laisse croire qu'il n'y en a pas. Dis dans ta page ce que tu as fait.
   - **L'auteur et l'heure d'une version restent ce que tu écris** (un éditeur du modèle peut encore les falsifier) : le magasin de versions du kit les mettra par formule de Grist ; il fera l'objet d'une consigne à part, rien à faire ici.
4. **Le partage doit être activé ou complété** : si ta table `Publipostage_Versions` naît après que le propriétaire a activé le partage, elle reste ouverte jusqu'à son « Compléter le partage… ». GFS le lui propose ; ne l'écris pas toi-même.

## Pourquoi

Les versions sont le « retour en arrière » de Publipostage+ ; elles gardent l'état d'avant. Sans règle, elles défont le partage : ce qu'on retire d'un modèle avant de le partager reste lisible dans son historique. Le porteur a choisi de sécuriser les versions d'abord, puis d'en faire un magasin commun à toutes les apps.

## Fait quand

Ta page dit « 137 · lue » dès que tu as vu la consigne, et « 137 · faite » quand ton `gfs.json` dit les deux déclarations, que ton écran « Versions » dit quelque chose à qui ne les lit pas, et que ta suite d'essais est verte ; tu le dis dans « Changements qui touchent GFS ». GFS rejoue alors son essai avec ta vraie app.
