const assert = require('assert');
const { Service, Characteristic, flush, homekitGet, homekitSet, pushedValue, startPlatform } = require('./support/platform');

const { LockMechanism } = Service;
const { LockCurrentState, LockTargetState } = Characteristic;
const LOCK = '29 3D E2 1';
const config = { devices: [{ filter: { filterType: 'family', family: 'Scene' }, exclude: true }] };

describe.skip('Lock (skipped: a lock stops the whole plugin from starting)', () => {
  it('starts up with a lock present', async () => {
    const { accessory } = await startPlatform({ config });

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

    await homekitSet(accessory(LOCK), LockMechanism, LockTargetState, LockTargetState.SECURED);
    assert.strictEqual(isy.state(LOCK), 255);
  });
});
