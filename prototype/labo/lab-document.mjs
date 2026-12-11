// Ce que les essais de « Ouvrir comme document dans Publipostage+ » (run-pdf-document.mjs, run-pdf-document-blocs.mjs) se partagent : trouver l'app ouverte, lire ce qu'elle montre du document, le menu d'un
// fichier, l'état des tables, et le retour à l'explorateur après un rechargement de GFS.
import { reloadGfs } from './lab-atelier.mjs';

export const APP = 'Publipostage+';
// Les noms anglais, le cas normal depuis la 104 de l'app : sans eux, elle pose d'abord sa question « Mise à jour des noms de vos tables ».
export const MODELS = 'Publipostage_Templates';

export const appFrame = page => page.frames().find(each => /\/prototype\/apps\/publipostage\//.test(each.url()) && !each.isDetached());

// Ce que la personne voit dans l'app : le texte du document, ses titres, son nom, sa phrase d'état ; et sa forme (tableaux, cases, fonds, images) pour les essais du lot 2.
export const shown = page => {
  const app = appFrame(page);
  if (!app) return Promise.resolve(null);
  return app.evaluate(() => {
    const editor = document.querySelector('.ProseMirror');
    const tables = Array.from(editor.querySelectorAll('table')).map(table => ({
      rows: table.querySelectorAll('tr').length, cells: table.querySelectorAll('td, th').length, text: table.textContent,
      spans: Array.from(table.querySelectorAll('td, th')).filter(cell => cell.colSpan > 1 || cell.rowSpan > 1).length,
      fills: Array.from(table.querySelectorAll('td, th')).map(cell => cell.style.backgroundColor).filter(Boolean),
      borders: Array.from(table.querySelectorAll('td, th')).map(cell => cell.getAttribute('data-border-top') || 'set').filter((value, at, all) => all.indexOf(value) === at),
      whiteText: Array.from(table.querySelectorAll('span')).some(span => /rgb\(255, 255, 255\)|#fff/i.test(span.style.color)),
    }));
    return {
      text: editor.textContent, status: document.getElementById('status-msg').textContent, name: document.getElementById('template-name').value,
      headings: Array.from(editor.querySelectorAll('h1, h2, h3')).map(node => node.textContent), tables,
      images: Array.from(editor.querySelectorAll('img:not(.ProseMirror-separator)')).map(image => ({ w: image.naturalWidth, h: image.naturalHeight, shown: Math.round(image.getBoundingClientRect().width), type: image.src.slice(5, 15) })),
    };
  }).catch(() => null);
};

export const menuItems = frame => frame.locator('.menu .menu-item').evaluateAll(nodes => nodes.map(node => ({ label: node.querySelector('.menu-label').textContent, greyed: node.getAttribute('aria-disabled') === 'true' })));
export const itemOf = (frame, item) => frame.locator('.menu .menu-item', { hasText: item });
export const ask = frame => frame.locator('.mod.ask');
export const snapshot = async run => ({
  models: (await run.rest.rows(MODELS)).map(row => ({ id: row.id, name: row.Name, content: row.Content, type: row.TemplateType })),
  files: JSON.stringify((await run.rest.rows('GFS_Files')).map(row => [row.id, row.Name])),
});

// Le GFS qui repart : l'app ouverte revient d'elle-même, l'explorateur se rouvre à la main (le bouton « Fichiers » du bandeau).
export async function toExplorer(run) {
  run.frame = await reloadGfs(run);
  // Le rangement de GFS (favoris, dossiers) demande son accord pour créer sa table, une fois : la personne l'accorde.
  if (await run.frame.locator('.mod.ask').count()) await run.frame.locator('[data-fk="ask-yes"]').click();
  await run.page.waitForTimeout(600);
  if (!(await run.frame.locator('.ex').isVisible().catch(() => false))) await run.frame.locator('#floater-files').click({ timeout: 8000 }).catch(() => {});
  await run.frame.locator('.ex').waitFor();
}
