/*
 * Runs the engine off the page's main thread, so the page stays responsive while the many futures are worked out.
 *
 *   const w = new Worker('engine.worker.js');
 *   w.postMessage({ id: 1, fn: 'futureRows', args: [plan, 1, 125] });      // any function the engine exports
 *   w.onmessage = e => { e.data.id; e.data.result; e.data.error; };
 *
 * A plan and every result are plain data, so they pass between threads as they are. Functions do not: use the calls that take
 * a key (sensitivityByKey, sweepOne, breakPoint) instead of the ones that take a driver.
 * To use several cores, start several workers and give each a slice of the futures: futureRows(plan, 1, 125), (plan, 126, 250), …
 * then put the rows together in order and call summarise(plan, rows) on any thread. Future k is the same wherever it is run.
 * Browsers do not start workers from file://, so a page opened that way has to call the engine directly.
 */
importScripts('engine.js');
self.onmessage = e => {
  const { id, fn, args } = e.data || {};
  try {
    if (typeof self.FactoryModel[fn] !== 'function') throw new Error('The engine has no function called ' + fn);
    self.postMessage({ id, result: self.FactoryModel[fn](...(args || [])) });
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message || err) });
  }
};
