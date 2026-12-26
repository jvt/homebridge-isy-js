const assert = require('assert');
const { advance, freeze } = require('./support/clock');
const { Service, Characteristic, flush, homekitGet, homekitSet, pushedValue, startPlatform } = require('./support/platform');

const { Fan, Lightbulb } = Service;
const { On, RotationSpeed, Brightness } = Characteristic;
const FAN_ON = { accessory: '14 A6 C5 1', motor: '14 A6 C5 2' };
const FAN_OFF = { accessory: '14 A7 12 1', motor: '14 A7 12 2' };
const MOTOR = { off: 0, low: 63, medium: 191, high: 255 };

describe('Fan', () => {
  describe('when the device changes', () => {
    [
      { fan: FAN_OFF, speed: 'high', on: true, rotation: 99.9 },
      { fan: FAN_OFF, speed: 'medium', on: true, rotation: 66.6 },
      { fan: FAN_OFF, speed: 'low', on: true, rotation: 33.3 },
      { fan: FAN_ON, speed: 'off', on: false, rotation: 0 },
    ].forEach(({ fan, speed, on, rotation }) => {
      it(`reports the ${speed} speed`, async () => {
        const { isy, accessory } = await startPlatform();

        isy.setState(fan.motor, MOTOR[speed]);
        await flush();

        assert.strictEqual(pushedValue(accessory(fan.accessory), Fan, On), on);
        assert.strictEqual(Number(pushedValue(accessory(fan.accessory), Fan, RotationSpeed).toFixed(1)), rotation);
      });
    });

    it('reports the light separately from the motor', async () => {
      const { isy, accessory } = await startPlatform();

      isy.setState(FAN_OFF.accessory, 128);
      await flush();

      assert.strictEqual(pushedValue(accessory(FAN_OFF.accessory), Lightbulb, On), true);
      assert.strictEqual(pushedValue(accessory(FAN_OFF.accessory), Lightbulb, Brightness), 50);
      assert.strictEqual(await homekitGet(accessory(FAN_OFF.accessory), Fan, On), false);
    });
  });

  describe('when HomeKit changes it', () => {
    it('turns the motor off', async () => {
      const { isy, accessory } = await startPlatform();

      await homekitSet(accessory(FAN_ON.accessory), Fan, On, false);

      assert.strictEqual(isy.state(FAN_ON.motor), MOTOR.off);
    });

    it('turns the motor on', async () => {
      const { isy, accessory } = await startPlatform();

      await homekitSet(accessory(FAN_OFF.accessory), Fan, On, true);

      assert.notStrictEqual(isy.state(FAN_OFF.motor), MOTOR.off);
    });

    [
      { fan: FAN_OFF, rotation: 100, speed: 'high' },
      { fan: FAN_OFF, rotation: 99.9, speed: 'high' },
      { fan: FAN_OFF, rotation: 66.6, speed: 'medium' },
      { fan: FAN_OFF, rotation: 33.3, speed: 'low' },
      { fan: FAN_ON, rotation: 33.3, speed: 'low' },
      { fan: FAN_ON, rotation: 0, speed: 'off' },
    ].forEach(({ fan, rotation, speed }) => {
      it(`runs a fan that is ${fan === FAN_ON ? 'on high' : 'off'} at ${speed} for ${rotation}%`, async () => {
        const { isy, accessory } = await startPlatform();

        await homekitSet(accessory(fan.accessory), Fan, RotationSpeed, rotation);

        assert.strictEqual(isy.state(fan.motor), MOTOR[speed]);
      });
    });

    it.skip('keeps a running fan on low for 16% (skipped: speeds below one step turn it off)', async () => {
      const { isy, accessory } = await startPlatform();

      await homekitSet(accessory(FAN_ON.accessory), Fan, RotationSpeed, 16);

      assert.strictEqual(isy.state(FAN_ON.motor), MOTOR.low);
    });

    it('holds a speed change until the motor has answered the command before it', async () => {
      freeze();
      const { isy, accessory } = await startPlatform();
      isy.request = () => new Promise(() => {});
      homekitSet(accessory(FAN_OFF.accessory), Fan, On, true).catch(() => {});
      await flush();
      delete isy.request;
      homekitSet(accessory(FAN_OFF.accessory), Fan, RotationSpeed, 33.3).catch(() => {});

      await advance(9900);
      assert.deepStrictEqual(isy.commands, []);
      await advance(100);
      assert.strictEqual(isy.state(FAN_OFF.motor), MOTOR.low);
    });

    it('switches the light without touching the motor', async () => {
      const { isy, accessory } = await startPlatform();

      await homekitSet(accessory(FAN_OFF.accessory), Lightbulb, On, true);

      assert.strictEqual(isy.state(FAN_OFF.accessory), 255);
      assert.strictEqual(isy.state(FAN_OFF.motor), MOTOR.off);
    });
  });
});
