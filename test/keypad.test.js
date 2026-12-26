const assert = require('assert');
const { Service, Characteristic, flush, pushedValue, startPlatform } = require('./support/platform');

const { ProgrammableSwitchEvent } = Characteristic;
const KEYPAD = '18 55 FA 1';
const BUTTON = '18 55 FA 3';

async function press(address, control) {
  const { isy, accessory } = await startPlatform();
  const service = accessory(KEYPAD).platformAccessory.getServiceById(Service.StatelessProgrammableSwitch, address);
  const events = [];
  service.getCharacteristic(ProgrammableSwitchEvent).on('change', ({ newValue }) => events.push(newValue));
  isy.trigger(address, control);
  await flush();
  return events;
}

describe('Keypad dimmer', () => {
  it('reports load changes as light brightness', async () => {
    const { isy, accessory } = await startPlatform();

    isy.setState(KEYPAD, 128);
    await flush();

    assert.strictEqual(pushedValue(accessory(KEYPAD), Service.Lightbulb, Characteristic.On), true);
    assert.strictEqual(pushedValue(accessory(KEYPAD), Service.Lightbulb, Characteristic.Brightness), 50);
  });

  [
    ['DON', 'SINGLE_PRESS'],
    ['DFON', 'DOUBLE_PRESS'],
    ['BRT', 'LONG_PRESS'],
  ].forEach(([control, event]) => {
    it(`maps ${control} to ${event}`, async () => {
      assert.deepStrictEqual(await press(KEYPAD, control), [ProgrammableSwitchEvent[event]]);
      assert.deepStrictEqual(await press(BUTTON, control), [ProgrammableSwitchEvent[event]]);
    });
  });
});
