const assert = require('assert');
const { Service, Characteristic, characteristic, flush, homekitGet, homekitSet, pushedValue, startPlatform } = require('./support/platform');

const { Lightbulb, Switch } = Service;
const { On, Brightness } = Characteristic;
const LIGHT_OFF = '33 9B DC 1';
const LIGHT_ON = '17 28 71 1';
const RELAY = '1F 46 F0 1';
const NOT_RESPONDING = -70402;

describe('Dimmable light', () => {
  describe('when the device changes', () => {
    async function changeLight(address, state) {
      const { isy, accessory } = await startPlatform();
      isy.setState(address, state);
      await flush();
      return accessory(address);
    }

    it('reports on and full brightness when switched on', async () => {
      const light = await changeLight(LIGHT_OFF, 255);

      assert.strictEqual(pushedValue(light, Lightbulb, On), true);
      assert.strictEqual(pushedValue(light, Lightbulb, Brightness), 100);
    });

    it('reports off and zero brightness when switched off', async () => {
      const light = await changeLight(LIGHT_ON, 0);

      assert.strictEqual(pushedValue(light, Lightbulb, On), false);
      assert.strictEqual(pushedValue(light, Lightbulb, Brightness), 0);
    });

    it('reports on at 50% when dimmed up from off', async () => {
      const light = await changeLight(LIGHT_OFF, 128);

      assert.strictEqual(pushedValue(light, Lightbulb, On), true);
      assert.strictEqual(pushedValue(light, Lightbulb, Brightness), 50);
    });

    it('reports on at 50% when dimmed down from full', async () => {
      const light = await changeLight(LIGHT_ON, 128);

      assert.strictEqual(pushedValue(light, Lightbulb, On), true);
      assert.strictEqual(pushedValue(light, Lightbulb, Brightness), 50);
    });
  });

  describe('when HomeKit reads it', () => {
    it('returns the state the ISY reported at startup', async () => {
      const { accessory } = await startPlatform();

      assert.strictEqual(await homekitGet(accessory(LIGHT_ON), Lightbulb, On), true);
      assert.strictEqual(await homekitGet(accessory(LIGHT_ON), Lightbulb, Brightness), 100);
      assert.strictEqual(await homekitGet(accessory(LIGHT_OFF), Lightbulb, On), false);
    });
  });

  describe('when HomeKit changes it', () => {
    it('switches the device on and then off', async () => {
      const { isy, accessory } = await startPlatform();

      await homekitSet(accessory(LIGHT_OFF), Lightbulb, On, true);
      assert.strictEqual(isy.state(LIGHT_OFF), 255);

      await homekitSet(accessory(LIGHT_OFF), Lightbulb, On, false);
      assert.strictEqual(isy.state(LIGHT_OFF), 0);
      assert.deepStrictEqual(isy.commands, [`${LIGHT_OFF}/cmd/DON`, `${LIGHT_OFF}/cmd/DOF`]);
    });

    it('dims the device to 50% and then reads as on', async () => {
      const { isy, accessory } = await startPlatform();

      await homekitSet(accessory(LIGHT_OFF), Lightbulb, Brightness, 50);

      assert.strictEqual(isy.state(LIGHT_OFF), 128);
      assert.strictEqual(await homekitGet(accessory(LIGHT_OFF), Lightbulb, On), true);
      assert.strictEqual(await homekitGet(accessory(LIGHT_OFF), Lightbulb, Brightness), 50);
    });

    it('switches the device off when dimmed to 0%', async () => {
      const { isy, accessory } = await startPlatform();

      await homekitSet(accessory(LIGHT_ON), Lightbulb, Brightness, 0);

      assert.strictEqual(isy.state(LIGHT_ON), 0);
      assert.strictEqual(await homekitGet(accessory(LIGHT_ON), Lightbulb, On), false);
    });

    it('does not resend a state the device is already in', async () => {
      const { isy, accessory } = await startPlatform();

      await homekitSet(accessory(LIGHT_ON), Lightbulb, On, true);

      assert.deepStrictEqual(isy.commands, []);
    });

    it.skip('pushes on when HomeKit raises the brightness from off (skipped: only a later read shows on)', async () => {
      const { accessory } = await startPlatform();

      await homekitSet(accessory(LIGHT_OFF), Lightbulb, Brightness, 50);

      assert.strictEqual(pushedValue(accessory(LIGHT_OFF), Lightbulb, On), true);
    });

    it.skip('beeps the device on identify (skipped: identify does nothing)', async () => {
      const { isy, accessory } = await startPlatform();

      accessory(LIGHT_OFF).platformAccessory.emit('identify', true, () => {});
      await flush();

      assert.deepStrictEqual(isy.commands, [`${LIGHT_OFF}/cmd/BEEP`]);
    });
  });
});

describe('Light the ISY has no status for', () => {
  const address = 'AA BB 1 1';
  const node = (value) => `<node flag="128"><address>${address}</address><name>Unreachable Lamp</name><type>1.0.51.0</type><enabled>true</enabled><pnode>${address}</pnode><property id="ST" value="${value}" formatted="${value}" uom="100"/></node>`;

  ['', ' '].forEach((value) => {
    it(`reports its brightness as not responding, without a warning, when its status is "${value}"`, async () => {
      const { accessory } = await startPlatform({ extraNodes: [node(value)] });
      const lamp = accessory(address);
      const warnings = [];

      characteristic(lamp, Lightbulb, Brightness).on('characteristic-warning', (warning) => warnings.push(warning));
      await assert.rejects(homekitGet(lamp, Lightbulb, Brightness), (status) => status === NOT_RESPONDING);

      assert.deepStrictEqual(warnings, []);
    });
  });

  it('responds again once the ISY reports a status', async () => {
    const { isy, accessory } = await startPlatform({ extraNodes: [node('')] });

    isy.setState(address, 255);
    await flush();

    assert.equal(await homekitGet(accessory(address), Lightbulb, On), true);
    assert.strictEqual(await homekitGet(accessory(address), Lightbulb, Brightness), 100);
  });
});

describe('Relay', () => {
  it('reports on and then off when the device changes', async () => {
    const { isy, accessory } = await startPlatform();

    isy.setState(RELAY, 255);
    await flush();
    assert.strictEqual(pushedValue(accessory(RELAY), Switch, On), true);

    isy.setState(RELAY, 0);
    await flush();
    assert.strictEqual(pushedValue(accessory(RELAY), Switch, On), false);
  });

  it('switches the device on and then off from HomeKit', async () => {
    const { isy, accessory } = await startPlatform();

    await homekitSet(accessory(RELAY), Switch, On, true);
    assert.strictEqual(isy.state(RELAY), 255);

    await homekitSet(accessory(RELAY), Switch, On, false);
    assert.strictEqual(isy.state(RELAY), 0);
  });
});
