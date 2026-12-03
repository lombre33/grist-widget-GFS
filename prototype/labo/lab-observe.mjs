// Des pages de Grist ouvertes, une par personne, et ce que le serveur envoie à chacune : l'ordre de recharger (`docShutdown`, ou une navigation, ou un nouvel `openDoc`) et les
// lignes d'une table qui arrivent ou partent en direct (`docUserAction`). Sert aux mesures de ce qui recharge (run-permissions-annuaire.mjs,
// run-permissions-niveaux.mjs). Il faut `GRIST_MULTI=1 bash vrai-serveur.sh` : la page de connexion d'essai ouvre une session par personne.
import { GRIST } from './lab-multi.mjs';

export const short = mail => mail.split('@')[0];
export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
export const fresh = () => ({ types: {}, shutdown: 0, opens: 0, navs: 0, added: 0, removed: 0, updated: 0, touched: new Set() });

// Ouvre le document `docUrl` pour `email` dans `browser` ; `table` : la table dont on compte les lignes qui arrivent et partent. Rend { email, page, log }.
export async function watch(browser, email, docUrl, table = 'Docs') {
  const context = await browser.newContext();
  const page = await context.newPage();
  const watcher = { email, page, log: fresh() };
  page.on('websocket', ws => {
    ws.on('framereceived', frame => {
      let message = null;
      try { message = JSON.parse(frame.payload); } catch (error) { return; }
      const log = watcher.log;
      const type = message.type || (message.error ? 'error' : 'reply');
      log.types[type] = (log.types[type] || 0) + 1;
      if (type === 'docShutdown') log.shutdown += 1;
      if (type === 'docUserAction' && message.data && Array.isArray(message.data.docActions)) {
        for (const action of message.data.docActions) {
          if (action[1] !== table) continue;
          log.touched.add(action[0]);
          if (action[0] === 'AddRecord') log.added += 1;
          else if (action[0] === 'BulkAddRecord') log.added += action[2].length;
          else if (action[0] === 'RemoveRecord') log.removed += 1;
          else if (action[0] === 'BulkRemoveRecord') log.removed += action[2].length;
          else if (/Update/.test(action[0])) log.updated += 1;
        }
      }
    });
    ws.on('framesent', frame => { try { if (JSON.parse(frame.payload).method === 'openDoc') watcher.log.opens += 1; } catch (error) { /* autre message */ } });
  });
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) watcher.log.navs += 1; });
  await page.goto(`${GRIST}/test/login?username=${encodeURIComponent(email)}&name=${encodeURIComponent(short(email))}&password=x&next=&signInSubmitButton=login`);
  await page.goto(docUrl, { waitUntil: 'load' });
  await page.waitForTimeout(7000);
  watcher.log = fresh();
  return watcher;
}

// Ce que la page a reçu depuis la dernière remise à zéro : { reload, shutdown, opens, added, removed, updated }.
export function summary(watcher) {
  const log = watcher.log;
  return { reload: log.shutdown > 0 || log.navs > 0 || log.opens > 0, shutdown: log.shutdown, opens: log.opens, added: log.added, removed: log.removed, updated: log.updated };
}

// Une phrase pour une ligne de résultats : « ana:RECHARGE  bob:non (+1/-0 lignes en direct) ».
export const sayWatch = (watchers, seen) => watchers.map(watcher => {
  const s = seen[short(watcher.email)];
  return `${short(watcher.email)}:${s.reload ? 'RECHARGE' : 'non'}${s.added || s.removed ? ` (+${s.added}/-${s.removed} lignes en direct)` : ''}`;
}).join('  ');
