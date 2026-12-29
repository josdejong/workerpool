const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const workerpool = require('../src');

// Exercise the browser bundle on both sides without installing a global Worker.
const bundle = fs.readFileSync(require.resolve('../dist/workerpool.js'), 'utf8');

function browser(globals) {
  const context = { navigator: { hardwareConcurrency: 2 }, setTimeout, clearTimeout, ...globals };
  context.self = context;
  vm.runInNewContext(bundle, context);
  return context.workerpool;
}

describe('Web Worker messageFilter', function () {
  it('filters ready, progress and result messages before changing pool state', async function () {
    const requests = [];
    const events = [];
    const progress = [];
    const worker = new EventTarget();
    worker.postMessage = data => requests.push(data);
    worker.terminate = () => {};
    const wp = browser({ Worker: function () { return worker; } });
    const pool = wp.pool('test.js', {
      messageFilter(data, event) {
        assert.strictEqual(data, event.data);
        events.push(event);
        return event.origin === 'https://example.com';
      }
    });
    function send(data, origin = 'https://example.com') {
      const event = new MessageEvent('message', { data, origin });
      worker.dispatchEvent(event);
      assert.strictEqual(events.pop(), event);
    }

    try {
      const pending = pool.exec('add', [2, 3], { on: value => progress.push(value) });
      send('ready', 'https://other.example');
      assert.strictEqual(requests.length, 0);
      send('ready');
      const id = requests[0].id;
      send({ id, isEvent: true, payload: 'ignored' }, 'https://other.example');
      send({ id, isEvent: true, payload: 'working' });
      send({ id, result: 0 }, 'https://other.example');
      send({ id, result: 5 });
      assert.deepStrictEqual(progress, ['working']);
      assert.strictEqual(await pending, 5);
    } finally {
      await pool.terminate(true);
    }
  });

  it('passes the original event to the worker before invoking a registered method', function () {
    const replies = [];
    const events = [];
    const target = new EventTarget();
    const wp = browser({
      addEventListener: target.addEventListener.bind(target),
      postMessage: data => replies.push(data)
    });
    const calls = [];
    wp.worker({
      add(...args) {
        calls.push(args);
        return args[0] + args[1];
      }
    }, {
      messageFilter(data, event) {
        events.push(event);
        return data.id === 2;
      }
    });

    const ignored = new MessageEvent('message', { data: { id: 1, method: 'add', params: [1, 1] } });
    const accepted = new MessageEvent('message', { data: { id: 2, method: 'add', params: [2, 3] } });
    target.dispatchEvent(ignored);
    target.dispatchEvent(accepted);
    assert.strictEqual(events[0], ignored);
    assert.strictEqual(events[1], accepted);
    assert.deepStrictEqual(calls, [[2, 3]]);
    assert.strictEqual(replies.length, 2);
    assert.strictEqual(replies[0], 'ready');
    assert.strictEqual(replies[1].result, 5);
  });

  for (const workerType of ['thread', 'process']) {
    it('leaves Node ' + workerType + ' messages alone', async function () {
      const pool = workerpool.pool({ workerType, messageFilter: () => false });
      try {
        assert.strictEqual(await pool.exec(function () { return 42; }), 42);
      } finally {
        await pool.terminate(true);
      }
    });
  }
});
