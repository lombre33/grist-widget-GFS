// Un réseau simulé entre le navigateur et le vrai serveur Grist du labo (demande du porteur du 11/12 : voir où en est un import long) : un relais TCP qui retarde chaque sens
// (`oneWayMs`) et plafonne le débit MONTANT de chaque connexion (`upConn`, octets par seconde ; 0 : sans plafond), donc un envoi de pièce jointe qui dure assez pour qu'on le voie
// avancer. Le serveur écoute sur `upstream` (`GRIST_PORT=8485 GRIST_DOCKER_ARGS="-e APP_HOME_URL=http://127.0.0.1:8484" bash vrai-serveur.sh`), le relais sur `port` (8484 : ce que les
// essais attendent) ; `set({ oneWayMs, upConn })` change le réseau en cours d'essai.
import { createServer, connect } from 'node:net';

export function startRelay({ port = 8484, upstream = 8485, oneWayMs = 0, upConn = 0 } = {}) {
  const net = { oneWayMs, upConn };
  // Un sens : les octets reçus sont rendus plus tard (retard + temps du plafond), dans l'ordre.
  function side(from, to, capped) {
    const queue = [];
    let last = 0;
    let free = 0;
    let timer = null;
    const drain = () => {
      timer = null;
      while (queue.length && queue[0].at <= Date.now()) {
        const item = queue.shift();
        if (to.destroyed) continue;
        if (item.chunk) to.write(item.chunk); else if (item.end) to.end(); else to.destroy();
      }
      if (queue.length) timer = setTimeout(drain, Math.max(1, queue[0].at - Date.now()));
    };
    const push = item => {
      last = Math.max(last, item.at);
      item.at = last;
      queue.push(item);
      if (!timer) timer = setTimeout(drain, Math.max(1, item.at - Date.now()));
    };
    from.on('data', chunk => {
      const now = Date.now();
      let ready = now;
      if (capped && net.upConn) { free = Math.max(free, now) + (chunk.length / net.upConn) * 1000; ready = free; }
      push({ at: ready + net.oneWayMs, chunk });
    });
    from.on('end', () => push({ at: Date.now() + net.oneWayMs, end: true }));
    from.on('close', () => push({ at: Date.now() + net.oneWayMs + 5, close: true }));
    from.on('error', () => push({ at: Date.now(), close: true }));
  }
  const open = new Set(); // les connexions en cours : `close` les coupe, sinon une connexion gardée vivante par le serveur retient le relais (et l'essai) indéfiniment
  const server = createServer(client => {
    const up = connect(upstream, '127.0.0.1');
    for (const socket of [client, up]) { open.add(socket); socket.on('close', () => open.delete(socket)); }
    side(client, up, true);
    side(up, client, false);
  });
  return new Promise(resolve => server.listen(port, '127.0.0.1', () => resolve({
    set: next => Object.assign(net, next),
    close: () => new Promise(done => { server.close(done); for (const socket of open) socket.destroy(); }),
  })));
}

// Plafonne l'envoi du NAVIGATEUR lui-même (`Network.emulateNetworkConditions`, octets par seconde ; 0 : sans plafond), sur la page et sur chaque sous-cadre qui a sa propre session
// (le cadre d'envoi de GFS est isolé) : le relais seul ne suffit pas, car les octets d'un petit fichier tiennent dans les tampons de la boucle locale, et le navigateur croit alors
// l'envoi fini en un instant (il dirait « 100 % » avant que le serveur n'ait rien reçu).
export function throttleBrowserUpload(context, page, bytesPerSecond) {
  const sessions = new Map();
  const apply = async target => {
    try {
      if (!sessions.has(target)) sessions.set(target, await context.newCDPSession(target));
      const session = sessions.get(target);
      await session.send('Network.enable');
      await session.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: bytesPerSecond || -1 });
    } catch (error) {
      sessions.delete(target); // un sous-cadre du même processus que sa page n'a pas de session à lui : celle de la page le couvre
    }
  };
  const all = () => Promise.all([page, ...page.frames()].map(apply));
  const again = frame => { apply(frame); };
  page.on('frameattached', again);
  page.on('framenavigated', again);
  return { set: next => { bytesPerSecond = next; return all(); }, ready: all };
}
