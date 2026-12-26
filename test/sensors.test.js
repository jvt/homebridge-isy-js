const assert = require('assert');
const { advance, freeze } = require('./support/clock');
const { Service, Characteristic, characteristic, flush, homekitGet, pushedValue, startPlatform } = require('./support/platform');

const { ContactSensorState, CurrentAmbientLightLevel, LeakDetected, MotionDetected, SmokeDetected } = Characteristic;
const CONTACT = '14 47 41 1';
const MOTION = '14 5C B2 1';
const LEAK = 'CC 0 1 1';
const SMOKE = 'CC 0 2 1';

function sensorNode(address, type, properties = '<property id="ST" value="0" formatted="Off" uom="100"/>') {
  return `<node flag="128" nodeDefId="BinaryAlarm_ADV"><address>${address}</address><name>Sensor ${address}</name><type>${type}</type><enabled>true</enabled><pnode>${address}</pnode>${properties}</node>`;
}

const NOT_RESPONDING = -70402;

describe('Contact sensor', () => {
  it('reports open and then closed', async () => {
    const { isy, accessory } = await startPlatform();
    const sensor = accessory(CONTACT);

    isy.setState(CONTACT, 255);
    await flush();
    assert.strictEqual(pushedValue(sensor, Service.ContactSensor, ContactSensorState), ContactSensorState.CONTACT_NOT_DETECTED);
    assert.equal(await homekitGet(sensor, Service.ContactSensor, ContactSensorState), ContactSensorState.CONTACT_NOT_DETECTED);

    isy.setState(CONTACT, 0);
    await flush();
    assert.strictEqual(pushedValue(sensor, Service.ContactSensor, ContactSensorState), ContactSensorState.CONTACT_DETECTED);
    assert.equal(await homekitGet(sensor, Service.ContactSensor, ContactSensorState), ContactSensorState.CONTACT_DETECTED);
  });
});

