// mimics Bun, which defines the web worker globals in forked child processes too
global.self = global;
global.postMessage = function () {};
global.addEventListener = function () {};
