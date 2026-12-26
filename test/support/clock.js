const { mock } = require('node:test');
const { flush } = require('./platform');

const STEP = 100;

function freeze() {
  mock.timers.enable({ apis: ['setTimeout'] });
}

async function advance(milliseconds) {
  await flush();
  for (let elapsed = 0; elapsed < milliseconds; elapsed += STEP) {
    mock.timers.tick(STEP);
    await flush();
  }
}

module.exports = { advance, freeze };
