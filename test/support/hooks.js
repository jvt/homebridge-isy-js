const { mock } = require('node:test');
const { stopPlatforms } = require('./platform');

exports.mochaHooks = {
  afterEach() {
    mock.timers.reset();
    stopPlatforms();
  },
};
