const assert = require('assert');
const { PlatformAccessory } = require('homebridge/lib/platformAccessory');
const { Service, Characteristic, flush, homekitGet, homekitSet, pushedValue, startPlatform } = require('./support/platform');

const { LockMechanism } = Service;
const { LockCurrentState, LockTargetState } = Characteristic;
const LOCK = '29 3D E2 1';
const config = { devices: [{ filter: { filterType: 'family', family: 'Scene' }, exclude: true }] };

describe('Lock', () => {
  it('starts up with a lock present', async () => {
    const { accessory } = await startPlatform({ config });

    assert.strictEqual(await homekitGet(accessory(LOCK), LockMechanism, LockCurrentState), LockCurrentState.SECURED);
    assert.strictEqual(await homekitGet(accessory(LOCK), LockMechanism, LockTargetState), LockTargetState.SECURED);
  });

  it('starts up with a lock restored from the Homebridge cache', async () => {
    const host = 'cached-lock-isy';
    const first = await startPlatform({ config, host });
    const cached = first.registered.map((accessory) => PlatformAccessory.deserialize(PlatformAccessory.serialize(accessory)));
    first.isy.close();
    const { accessory } = await startPlatform({ config, host, cached });

    assert(cached.includes(accessory(LOCK).platformAccessory));
    assert.strictEqual(await homekitGet(accessory(LOCK), LockMechanism, LockCurrentState), LockCurrentState.SECURED);
  });

  it('reports unlocked and then locked when the device changes', async () => {
    const { isy, accessory } = await startPlatform({ config });

    isy.setState(LOCK, 0);
    await flush();
    assert.strictEqual(pushedValue(accessory(LOCK), LockMechanism, LockCurrentState), LockCurrentState.UNSECURED);
    assert.strictEqual(pushedValue(accessory(LOCK), LockMechanism, LockTargetState), LockTargetState.UNSECURED);

    isy.setState(LOCK, 255);
    await flush();
    assert.strictEqual(pushedValue(accessory(LOCK), LockMechanism, LockCurrentState), LockCurrentState.SECURED);
    assert.strictEqual(pushedValue(accessory(LOCK), LockMechanism, LockTargetState), LockTargetState.SECURED);
  });

  it('unlocks and then locks the device from HomeKit', async () => {
    const { isy, accessory } = await startPlatform({ config });

    await homekitSet(accessory(LOCK), LockMechanism, LockTargetState, LockTargetState.UNSECURED);
    assert.strictEqual(isy.state(LOCK), 0);
    assert.strictEqual(pushedValue(accessory(LOCK), LockMechanism, LockCurrentState), LockCurrentState.UNSECURED);

    await homekitSet(accessory(LOCK), LockMechanism, LockTargetState, LockTargetState.SECURED);
    assert.strictEqual(isy.state(LOCK), 255);
    assert.strictEqual(pushedValue(accessory(LOCK), LockMechanism, LockCurrentState), LockCurrentState.SECURED);
  });

  it('keeps reporting unlocked until the ISY confirms the lock moved', async () => {
    const { isy, accessory } = await startPlatform({ config });
    isy.setState(LOCK, 0);
    await flush();
    isy.send = () => {};

    await homekitSet(accessory(LOCK), LockMechanism, LockTargetState, LockTargetState.SECURED);

    assert(isy.commands.includes(`${LOCK}/cmd/DON`));
    assert.strictEqual(pushedValue(accessory(LOCK), LockMechanism, LockCurrentState), LockCurrentState.UNSECURED);
    assert.strictEqual(await homekitGet(accessory(LOCK), LockMechanism, LockCurrentState), LockCurrentState.UNSECURED);
  });
});
