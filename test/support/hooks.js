const { mock } = require('node:test');
const { stopPlatforms } = require('./platform');

const log = console.log;

exports.mochaHooks = {
  beforeEach() {
    console.log = (...message) => message[0] !== 'Converter added' && log(...message);
  },
  afterEach() {
    console.log = log;
    mock.timers.reset();
    stopPlatforms();
  },
};
