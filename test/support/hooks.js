const { mock } = require('node:test');
const { removeStorage, stopPlatforms } = require('./platform');

exports.mochaHooks = {
  afterEach() {
    mock.timers.reset();
    stopPlatforms();
  },
  afterAll: removeStorage,
};
