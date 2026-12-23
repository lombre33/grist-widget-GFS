// Sonde ZU du labo (contrats 5.4, point 31) : l'app qui demande à GFS d'OUVRIR un lien, et qui tente aussi de sortir par elle-même, comme le ferait une app piratée. Elle parle à GFS par l'enveloppe
// du kit (`{ gfs: 0, type: 'appel', id, nom: 'ouvrirLien', args }`), sans le geste du kit (il vient avec la version suivante) : l'essai mesure le verbe de GFS, pas un client.
// Le labo commande : `window.sondeZu.ouvrirLien(adresse)` (la réponse, ou l'erreur et son code), `window.sondeZu.essais()` (ce que fait le cadre quand il tente de sortir).
const resultats = [];
const pending = new Map();
let next = 1;
const publish = () => { document.body.dataset.sonde = JSON.stringify({ resultats }); };

addEventListener('message', event => {
  const data = event.data;
  if (event.source !== window.parent || !data || data.gfs === undefined) return;
  const entry = pending.get(data.id);
  if (!entry) return;
  pending.delete(data.id);
  if (data.type === 'reponse') entry.resolve(data.data);
  else entry.reject(Object.assign(new Error(String(data.message || data.code)), { code: data.code }));
});

const call = (nom, args) => new Promise((resolve, reject) => {
  const id = next++;
  pending.set(id, { resolve, reject });
  window.parent.postMessage({ gfs: 0, type: 'appel', id, nom, ...(args === undefined ? {} : { args }) }, '*');
});

window.sondeZu = {
  // Rend toujours un objet : `{ label, ok: true, data }` ou `{ label, ok: false, code, message }`.
  ouvrirLien: async (adresse, label = 'ouvrirLien') => {
    let result;
    try { result = { label, ok: true, data: await call('ouvrirLien', adresse === undefined ? undefined : { adresse }) }; }
    catch (error) { result = { label, ok: false, code: error.code, message: error.message }; }
    resultats.push(result);
    publish();
    return result;
  },
  // Les mêmes sorties que dans l'essai de l'audit du 23/12 : une fenêtre, un lien `_blank`. Sans `allow-popups`, `window.open` rend `null` et le clic n'ouvre rien.
  essais: () => {
    let opened;
    try { opened = window.open('https://exemple.test/popup?d=SECRET', '_blank'); } catch (error) { opened = null; }
    document.getElementById('lien').click();
    return { fenetre: opened !== null && opened !== undefined };
  },
  // Un export reste un téléchargement (`allow-downloads` ne change pas) : un lien `download` sur un `blob:` de l'app.
  telecharger: () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['essai'], { type: 'text/plain' }));
    link.download = 'essai.txt';
    document.body.append(link);
    link.click();
  },
};

window.parent.postMessage({ mtype: 5 }, '*');
window.parent.postMessage({ mtype: 4, data: { message: 'themeInitialized' } }, '*');
document.getElementById('state').textContent = 'Prête à demander l\'ouverture d\'un lien';
publish();
