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

const isPlumbing = (message) => /not mapped|mapped to|platform accessory/.test(message);

describe('Logging', () => {
  it('logs a device update at info, named by device', async () => {
    const { log, name } = await changeDevices();

    assert.notStrictEqual(name, '');
    assert(messages(log, 'info').some((message) => message.startsWith(`${name}: Incoming update to Status`)));
  });

  it('logs a device command at info, named by device', async () => {
    const { log, name } = await changeDevices();

    assert(messages(log, 'info').some((message) => message.startsWith(`${name}: `) && message.endsWith('triggered.')));
  });

  it('logs a keypad button press at info', async () => {
    const { log } = await changeDevices();

    assert(messages(log, 'info').some((message) => message.endsWith('DON received. Mapping to SINGLE_PRESS.')));
  });

  it('logs each device action once at info', async () => {
    const { log } = await changeDevices();

    assert.strictEqual(messages(log, 'info').filter((message) => /Incoming update to Status|Status \(ST\) updated/.test(message)).length, 1);
  });

  it('keeps how an update was handled out of the info log', async () => {
    const { log } = await changeDevices();

    assert.deepStrictEqual(messages(log, 'info').filter(isPlumbing), []);
  });

  it('logs how an update was handled at info when debug logging is turned on in the plugin settings', async () => {
    const { log } = await changeDevices({ debugLoggingEnabled: true });

    assert(messages(log, 'info').some(isPlumbing));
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
