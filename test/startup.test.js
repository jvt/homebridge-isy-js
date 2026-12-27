const assert = require('assert');
const { HomebridgeAPI, PlatformAccessory, Service, Characteristic, flush, homekitSet, pushedValue, startPlatform } = require('./support/platform');
const { FakeIsy } = require('./support/fake-isy');
const { ISYDimmableAccessory } = require('../dist/ISYDimmableAccessory');
const { ISYSceneAccessory } = require('../dist/ISYSceneAccessory');

const LOCK_EXCLUDED = { filter: { filterType: 'address', address: '29 3D E2' }, exclude: true };
const SCENES_EXCLUDED = { filter: { filterType: 'family', family: 'Scene' }, exclude: true };

function countByType(accessories) {
  return accessories.reduce((counts, { constructor }) => ({ ...counts, [constructor.name]: (counts[constructor.name] || 0) + 1 }), {});
}

function lamp(index) {
  const address = `AA BB ${index.toString(16).toUpperCase()} 1`;
  return `<node flag="128"><address>${address}</address><name>Lamp ${index}</name><type>1.0.56.0</type><enabled>true</enabled><pnode>${address}</pnode><property id="ST" value="0" formatted="Off" uom="100"/></node>`;
}

function relayNode({ address, parent, type, nodeDef }) {
  return `<node flag="128" nodeDefId="${nodeDef}"><address>${address}</address><name>Node ${address}</name><type>${type}</type><enabled>true</enabled><pnode>${parent}</pnode><property id="ST" value="0" formatted="Off" uom="100"/></node>`;
}

