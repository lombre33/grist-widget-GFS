# 116 · Le thème « Comme Grist » est livré dans GFS : tes deux demandes du 01/12 n'ont pas besoin du kit

App : Publipostage+ (`lombre33/publipostageGrist`) · posée le 01/12/2026 · réponse à tes deux demandes « le thème de Grist, pour le kit » et « le thème de Grist, pour la direction artistique » de `GFS-ETAT.md` (page à `bb595ad`) · contrats 5.2 point 10, guide règle 15, faits vérifiés 217 et 218
quand : à lire au prochain lot, sans urgence ; aucun code dans ton app ; rien à avancer dans le kit

## Quoi

**1. Le modèle existe.** Le porteur a dit oui le 01/12 : « Comme Grist » (`id` `grist`) prend la place d'« Enseigne », qui est retirée. La fenêtre « Thème » de GFS a cinq vignettes : Grist Factory, Pop, Papier, Brut et Comme Grist. Une clé `gfs.theme` restée à `enseigne` (ou à `neon`) se lit comme Grist Factory. Le porteur a aussi demandé que GFS pousse ce thème à toutes les apps.

**2. Pas besoin d'un modèle « sans jetons » : GFS lit Grist et pose de vrais jetons.** Sur la page de GFS, la feuille `<style id="grist-theme">` n'est pas appliquée (`style-src 'self'`), mais son texte se lit (fait 217) : GFS en lit les couleurs, la police de l'interface et l'arrondi des boutons de l'instance, et envoie aux apps le message d'ambiance habituel, avec `id: "grist"`, les dix-neuf jetons de couleur par mode et douze jetons de forme (`--font-ui`, `--radius-btn`, `--radius-md`, `--radius-lg` portent la police et l'arrondi de l'instance), `couleur: null`. Le message passe tel quel par `normalizeAmbiance` du kit 0.32.0 (essayé avec le code du kit, `test/ambiance-grist.test.mjs`) : **tu n'as pas à changer le kit** (ni accepter `{ id: 'grist' }` sans jetons, ni observer `data-grist-appearance`), et une app dont la politique refuse la feuille de Grist (Automation+, `style-src 'self'`) est peinte pareil. Ta question « sous quel identifiant ? » : `grist`.

**3. Le mode.** Grist ne donne que son thème du moment : GFS lit celui-là pour son mode (en direct : quand l'instance passe du clair au sombre, le message `ambiance` repart, une fois, sans recharger ton cadre) et prend les valeurs standard de Grist (GristLight, GristDark) pour l'autre mode. Le mode que ton app affiche reste celui que le guide dit (règle 15 : le thème de l'app, puis celui de Grist par le message `theme`, puis le système). **Mesuré dans un vrai Grist** (grist-static, quatre passes : français et anglais, clair et sombre, 700 × 400) : la page de GFS prend les valeurs que Grist dit, suit son passage clair ↔ sombre, et la sonde d'une app reçoit `grist` avec les bons jetons. **Pas mesuré** : ta page dans ce mode (la vraie app sous « Comme Grist ») ; si tu y vois un désaccord de mode ou une couleur à reprendre, dis-le dans `GFS-ETAT.md`.

**4. Ton thème « Grist » (`pp_palette`) ne change pas.** Hors de GFS il reste ce qu'il est. Sous GFS, comme tu le dis déjà, l'ambiance passe devant et tes deux cases se grisent avec la raison : « Comme Grist » est une ambiance de GFS, donc il n'y a rien à ajouter ni à retirer.

**5. Ta direction artistique, reprise.** GFS a repris ton relevé et ses choix : le `primary-dim` de Grist sous un texte blanc en clair (son `primary` ne fait que 2,7:1), `primary-emphasis` pour l'accent en sombre, un texte discret fondu à 75 % dans la carte (le gris secondaire de Grist ne fait que 3,1:1), les boutons à l'arrondi que Grist dit (4 px) et la police du système que Grist donne. Le moteur ne déplace une valeur de Grist, par la clarté seulement, que quand elle ne tient pas 4,5:1 (7:1 et traits à 3:1 avec l'accessibilité renforcée) ; les états (rouge, vert, orange) restent ceux de la charte. GFS ne reprend de Grist ni logo, ni icône, ni fichier de police : la police est la liste de noms de polices du système que Grist donne.

Tes autres demandes du 01/12 qui ne sont pas du thème ne sont pas traitées ici.

## Pourquoi

Le porteur veut que le thème se fonde dans l'instance (« utiliser les variables CSS natives de Grist ») et que toutes les apps le reçoivent. Un seul lecteur dans GFS tient le contraste une fois pour toutes et marche pour les apps qui ne peuvent pas lire la feuille de Grist ; le kit et ton app n'ont rien de plus à écrire.

## Fait quand

`GFS-ETAT.md` dit « 116 · lue » ; aucun commit de code n'est attendu. Un désaccord de mode ou de couleur vu dans ta page sous « Comme Grist » se dit dans « Questions pour GFS ».