describe('Motion sensor', () => {
  it('ignores a property it has no characteristic for', async () => {
    const { isy, log, accessory } = await startPlatform();

    accessory(MOTION).device.emit('PropertyChanged', 'OL', 100, 0, '100');
    isy.trigger(MOTION, 'DON');
    await flush();

    assert(log.entries.some(([, message]) => message === 'Property not mapped.'));
    assert.strictEqual(pushedValue(accessory(MOTION), Service.MotionSensor, MotionDetected), true);
  });

  it('does not warn when HomeKit reads values the sensor never reported', async () => {
    const { accessory } = await startPlatform();
    const { BatteryLevel, CurrentTemperature } = Characteristic;
    const warnings = [];

    for (const [service, type] of [[Service.Battery, BatteryLevel], [Service.TemperatureSensor, CurrentTemperature], [Service.LightSensor, CurrentAmbientLightLevel]]) {
      characteristic(accessory(MOTION), service, type).on('characteristic-warning', (warning) => warnings.push(warning));
      await assert.rejects(homekitGet(accessory(MOTION), service, type), (status) => status === NOT_RESPONDING);
    }

    assert.deepStrictEqual(warnings, []);
  });

  it('leaves the accessory information alone when the sensor status changes', async () => {
    const { isy, accessory } = await startPlatform();

    isy.setState(MOTION, 255);
    await flush();

    assert.strictEqual(accessory(MOTION).platformAccessory.getService(Service.AccessoryInformation).testCharacteristic(Characteristic.Active), false);
  });

  it('reports motion and then no motion', async () => {
    freeze();
    const { isy, accessory } = await startPlatform();

    isy.trigger(MOTION, 'DON');
    await flush();
    assert.strictEqual(pushedValue(accessory(MOTION), Service.MotionSensor, MotionDetected), true);

    isy.trigger(MOTION, 'DOF');
    await flush();
    assert.strictEqual(pushedValue(accessory(MOTION), Service.MotionSensor, MotionDetected), false);
  });

  it('clears motion after 30 seconds without an off event', async () => {
    freeze();
    const { isy, accessory } = await startPlatform();

    isy.trigger(MOTION, 'DON');
    await advance(29000);
    assert.strictEqual(pushedValue(accessory(MOTION), Service.MotionSensor, MotionDetected), true);

    await advance(2000);
    assert.strictEqual(pushedValue(accessory(MOTION), Service.MotionSensor, MotionDetected), false);
  });

  it('returns current motion when HomeKit reads it', async () => {
    freeze();
    const { isy, accessory } = await startPlatform();

    isy.trigger(MOTION, 'DON');
    await flush();

    assert.strictEqual(await homekitGet(accessory(MOTION), Service.MotionSensor, MotionDetected), true);
  });

  it('reports light level changes as light level', async () => {
    const address = 'CC 0 3 1';
    const properties = '<property id="ST" value="0" formatted="Off" uom="100"/><property id="LUMIN" value="10" formatted="10" uom="36"/>';
    const { isy, accessory } = await startPlatform({ extraNodes: [sensorNode(address, '16.22.71.0', properties)] });

    isy.setState(address, 42, 'LUMIN');
    await flush();

    assert.strictEqual(pushedValue(accessory(address), Service.LightSensor, CurrentAmbientLightLevel), 42);
  });

  it('reports complete darkness as the lowest level HomeKit accepts', async () => {
    const address = 'CC 0 3 1';
    const properties = '<property id="ST" value="0" formatted="Off" uom="100"/><property id="LUMIN" value="10" formatted="10" uom="36"/>';
    const { isy, accessory } = await startPlatform({ extraNodes: [sensorNode(address, '16.22.71.0', properties)] });
    const sensor = accessory(address);
    const warnings = [];
    characteristic(sensor, Service.LightSensor, CurrentAmbientLightLevel).on('characteristic-warning', (warning) => warnings.push(warning));

    isy.setState(address, 0, 'LUMIN');
    await flush();

    assert.strictEqual(pushedValue(sensor, Service.LightSensor, CurrentAmbientLightLevel), 0.0001);
    assert.strictEqual(await homekitGet(sensor, Service.LightSensor, CurrentAmbientLightLevel), 0.0001);
    assert.deepStrictEqual(warnings, []);
  });
});

describe('Leak sensor', () => {
  it('reports dry while the device is on and a leak when it turns off', async () => {
    const { isy, accessory } = await startPlatform({ extraNodes: [sensorNode(LEAK, '16.8.69.0')] });
    const sensor = accessory(LEAK);

    isy.setState(LEAK, 255);
    await flush();
    assert.strictEqual(pushedValue(sensor, Service.LeakSensor, LeakDetected), LeakDetected.LEAK_NOT_DETECTED);
    assert.equal(await homekitGet(sensor, Service.LeakSensor, LeakDetected), LeakDetected.LEAK_NOT_DETECTED);

    isy.setState(LEAK, 0);
    await flush();
    assert.strictEqual(pushedValue(sensor, Service.LeakSensor, LeakDetected), LeakDetected.LEAK_DETECTED);
    assert.equal(await homekitGet(sensor, Service.LeakSensor, LeakDetected), LeakDetected.LEAK_DETECTED);
  });
});

describe('Smoke sensor', () => {
  it('reports smoke and then clear', async () => {
    const { isy, accessory } = await startPlatform({ extraNodes: [sensorNode(SMOKE, '16.10.67.0')] });
    const sensor = accessory(SMOKE);

    isy.setState(SMOKE, 255);
    await flush();
    assert.strictEqual(pushedValue(sensor, Service.SmokeSensor, SmokeDetected), SmokeDetected.SMOKE_DETECTED);
    assert.equal(await homekitGet(sensor, Service.SmokeSensor, SmokeDetected), SmokeDetected.SMOKE_DETECTED);

    isy.setState(SMOKE, 0);
    await flush();
    assert.strictEqual(pushedValue(sensor, Service.SmokeSensor, SmokeDetected), SmokeDetected.SMOKE_NOT_DETECTED);
  });
});
