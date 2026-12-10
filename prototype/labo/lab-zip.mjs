// Ce que les essais du « Télécharger en ZIP » ont en commun (run-zip.mjs, run-zip-pj.mjs) : les lignes de l'explorateur, le panneau de la tâche, le téléchargement d'un
// ZIP relu par Python `zipfile`, les articles de menu, et le filtre des pièces jointes (ralentir ou refuser un téléchargement du serveur).
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createI18n } from '../js/i18n/i18n.js';
import { waitForToast, rowOf } from './lab-pdf.mjs';

const { t } = createI18n(process.env.LAB_LANG || 'fr');
export const ME = 'essai@example.com';
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const exact = text => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
export const said = (frame, text) => waitForToast(frame, exact(text));
export const folderRow = (frame, name) => frame.locator('.ls-row.folder', { has: frame.locator('.t', { hasText: exact(name) }) });
export const fileRow = (frame, name) => frame.locator('.ls-row:not(.folder)', { has: frame.locator('.t', { hasText: exact(name) }) });
export const panel = frame => frame.locator('[data-fk="download-panel"]');
export const dir = mkdtempSync(join(tmpdir(), 'gfs-zip-'));
let counter = 0;

// Le ZIP relu par Python : la liste des entrées { name, dir, size, sha, crcOk } et le résultat de `testzip` (le premier fichier abîmé, ou null).
export function readZip(file) {
  const script = `
import sys, json, zipfile, hashlib
z = zipfile.ZipFile(sys.argv[1])
out = {'bad': z.testzip(), 'entries': []}
for info in z.infolist():
    data = z.read(info.filename) if not info.is_dir() else b''
    out['entries'].append({'name': info.filename, 'dir': info.is_dir(), 'size': info.file_size, 'sha': hashlib.sha256(data).hexdigest(), 'utf8': bool(info.flag_bits & 0x800), 'head': data[:16].hex()})
print(json.dumps(out))`;
  const result = spawnSync('python3', ['-I', '-c', script, file], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`Python n'a pas lu le ZIP : ${result.stderr}`);
  return JSON.parse(result.stdout);
}

// Attend le téléchargement que `act` provoque, l'enregistre, et rend { name, zip } (le ZIP relu).
export async function downloaded(page, act) {
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), act()]);
  const file = join(dir, `${counter++}-${download.suggestedFilename()}`);
  await download.saveAs(file);
  return { name: download.suggestedFilename(), zip: readZip(file) };
}
export const listOf = zip => zip.entries.map(entry => entry.name).sort();

export const openMenu = async (frame, locator) => { await locator.click({ button: 'right' }); await frame.locator('.menu').waitFor(); };
export const zipItem = (frame, key) => frame.getByRole('menuitem', { name: new RegExp(`^${t(key).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) });
export const closeMenus = async (page, frame) => { await page.keyboard.press('Escape'); await frame.locator('.menu').waitFor({ state: 'detached' }).catch(() => {}); };
export const stamp = () => { const now = new Date(); const pad = number => String(number).padStart(2, '0'); return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`; };

// Le filtre des téléchargements de pièces (le cadre d'envoi de GFS les demande au serveur) : `hook.delay` les ralentit (le panneau se voit), `hook.fail` en refuse (par
// numéro de pièce : le serveur répond 500).
export async function hookDownloads(context) {
  const hook = { delay: 0, fail: new Set() };
  await context.route(/\/attachments\/\d+\/download/, async route => {
    const id = /attachments\/(\d+)\/download/.exec(route.request().url())[1];
    if (hook.delay) await new Promise(resolve => setTimeout(resolve, hook.delay));
    if (hook.fail.has(id)) return route.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, body: 'boom' });
    return route.continue();
  });
  return hook;
}

// Un premier favori : la table de rangement naît (avec l'accord) et GFS connaît la personne.
export async function pinFirst(run, name) {
  const { page, frame } = run;
  await rowOf(frame, name).hover();
  await rowOf(frame, name).locator('.rb.pin').click();
  await frame.locator('.mod.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.waitForFunction(() => document.querySelector('.ls-row .rb.pin.on'), null, { timeout: 20000 });
  await page.waitForTimeout(500);
}