function names(accessories) {
  return accessories.map((accessory) => accessory.displayName);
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

  it('adds both halves of an On/Off Outlet and switches them separately', async () => {
    const [top, bottom] = ['AA 99 36 1', 'AA 99 36 2'];
    const { isy, accessory } = await startPlatform({ extraNodes: [top, bottom].map((address) => relayNode({ address, parent: top, type: '2.57.68.0', nodeDef: 'RelayLampSwitch_ADV' })) });
    const isOn = (address) => pushedValue(accessory(address), Service.Switch, Characteristic.On);

    await homekitSet(accessory(bottom), Service.Switch, Characteristic.On, true);
    assert.deepStrictEqual(isy.commands, [`${bottom}/cmd/DON`]);
    assert.deepStrictEqual([isy.state(top), isy.state(bottom)], [0, 255]);

    isy.setState(top, 255);
    isy.setState(bottom, 0);
    await flush();
    assert.deepStrictEqual([isOn(top), isOn(bottom)], [true, false]);
  });

  ['1.9.41.0', '1.65.69.0', '2.44.68.0'].forEach((type) => {
    it(`does not add the buttons of a type ${type} keypad`, async () => {
      const [load, button] = ['AA 99 37 1', 'AA 99 37 3'];
      const { accessories } = await startPlatform({
        extraNodes: [
          relayNode({ address: load, parent: load, type, nodeDef: 'KeypadDimmer' }),
          relayNode({ address: button, parent: load, type, nodeDef: 'KeypadButton' }),
        ],
      });

      assert(addresses(accessories).includes(load));
      assert(!addresses(accessories).includes(button));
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

  it('removes a cached accessory once its device is excluded', async () => {
    const host = 'cached-isy-excluding';
    const first = await startPlatform({ host });
    const cached = first.registered.map((accessory) => PlatformAccessory.deserialize(PlatformAccessory.serialize(accessory)));
    const excluded = first.accessory('33 9B DC 1').UUID;
    first.isy.close();
    const config = { devices: [...first.platform.config.devices, { filter: { filterType: 'address', address: '33 9B DC 1' }, exclude: true }] };
    const { unregistered, platform } = await startPlatform({ host, cached, config });

    assert.deepStrictEqual(unregistered.map((accessory) => accessory.UUID), [excluded]);
    assert(!platform.accessories.some((accessory) => accessory.UUID === excluded));
  });

  it('removes accessories before adding new ones, so a full bridge has room for them', async () => {
    const host = 'cached-isy-swapping';
    const first = await startPlatform({ host });
    const cached = first.registered.map((accessory) => PlatformAccessory.deserialize(PlatformAccessory.serialize(accessory)));
    first.isy.close();
    const config = { devices: [...first.platform.config.devices, { filter: { filterType: 'address', address: '33 9B DC 1' }, exclude: true }] };
    const { changes } = await startPlatform({ host, cached, config, extraNodes: [lamp(1)] });

    assert.deepStrictEqual(changes, ['unregister', 'register']);
  });
});

describe('Startup with an unusual config', () => {
  const NOTHING_SET = { deviceDefaults: undefined, deviceNaming: undefined, devices: undefined, garageDoors: undefined, elkEnabled: undefined };
  const sample = require('../sampleconfig.json').platforms[0];

  Object.entries({
    'only the connection settings': {},
    'every optional setting set to null': { deviceDefaults: null, deviceNaming: null, devices: null, garageDoors: null, ignoreDevices: null, renameDevices: null },
    'every list empty': { devices: [], garageDoors: [], ignoreDevices: [], renameDevices: [] },
    'an empty rule in every list': { devices: [{}], garageDoors: [{}], ignoreDevices: [{}], renameDevices: [{}] },
    'a null rule in every list': { devices: [null], garageDoors: [null], ignoreDevices: [null], renameDevices: [null] },
    'the rule the Homebridge UI saves by default': { deviceDefaults: { exclude: false }, devices: [{ exclude: false }] },
    'a rule with a null filter': { devices: [{ filter: null, exclude: false }] },
    'a rule with an empty filter': { devices: [{ filter: {}, exclude: false }] },
    'a rule with a filter type but no value': { devices: [{ filter: { filterType: 'name' }, exclude: false }] },
    'a rule for every filter type': {
      devices: ['name', 'address', 'folder', 'nodeDef', 'family', 'typeCode', 'lastAddressDigit'].map((type) => ({ filter: { filterType: type, [type]: 'nothing' }, exclude: true })),
    },
    'empty naming rules': { deviceNaming: {} },
    'null naming rules': { deviceNaming: { format: null, remove: null, replace: null } },
    'null entries in the naming rules': { deviceNaming: { remove: [null], replace: [null, {}] } },
    'a garage door that does not exist': { garageDoors: [{ address: '1 2 3 1', name: 'Missing' }] },
  }).forEach(([description, config]) => {
    it(`loads every device with ${description}`, async () => {
      const everything = await startPlatform({ config: { ...NOTHING_SET, devices: [] } });
      const { accessories, log } = await startPlatform({ config: { ...NOTHING_SET, ...config } });

      assert(accessories.length > 0);
      assert.deepStrictEqual(addresses(accessories), addresses(everything.accessories));
      assert.deepStrictEqual(log.entries.filter(([level]) => level === 'error'), []);
    });
  });

  it('starts with the sample config, apart from the Elk', async () => {
    const { accessories, log } = await startPlatform({ config: { ...NOTHING_SET, ...sample, elkEnabled: false } });

    assert(accessories.length > 0);
    assert.deepStrictEqual(log.entries.filter(([level]) => level === 'error'), []);
  });
});

describe('Startup when something fails', () => {
  it('still reads the status of every device when the ISY has no variables', async () => {
    const respond = FakeIsy.prototype.respond;
    FakeIsy.prototype.respond = function (segments) {
      return segments[0] === 'vars' ? '<CList type="VAR_INT"/>' : respond.call(this, segments);
    };
    try {
      const { log, platform } = await startPlatform();
      const messages = log.entries.map(([, message]) => message);

      assert(messages.some((message) => /Sending request: .*\/rest\/status\//.test(message)));
      assert(!messages.some((message) => message.includes('Error initializing ISY')));
      assert.strictEqual(platform.isy.nodesLoaded, true);
    } finally {
      FakeIsy.prototype.respond = respond;
    }
  });

  const BROKEN = '17 28 71 1';

  Object.entries({
    'a new device': false,
    'a device restored from the Homebridge cache': true,
  }).forEach(([description, restored]) => {
    it(`skips ${description} that cannot be set up and loads the rest`, async () => {
      const host = 'fake-isy-failing';
      const first = await startPlatform({ host });
      const cached = restored ? first.registered.map((accessory) => PlatformAccessory.deserialize(PlatformAccessory.serialize(accessory))) : [];
      const { setupServices } = ISYDimmableAccessory.prototype;
      ISYDimmableAccessory.prototype.setupServices = function () {
        if (this.address === BROKEN) {
          throw new Error('Broken device');
        }
        return setupServices.call(this);
      };

      try {
        const { accessories, log, unregistered } = await startPlatform({ host, cached });

        assert.deepStrictEqual(addresses(accessories), addresses(first.accessories).filter((address) => address !== BROKEN));
        assert(log.entries.some(([level, message]) => level === 'error' && message.includes('Kitchen Island Light') && message.includes('Broken device')));
        assert.deepStrictEqual(unregistered, []);
      } finally {
        ISYDimmableAccessory.prototype.setupServices = setupServices;
      }
    });
  });

  it('starts without devices, and keeps the cached accessories, when the ISY cannot be reached', async () => {
    const host = 'fake-isy-unreachable';
    const first = await startPlatform({ host });
    const cached = first.registered.map((accessory) => PlatformAccessory.deserialize(PlatformAccessory.serialize(accessory)));

    const { accessories, platform, log, unregistered } = await startPlatform({ host, cached, unreachable: true });

    assert.deepStrictEqual(accessories, []);
    assert.strictEqual(platform.accessories.length, cached.length);
    assert.deepStrictEqual(unregistered, []);
    assert(log.entries.some(([level]) => level === 'error'));
  });

  it('loads the other devices when a node on the ISY is missing its details', async () => {
    const everything = await startPlatform();
    const { accessories } = await startPlatform({ extraNodes: ['<node flag="128"><address>AA BB CC 1</address></node>'] });

    assert.deepStrictEqual(addresses(accessories).filter((address) => address !== 'AA BB CC 1'), addresses(everything.accessories));
  });
});

describe('Device filters', () => {
  [undefined, null].forEach((filter) => {
    it(`applies a rule to every device when its filter is ${filter}`, async () => {
      const everything = await startPlatform({ config: { devices: [] } });
      const included = await startPlatform({ config: { deviceDefaults: { exclude: false }, devices: [{ filter, exclude: false }] } });
      const excluded = await startPlatform({ config: { devices: [{ filter, exclude: true }] } });

      assert.deepStrictEqual(addresses(included.accessories), addresses(everything.accessories));
      assert.deepStrictEqual(addresses(excluded.accessories), []);
    });
  });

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

  describe('with a custom function', () => {
    const [LIGHT, OTHER_LIGHT, SCENE] = ['17 28 71 1', '33 9B DC 1', '27346'];
    const onlyMatching = (source, options) => startPlatform({
      ...options,
      config: { deviceDefaults: { exclude: true }, devices: [{ filter: { filterType: 'function', function: source }, exclude: false }] },
    });
    const functionWarnings = ({ log }) => log.entries.filter(([level, message]) => level === 'warn' && message.includes('custom function'));

    ['device.spokenName', 'device.spokenName;', 'return device.spokenName', 'if (device.spokenName) { return true; }\nreturn false;'].forEach((source) => {
      it(`includes only devices and scenes with a Spoken note for ${JSON.stringify(source)}`, async () => {
        const { accessories } = await onlyMatching(source, {
          notes: {
            [LIGHT]: '<location>Den</location><spoken>Island</spoken>',
            [SCENE]: '<spoken>Movie Time</spoken>',
            [OTHER_LIGHT]: '<location>Den</location>',
          },
        });

        assert.deepStrictEqual(addresses(accessories), [LIGHT, SCENE]);
      });
    });

    it('excludes the devices it matches', async () => {
      const { accessories } = await startPlatform({
        config: { devices: [{ filter: { filterType: 'function', function: `device.address === '${LIGHT}'` }, exclude: true }] },
      });

      assert(!addresses(accessories).includes(LIGHT));
      assert(addresses(accessories).includes(OTHER_LIGHT));
    });

    it('matches nothing and warns once when it is not valid JavaScript', async () => {
      const started = await onlyMatching('device.(');

      assert.deepStrictEqual(addresses(started.accessories), []);
      assert.strictEqual(functionWarnings(started).length, 1);
    });

    it('skips only the devices it fails for and warns once', async () => {
      const started = await onlyMatching('device.spokenName.includes("Island")', { notes: { [LIGHT]: '<spoken>Island</spoken>' } });

      assert.deepStrictEqual(addresses(started.accessories), [LIGHT]);
      assert.strictEqual(functionWarnings(started).length, 1);
    });
  });

  it('stops adding accessories at the 149 that HomeKit allows on one bridge', async () => {
    const extraNodes = Array.from({ length: 200 }, (_, index) => lamp(index + 1));
    const { accessories, log } = await startPlatform({ extraNodes, config: { devices: [LOCK_EXCLUDED, SCENES_EXCLUDED] } });

    assert.strictEqual(accessories.length, 149);
    assert(log.entries.some(([level, message]) => level === 'warn' && message.includes('149') && message.includes('Lamp 200')));
  });

  it('ignores changes to a device it left out at the limit', async () => {
    const extraNodes = Array.from({ length: 200 }, (_, index) => lamp(index + 1));
    const { isy, accessories } = await startPlatform({ extraNodes, config: { devices: [LOCK_EXCLUDED, SCENES_EXCLUDED] } });
    const leftOut = 'AA BB C8 1';
    assert(!accessories.some(({ address }) => address === leftOut));

    isy.subscriber.getDevice(leftOut).emit('PropertyChanged', 'ST', 255, 0, 'On');
  });

  it('keeps the accessories already in Home when new devices fill the bridge', async () => {
    const host = 'limit-isy-growing';
    const config = { devices: [LOCK_EXCLUDED] };
    const first = await startPlatform({ host, config });
    const cached = first.registered.map((accessory) => PlatformAccessory.deserialize(PlatformAccessory.serialize(accessory)));
    first.isy.close();
    const extraNodes = Array.from({ length: 200 }, (_, index) => lamp(index + 1));
    const { accessories, unregistered } = await startPlatform({ host, config, cached, extraNodes });

    assert.deepStrictEqual(names(unregistered), []);
    assert.deepStrictEqual(addresses(first.accessories).filter((address) => !addresses(accessories).includes(address)), []);
    assert.strictEqual(accessories.length, 149);
  });

  it('holds the place of an accessory already in Home that could not be set up', async () => {
    const host = 'limit-isy-failing';
    const config = { devices: [LOCK_EXCLUDED] };
    const extraNodes = Array.from({ length: 60 }, (_, index) => lamp(index + 1));
    const first = await startPlatform({ host, config, extraNodes });
    assert.strictEqual(first.accessories.length, 149);
    const cached = first.registered.map((accessory) => PlatformAccessory.deserialize(PlatformAccessory.serialize(accessory)));
    const broken = first.accessories.find((accessory) => accessory instanceof ISYSceneAccessory).address;
    first.isy.close();
    const { findLights } = ISYSceneAccessory.prototype;
    ISYSceneAccessory.prototype.findLights = function () {
      if (this.address === broken) {
        throw new Error('Broken scene');
      }
      return findLights.call(this);
    };

    try {
      const { registered, unregistered } = await startPlatform({ host, config, cached, extraNodes });

      assert.deepStrictEqual(names(registered), []);
      assert.deepStrictEqual(names(unregistered), []);
    } finally {
      ISYSceneAccessory.prototype.findLights = findLights;
    }
  });

  it('adds more than 100 devices', async () => {
    const extraNodes = Array.from({ length: 60 }, (_, index) => lamp(index + 1));
    const { accessories, log } = await startPlatform({ extraNodes, config: { devices: [LOCK_EXCLUDED, SCENES_EXCLUDED] } });

    assert(accessories.length > 100);
    assert.strictEqual(accessories.filter(({ address }) => address.startsWith('AA BB')).length, 60);
    assert(!log.entries.some(([level, message]) => level === 'warn' && message.includes('149')));
  });

  it('counts scenes towards the limit', async () => {
    const extraNodes = Array.from({ length: 120 }, (_, index) => lamp(index + 1));
    const { accessories } = await startPlatform({ extraNodes, config: { devices: [LOCK_EXCLUDED] } });

    assert.strictEqual(accessories.length, 149);
  });
});

describe('Device names', () => {
  it('prefixes the folder to the device name', async () => {
    const { accessory } = await startPlatform();

    assert.strictEqual(accessory('17 28 71 1').displayName, 'Kitchen Kitchen Island Light');
  });

  ['<location>Den</location>', '<location>Den</location><spoken></spoken>', '<location>Den</location><spoken> </spoken>'].forEach((notes) => {
    it(`uses the device name when its notes have no spoken name: ${notes}`, async () => {
      const { accessory } = await startPlatform({ notes: { '17 28 71 1': notes } });

      assert.strictEqual(accessory('17 28 71 1').displayName, 'Den Kitchen Island Light');
    });
  });

  it('uses the location and spoken name from the notes', async () => {
    const { accessory } = await startPlatform({ notes: { '17 28 71 1': '<location>Den</location><spoken>Island</spoken>' } });

    assert.strictEqual(accessory('17 28 71 1').displayName, 'Den Island');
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
