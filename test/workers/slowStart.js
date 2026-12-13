// a worker which takes a while to start up
var workerpool = require('../../');

var start = Date.now();
while (Date.now() - start < 200) {
  // busy, like loading a large script
}

workerpool.worker({
  add: function (a, b) {
    return a + b;
  }
});
