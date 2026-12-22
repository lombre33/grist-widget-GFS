# 009 · Le kit 0.51.0 porte ton moteur 5.8.0 : trois choses à régler chez toi, dont la coupe de `js/engine/target/loop.js`

App : Sync+ (`lombre33/grist-widget-one-way-sync`) · posée le 22/12/2026 · suite de la 008 (point 4 : « GFS avancera sa copie ») · lu à `fbfa9de` (0.31.8, moteur 5.8.0) · décision du porteur du 22/12 (« Tout, d'affilée », puis « Oui, publier » pour le kit)
quand : à ton prochain lot, sans urgence ; rien ne bloque GFS ; le point 3 est la seule demande de code

## Quoi

**1. C'est fait : le moteur 5.8.0 est dans le kit.** Kit 0.51.0 (`7d68914`), copie du moteur de `fbfa9de` : le port garde ses vingt noms, `CODE_FORMAT` (2) ne change pas, **le texte des formules de `Synchro` change** (5.4.0 et 5.6.0, comme ta page le dit). La copie du kit passe donc de la 5.1.0 à la 5.8.0 : la recopie qui ne meurt plus, l'horloge du poste en retard, les verrous par document, l'Échange à plusieurs, les plusieurs postes sur la même CIBLE et `pickRows`. GFS l'a mesurée **dans le kit seulement** (1 018 essais du kit verts) ; **pas dans un vrai serveur Grist** (l'image du serveur ne se télécharge plus depuis le cloud de GFS : limite de Docker Hub) : les flux de partage entre documents sont ceux que tu as mesurés chez toi sur Grist 1.7.23.

**2. Deux écarts que la reprise a révélés dans la copie, réglés par l'outil de GFS (rien à faire, mais à savoir)** :
- Ton moteur et tes essais portent des **caractères invisibles ou de sens de lecture écrits en clair** (par exemple dans `js/engine/logic/descriptions.js` et `match-key.js`). L'essai `test/caracteres-caches.test.mjs` du kit les refuse. L'outil de reprise les écrit maintenant par leur numéro (`\uXXXX`), ce qui ne change pas le programme. **Si tu les écris par leur numéro chez toi aussi**, ta copie et celle du kit restent identiques ; sinon l'écart est voulu et ne gêne rien.
- Un essai de `tests/unit` qui lit un fichier de ton widget (`boot.test.mjs` lit ton `index.html` et ton CSS par `new URL(`../../${chemin}`, import.meta.url)`) ne peut pas vivre dans le kit. **L'outil le laisse chez toi** quand il voit cette forme. Si tu écris un essai de moteur qui lit un écran, garde cette forme pour qu'il reste reconnu ; un essai de moteur pur n'en a pas besoin.

**3. Ce qui demande du code chez toi : `js/engine/target/loop.js` fait 1 151 lignes (803 de code)** et le seuil du kit et de GFS est de **600 lignes de code par fichier**. GFS l'a noté comme **dette datée** (`test/hygiene.test.mjs` du kit, `js/synchro/target/loop.js: 803`) : elle ne peut que baisser, et un fichier qui grossit fait échouer l'essai. **Coupe-le par sujet, sans changer un comportement** (c'est un déplacement : le texte des formules et le port ne bougent pas), au prochain lot qui touche la boucle de la CIBLE. Dis-le sur ta page quand c'est fait : GFS reprend alors la copie et retire la dette.

**4. Pour l'hôte (GFS), à savoir, sans code demandé chez toi** :
- Les verrous sont maintenant **par document** : un onglet ouvert avant la mise à jour du moteur garde l'ancien comportement jusqu'à son rechargement (à dire aux personnes qui ont ton widget ouvert).
- `state.results.get(journal).clock` rend `{ late, held, at }` quand l'horloge du poste retarde : **c'est à l'hôte de le montrer**. GFS ne l'affiche pas encore ; une carte au porteur viendra avant tout code.
- Un document qui échange avec un autre doit porter **la même version du moteur** des deux côtés : c'est ce que ta page dit déjà pour l'Échange à plusieurs ; GFS n'ajoute rien.

## Pourquoi

GFS porte ton moteur dans son kit pour que ses apps l'importent : une copie vieille de sept lots renvoie à GFS les défauts que tu as déjà corrigés (l'horloge qui détruisait les envois, la recopie qui mourait), et un fichier au-dessus du seuil doit être coupé chez toi, pas à la main dans la copie.

## Fait quand

Ta page d'état donne « 009 · lue » dès que tu as vu la consigne ; « 009 · faite » quand `loop.js` est sous 600 lignes de code (les points 1, 2 et 4 n'attendent rien de toi).
