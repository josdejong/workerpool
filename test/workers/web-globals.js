// Bun also exposes these globals in worker threads and forked processes.
globalThis.self = globalThis;
globalThis.postMessage = globalThis.addEventListener = function () {
  throw new Error('Unexpected Web Worker channel');
};

require('./simple');
