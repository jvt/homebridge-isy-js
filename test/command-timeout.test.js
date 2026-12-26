const assert = require('assert');
const { advance, freeze } = require('./support/clock');
const { Service, Characteristic, flush, homekitSet, startPlatform } = require('./support/platform');

const { Lightbulb } = Service;
const { Brightness, On } = Characteristic;
const LIGHT = '18 55 FA 1';
const NEXT_COMMAND = [`${LIGHT}/cmd/DON/128`];

async function queueBehindUnansweredCommand(config) {
  freeze();
  const { isy, log, accessory } = await startPlatform({ config: { devices: [], ...config } });
  const light = accessory(LIGHT);
  isy.request = () => new Promise(() => {});
  homekitSet(light, Lightbulb, On, true).catch(() => {});
  await flush();
  delete isy.request;
  homekitSet(light, Lightbulb, Brightness, 50).catch(() => {});
  const warnings = log.entries.filter(([level, message]) => level === 'warn' && message.includes('commandTimeout'));
  return { isy, warnings };
}

async function assertNextCommandSentAfter(isy, milliseconds) {
  await advance(milliseconds - 100);
  assert.deepStrictEqual(isy.commands, []);
  await advance(100);
  assert.deepStrictEqual(isy.commands, NEXT_COMMAND);
}

describe('Command timeout', () => {
  [2000, 15000].forEach((commandTimeout) => {
    it(`waits the configured ${commandTimeout} ms for an unanswered command`, async () => {
      const { isy, warnings } = await queueBehindUnansweredCommand({ commandTimeout });

      await assertNextCommandSentAfter(isy, commandTimeout);
      assert.strictEqual(warnings.length, 0);
    });
  });

  [undefined, null].forEach((commandTimeout) => {
    it(`waits 10 seconds when the setting is ${commandTimeout}`, async () => {
      const { isy, warnings } = await queueBehindUnansweredCommand({ commandTimeout });

      await assertNextCommandSentAfter(isy, 10000);
      assert.strictEqual(warnings.length, 0);
    });
  });

  [0, -1, '5000', 2147483648].forEach((commandTimeout) => {
    it(`waits 10 seconds and warns once when the setting is ${JSON.stringify(commandTimeout)}`, async () => {
      const { isy, warnings } = await queueBehindUnansweredCommand({ commandTimeout });

      await assertNextCommandSentAfter(isy, 10000);
      assert.strictEqual(warnings.length, 1);
    });
  });

  it('can be set in the Homebridge UI', () => {
    const { schema, layout } = require('../config.schema.json');
    const { type, default: defaultValue, minimum, maximum } = schema.properties.commandTimeout;

    assert.deepStrictEqual({ type, defaultValue, minimum, maximum }, { type: 'integer', defaultValue: 10000, minimum: 1, maximum: 2147483647 });
    assert.ok(layout.includes('commandTimeout'));
  });
});
