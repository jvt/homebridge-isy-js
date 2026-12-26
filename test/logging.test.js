const assert = require('assert');
const { flush, startPlatform } = require('./support/platform');

const LIGHT = '33 9B DC 1';
const KEYPAD_BUTTON = '18 55 FA 3';

function messages(log, level) {
  return log.entries.filter(([entryLevel]) => entryLevel === level).map(([, message]) => message);
}

async function changeDevices(config) {
  const { isy, log, accessory } = await startPlatform({ config });
  isy.setState(LIGHT, 255);
  isy.trigger(LIGHT, 'DON');
  isy.trigger(KEYPAD_BUTTON, 'DON');
  await flush();
  return { log, name: accessory(LIGHT).displayName };
}

const isDeviceChatter = (message) => /Incoming update|triggered|not mapped|Mapping to|platform accessory/.test(message);

describe('Logging', () => {
  it('keeps device updates out of the info log', async () => {
    const { log } = await changeDevices();

    assert.deepStrictEqual(messages(log, 'info').filter(isDeviceChatter), []);
  });

  it('names the device in the debug log of an update', async () => {
    const { log, name } = await changeDevices();

    assert.notStrictEqual(name, '');
    assert(messages(log, 'debug').some((message) => message.startsWith(`${name}: Incoming update to Status`)));
  });

  it('logs device updates at info when debug logging is turned on in the plugin settings', async () => {
    const { log, name } = await changeDevices({ debugLoggingEnabled: true });

    assert(messages(log, 'info').some((message) => message.startsWith(`${name}: Incoming update to Status`)));
  });

  it('keeps the rule that decided each device out of the info log at startup', async () => {
    const { log } = await startPlatform();

    assert(messages(log, 'debug').some((message) => message.includes('due to rule')));
    assert.deepStrictEqual(messages(log, 'info').filter((message) => message.includes('due to rule')), []);
  });

  [
    'Websocket subscription error: Error: connect ECONNREFUSED',
    'Websocket subscription failure: 401',
    'Websocket subscription aborted.',
    'Websocket subscription timed out after 5000 milliseconds.',
    'Websocket close failed: Error: closed',
    'Guardian: Detected no activity in more then 60 seconds. Reinitializing web sockets',
    'Error loading from elk: timeout',
  ].forEach((problem) => {
    it(`warns when the ISY connection reports "${problem}"`, async () => {
      const { log, platform } = await startPlatform();

      platform.isy.logger(problem);

      assert(messages(log, 'warn').includes(problem));
    });
  });
});
