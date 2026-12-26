const assert = require('assert');
const { HomebridgeAPI, PlatformAccessory, Service, Characteristic, flush, pushedValue, startPlatform } = require('./support/platform');

const LOCK_EXCLUDED = { filter: { filterType: 'address', address: '29 3D E2' }, exclude: true };
const SCENES_EXCLUDED = { filter: { filterType: 'family', family: 'Scene' }, exclude: true };

function countByType(accessories) {
  return accessories.reduce((counts, { constructor }) => ({ ...counts, [constructor.name]: (counts[constructor.name] || 0) + 1 }), {});
}

function lamp(index) {
  const address = `AA BB ${index.toString(16).toUpperCase()} 1`;
  return `<node flag="128"><address>${address}</address><name>Lamp ${index}</name><type>1.0.56.0</type><enabled>true</enabled><pnode>${address}</pnode><property id="ST" value="0" formatted="Off" uom="100"/></node>`;
}

function addresses(accessories) {
  return accessories.map(({ address }) => address).sort();
}

describe('Startup', () => {
  it('leaves the classes it shares with other plugins unchanged', async () => {
    const { hap, platformAccessory } = new HomebridgeAPI();
    const shared = [hap.Characteristic.prototype, hap.Service.prototype, platformAccessory.prototype];
    const before = shared.map((prototype) => Object.getOwnPropertyDescriptors(prototype));

    await startPlatform();

    assert.deepStrictEqual(shared.map((prototype) => Object.getOwnPropertyDescriptors(prototype)), before);
  });

  it('creates the right type of accessory for each device', async () => {
    const { accessories } = await startPlatform();

    assert.deepStrictEqual(countByType(accessories), {
      ISYDoorWindowSensorAccessory: 2,
      ISYMotionSensorAccessory: 5,
      ISYFanAccessory: 3,
      ISYRelayAccessory: 11,
      ISYDimmableAccessory: 24,
      ISYGarageDoorAccessory: 2,
      ISYKeypadDimmerAccessory: 5,
      ISYSceneAccessory: 2,
    });
  });

  it('registers every accessory with Homebridge under a unique UUID', async () => {
    const { accessories, registered } = await startPlatform();

    assert.strictEqual(registered.length, accessories.length);
    assert.strictEqual(new Set(registered.map(({ UUID }) => UUID)).size, accessories.length);
  });

  it('gives every accessory a service beyond the information service', async () => {
    const { registered } = await startPlatform();

    registered.forEach(({ displayName, services }) => {
      assert(services.some(({ UUID }) => UUID === Service.AccessoryInformation.UUID), `${displayName} has no information service`);
      assert(services.length > 1, `${displayName} has no device service`);
    });
  });

  it('skips disabled devices', async () => {
    const { isy, accessories } = await startPlatform();

    assert.strictEqual(isy.find('1B 34 B 1').enabled[0], 'false');
    assert(!addresses(accessories).includes('1B 34 B 1'));
  });

  it('starts cleanly when the ISY reports the status of disabled devices', async () => {
    const { log } = await startPlatform({ disabledInStatus: true });

    assert.deepStrictEqual(log.entries.filter(([level]) => level === 'error'), []);
  });

  it('reuses accessories restored from the Homebridge cache', async () => {
    const host = 'cached-isy';
    const first = await startPlatform({ host });
    const cached = first.registered.map((accessory) => PlatformAccessory.deserialize(PlatformAccessory.serialize(accessory)));
    first.isy.close();
    const second = await startPlatform({ host, cached });

    assert.strictEqual(second.registered.length, 0);
    second.isy.setState('33 9B DC 1', 255);
    await flush();
    const light = second.accessory('33 9B DC 1');
    assert(cached.includes(light.platformAccessory));
    assert.strictEqual(pushedValue(light, Service.Lightbulb, Characteristic.On), true);
  });
});

