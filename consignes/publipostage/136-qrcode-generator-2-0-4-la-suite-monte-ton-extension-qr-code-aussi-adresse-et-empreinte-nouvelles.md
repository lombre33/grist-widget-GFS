# 136 · `qrcode-generator` 2.0.4 : la suite monte, ton extension « QR code » aussi (adresse et empreinte nouvelles)

App : Publipostage+ · posée le 23/12/2026 · décision du porteur du 23/12 (carte de Form+ : « Celle de la suite, mise à jour ») · règle 19 (d) du guide des apps
quand : à ton prochain lot, sans urgence ; une adresse et une empreinte à changer dans ta politique, une vérification de ton code QR ; dis ta montée dans « Changements qui touchent GFS »

## Quoi

1. **Monte `qrcode-generator` de 1.4.4 à 2.0.4** (la dernière stable, publiée le 07/08/2025, MIT). Form+ la prend à la même version (sa 049) : la suite change d'un seul coup. Chez toi, l'extension « QR code » (chargée au premier code QR dessiné) :
   - **l'adresse change** : la politique de `index.html` nomme aujourd'hui `https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js` ; mets `https://cdn.jsdelivr.net/npm/qrcode-generator@2.0.4/dist/qrcode.js` (le fichier est dans `dist/` depuis la 2.0), avec l'empreinte `sha384-e9EFD6BGC90bkW9aDV5xbbBfzwN7G8YImHao2lfLVKV/hPB0E0go+H3I64h7oHtA` (calculée par GFS le 23/12 sur le fichier du paquet npm, 56 694 octets). Dans ta liste de bibliothèques, la version devient 2.0.4.
   - **le fichier est le même qu'avant à une ligne près** : dans `renderTo2dContext`, la ligne et la colonne étaient inversées ; corrigé. L'appel (`qrcode(type, niveau)`, `addData`, `make`, `createSvgTag`, `createDataURL`) ne change pas. **Vérifie que ton code QR se lit toujours** (à l'insertion, à la Lecture, à l'export) ; si tu dessines par `renderTo2dContext` (un `canvas`), la 1.4.4 dessinait le code transposé : la 2.0 le corrige.
2. **Dis ta montée dans « Changements qui touchent GFS »** (l'adresse et l'empreinte que tu as mises). GFS réécrit alors sa copie (catalogue, copie vendorisée, déclaration de l'extension) ; d'ici là elle reste à 1.4.4.

## Pourquoi

Form+ a deux fois la même fonction : son générateur de QR code (`qrcodejs`, sans version) et celui de la suite. La règle 19 dit de reprendre celui de la suite ; mais la suite n'était pas à la dernière stable. Le porteur a répondu « celle de la suite, mise à jour » (23/12) : la suite monte, toutes ses apps avec elle. Le pas est petit : une ligne du fichier change.

## Fait quand

Ta page dit « 136 · lue » dès que tu as vu la consigne, et « 136 · faite » quand `main` nomme l'adresse de la 2.0.4 avec son empreinte, que ton code QR se lit comme avant et que ta suite d'essais est verte ; tu dis dans « Changements qui touchent GFS » ce que tu as mis.
