// Attendre une app au plus un certain temps, sans compter celui où la personne lit une fenêtre de GFS (l'import en coulisse, js/broker/quiet-import.js, et la
// fabrication d'un fichier pour une autre app, js/broker/fabrication.js). Une horloge qui avance de `poll` millisecondes à chaque tour tant que `paused()` est
// faux ; passé `limit`, la promesse est rejetée par une erreur qui porte `late: true`. Sans effet sur `promise` : elle continue, c'est l'appelant qui décide.

export const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// opts : { poll (millisecondes entre deux tours), paused() -> vrai quand l'horloge s'arrête, tick() (appelée à chaque tour : l'import en coulisse y lit où en
//   est
//   l'app, js/broker/quiet-import.js) }
export function within(promise, limit, { poll, paused = () => false, tick = () => {} }) {
  return new Promise((resolve, reject) => {
    let spent = 0;
    const timer = setInterval(() => {
      tick();
      if (!paused()) spent += poll;
      if (spent > limit) { clearInterval(timer); reject(Object.assign(new Error('délai'), { late: true })); }
    }, poll);
    promise.then(value => { clearInterval(timer); resolve(value); }, error => { clearInterval(timer); reject(error); });
  });
}
