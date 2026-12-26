const assert = require('assert');
const { advance, freeze } = require('./support/clock');
const { Service, Characteristic, flush, homekitGet, homekitSet, pushedValue, startPlatform } = require('./support/platform');

const { Lightbulb, Switch } = Service;
const { Brightness, On } = Characteristic;
const SCENE = '27346';
const MEMBERS = ['18 12 18 1', '19 53 90 1'];
const everything = { config: { devices: [] } };

describe('Scene', () => {
  it('switches all members on and then off from HomeKit', async () => {
    const { isy, accessory } = await startPlatform();

    await homekitSet(accessory(SCENE), Switch, On, true);
    assert.deepStrictEqual(MEMBERS.map((address) => isy.state(address)), [255, 255]);

    await homekitSet(accessory(SCENE), Switch, On, false);
    assert.deepStrictEqual(MEMBERS.map((address) => isy.state(address)), [0, 0]);
    assert.deepStrictEqual(isy.commands, [`${SCENE}/cmd/DON`, `${SCENE}/cmd/DOF`]);
  });

  it('stays off while only some members are on', async () => {
    const { isy, accessory } = await startPlatform();

    isy.setState(MEMBERS[0], 255);
    await flush();

    assert.strictEqual(pushedValue(accessory(SCENE), Switch, On), false);
  });

  it('reports on once every member is on', async () => {
    const { isy, accessory } = await startPlatform();

    MEMBERS.forEach((address) => isy.setState(address, 255));
    await flush();

    assert.strictEqual(pushedValue(accessory(SCENE), Switch, On), true);
    assert.strictEqual(await homekitGet(accessory(SCENE), Switch, On), true);
  });

  it('goes back to off when one member turns off', async () => {
    const { isy, accessory } = await startPlatform();
    MEMBERS.forEach((address) => isy.setState(address, 255));
    await flush();

    isy.setState(MEMBERS[1], 0);
    await flush();

    assert.strictEqual(pushedValue(accessory(SCENE), Switch, On), false);
    assert.strictEqual(await homekitGet(accessory(SCENE), Switch, On), false);
  });

  it('ignores unlit keypad buttons when the scene has lights', async () => {
    const { isy, accessory } = await startPlatform(everything);

    ['19 C0 E4 1', '19 C2 FA 1', '19 C3 48 1'].forEach((address) => isy.setState(address, 255));
    await flush();

    assert.strictEqual(isy.state('18 59 CD 5'), 0);
    assert.strictEqual(pushedValue(accessory('65377'), Switch, On), true);
  });

  it('follows the keypad buttons when the scene has nothing else', async () => {
    const { isy, accessory } = await startPlatform(everything);
    const buttons = accessory('63677');

    ['18 55 FA 7', '18 5A CF 7'].forEach((address) => isy.setState(address, 255));
    await flush();
    assert.strictEqual(pushedValue(buttons, Switch, On), false);

    isy.setState('22 47 AA 7', 255);
    await flush();
    assert.strictEqual(pushedValue(buttons, Switch, On), true);
  });

  it('counts the light of a FanLinc', async () => {
    const { isy, accessory } = await startPlatform(everything);

    isy.setState('1C DF 26 1', 255);
    await flush();
    assert.strictEqual(pushedValue(accessory('53993'), Switch, On), false);

    isy.setState('14 A8 BC 1', 255);
    await flush();
    assert.strictEqual(pushedValue(accessory('53993'), Switch, On), true);
  });

  it('ignores members the ISY does not list as devices', async () => {
    const { isy, accessory } = await startPlatform(everything);

    ['18 E 2A 1', '18 C1 AB 1'].forEach((address) => isy.setState(address, 255));
    await flush();

    assert.strictEqual(pushedValue(accessory('32919'), Lightbulb, On), true);
  });

  it('reports the average brightness of its lights', async () => {
    const { isy, accessory } = await startPlatform(everything);
    const scene = accessory('46700');

    ['18 55 FA 1', '18 11 CE 1', '18 C1 C8 1'].forEach((address) => isy.setState(address, 255));
    await flush();
    assert.strictEqual(pushedValue(scene, Lightbulb, Brightness), 100);

    isy.setState('18 C1 C8 1', 0);
    await flush();
    assert.strictEqual(pushedValue(scene, Lightbulb, Brightness), 67);
    assert.strictEqual(await homekitGet(scene, Lightbulb, Brightness), 67);
    assert.strictEqual(pushedValue(scene, Lightbulb, On), false);
  });

  it('turns on when its lights are switched on one by one from HomeKit', async () => {
    const { isy, accessory } = await startPlatform(everything);
    isy.send = () => {};

    await homekitSet(accessory(MEMBERS[0]), Lightbulb, On, true);
    assert.strictEqual(pushedValue(accessory(SCENE), Switch, On), false);

    await homekitSet(accessory(MEMBERS[1]), Lightbulb, On, true);
    assert.strictEqual(pushedValue(accessory(SCENE), Switch, On), true);
  });

  it('turns on when a FanLinc light is switched on from HomeKit', async () => {
    const { isy, accessory } = await startPlatform(everything);
    isy.setState('1C DF 26 1', 255);
    await flush();
    isy.send = () => {};

    await homekitSet(accessory('14 A8 BC 1'), Lightbulb, On, true);

    assert.strictEqual(pushedValue(accessory('53993'), Switch, On), true);
  });

  it('counts a light with an unknown state as off', async () => {
    const { isy, platform, accessory } = await startPlatform(everything);
    platform.isy.getDevice('18 55 FA 1').ST = undefined;

    ['18 11 CE 1', '18 C1 C8 1'].forEach((address) => isy.setState(address, 255));
    await flush();

    assert.strictEqual(pushedValue(accessory('46700'), Lightbulb, On), false);
    assert.strictEqual(pushedValue(accessory('46700'), Lightbulb, Brightness), 67);
  });

  it('stays correct when HomeKit sends on and brightness together', async () => {
    const { isy, accessory } = await startPlatform(everything);
    const light = accessory('18 55 FA 1');
    ['18 11 CE 1', '18 C1 C8 1'].forEach((address) => isy.setState(address, 255));
    await flush();
    isy.send = () => {};

    await Promise.all([homekitSet(light, Lightbulb, On, true), homekitSet(light, Lightbulb, Brightness, 50)]);

    assert.strictEqual(await homekitGet(light, Lightbulb, Brightness), 50);
    assert.strictEqual(pushedValue(accessory('46700'), Lightbulb, On), true);
    assert.strictEqual(pushedValue(accessory('46700'), Lightbulb, Brightness), 83);
  });

  it('still sends a command when the ISY never answers the one before it', async () => {
    freeze();
    const { isy, accessory } = await startPlatform(everything);
    const light = accessory('18 55 FA 1');
    isy.request = () => new Promise(() => {});
    homekitSet(light, Lightbulb, On, true).catch(() => {});
    await flush();
    delete isy.request;

    const brightness = homekitSet(light, Lightbulb, Brightness, 50);
    await advance(10000);
    await brightness;

    assert.deepStrictEqual(isy.commands, ['18 55 FA 1/cmd/DON/128']);
  });
});