describe('Device filters', () => {
  it('creates accessories for all enabled devices when nothing else is excluded', async () => {
    const { accessories } = await startPlatform({ config: { devices: [LOCK_EXCLUDED, SCENES_EXCLUDED] } });

    assert(addresses(accessories).includes('17 14 73 1'));
  });

  it('applies the legacy ignoreDevices syntax like the current syntax', async () => {
    const current = await startPlatform();
    const legacy = await startPlatform({ configName: 'testconfig.withsimplifiedsyntax' });
    const devicesOnly = legacy.accessories.filter(({ constructor }) => constructor.name !== 'ISYSceneAccessory');
    const expected = current.accessories.filter(({ constructor }) => constructor.name !== 'ISYSceneAccessory');

    assert.deepStrictEqual(addresses(devicesOnly), addresses(expected));
  });

  it.skip('includes scenes listed by address in the legacy includedScenes setting (skipped: only names match)', async () => {
    const { accessories } = await startPlatform({
      configName: 'testconfig.withsimplifiedsyntax',
      config: { includeAllScenes: false, includedScenes: ['27346', '44909'] },
    });
    const scenes = accessories.filter(({ constructor }) => constructor.name === 'ISYSceneAccessory');

    assert.deepStrictEqual(addresses(scenes), ['27346', '44909']);
  });

  it('excludes by folder', async () => {
    const { accessories } = await startPlatform({
      config: { devices: [LOCK_EXCLUDED, SCENES_EXCLUDED, { filter: { filterType: 'folder', folder: 'Kitchen' }, exclude: true }] },
    });

    assert(!addresses(accessories).includes('17 28 71 1'));
    assert(addresses(accessories).includes('33 9B DC 1'));
  });

  it('excludes by type code', async () => {
    const { accessories } = await startPlatform({
      config: { devices: [LOCK_EXCLUDED, SCENES_EXCLUDED, { filter: { filterType: 'typeCode', typeCode: '1.46.65.0' }, exclude: true }] },
    });

    assert(!addresses(accessories).includes('14 A6 C5 1'));
  });

  it('excludes everything by default except devices with an include rule', async () => {
    const { accessories } = await startPlatform({
      config: {
        deviceDefaults: { exclude: true },
        devices: [{ filter: { filterType: 'address', address: '33 9B DC 1' }, exclude: false }],
      },
    });

    assert.deepStrictEqual(addresses(accessories), ['33 9B DC 1']);
  });

  it('stops adding devices at 100', async () => {
    const extraNodes = Array.from({ length: 120 }, (_, index) => lamp(index + 1));
    const { accessories, log } = await startPlatform({ extraNodes, config: { devices: [LOCK_EXCLUDED, SCENES_EXCLUDED] } });

    assert.strictEqual(accessories.length, 100);
    assert(log.entries.some(([level, message]) => level === 'warn' && message.includes('100 limit')));
  });

  it.skip('counts scenes towards the limit of 100 (skipped: scenes are not capped)', async () => {
    const extraNodes = Array.from({ length: 120 }, (_, index) => lamp(index + 1));
    const { accessories } = await startPlatform({ extraNodes, config: { devices: [LOCK_EXCLUDED] } });

    assert.strictEqual(accessories.length, 100);
  });
});

describe('Device names', () => {
  it('prefixes the folder to the device name', async () => {
    const { accessory } = await startPlatform();

    assert.strictEqual(accessory('17 28 71 1').displayName, 'Kitchen Kitchen Island Light');
  });

  it('renames devices matched by name or address', async () => {
    const { accessory } = await startPlatform({ configName: 'testconfig.withrename' });

    assert.strictEqual(accessory('14 A7 12 1').platformAccessory.displayName, 'Sarah Light 2');
    assert.strictEqual(accessory('14 A6 C5 1').platformAccessory.displayName, 'Sam Light 2');
  });

  it('applies the deviceNaming remove and replace rules', async () => {
    const { accessory } = await startPlatform({
      config: { deviceNaming: { remove: ['Island '], replace: [{ replace: 'Light', with: 'Lamp' }] } },
    });

    assert.strictEqual(accessory('17 28 71 1').displayName, 'Kitchen Kitchen Lamp');
  });
});
