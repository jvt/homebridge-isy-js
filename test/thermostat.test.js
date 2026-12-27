const assert = require('assert');
const { PlatformAccessory, Service, Characteristic, flush, homekitGet, homekitSet, pushedValue, startPlatform } = require('./support/platform');

const { Thermostat } = Service;
const { CoolingThresholdTemperature, CurrentTemperature, HeatingThresholdTemperature, TargetHeatingCoolingState, TargetTemperature } = Characteristic;
const THERMOSTAT = 'CC 0 4 1';
const node = `<node flag="128" nodeDefId="Thermostat"><address>${THERMOSTAT}</address><name>Hall Thermostat</name><type>5.11.16.0</type><enabled>true</enabled><pnode>${THERMOSTAT}</pnode>
  <property id="ST" value="140" formatted="70" uom="101"/>
  <property id="CLISPH" value="136" formatted="68" uom="101"/>
  <property id="CLISPC" value="154" formatted="77" uom="101"/>
  <property id="CLIMD" value="1" formatted="Heat" uom="98"/>
  <property id="CLIHCS" value="0" formatted="Idle" uom="66"/>
  <property id="CLIFS" value="8" formatted="Auto" uom="99"/>
  <property id="CLIHUM" value="40" formatted="40%" uom="22"/></node>`;
const inMode = (mode) => node.replace('id="CLIMD" value="1"', `id="CLIMD" value="${mode}"`);
const COOL = 2;
const AUTO = 3;
const OFF = 0;
const PROGRAM_HEAT = 6;
const PROGRAM_COOL = 7;

describe('Thermostat', () => {
  it('starts up with a thermostat present and reads its temperatures', async () => {
    const { accessory } = await startPlatform({ extraNodes: [node] });

    assert.strictEqual(Math.round(await homekitGet(accessory(THERMOSTAT), Thermostat, CurrentTemperature)), 21);
    assert.strictEqual(await homekitGet(accessory(THERMOSTAT), Thermostat, HeatingThresholdTemperature), 20);
    assert.strictEqual(await homekitGet(accessory(THERMOSTAT), Thermostat, CoolingThresholdTemperature), 25);
  });

  it('starts up with a thermostat restored from the Homebridge cache', async () => {
    const host = 'cached-thermostat-isy';
    const first = await startPlatform({ extraNodes: [node], host });
    const cached = first.registered.map((accessory) => PlatformAccessory.deserialize(PlatformAccessory.serialize(accessory)));
    first.isy.close();
    const { accessory } = await startPlatform({ extraNodes: [node], host, cached });

    assert(cached.includes(accessory(THERMOSTAT).platformAccessory));
    assert.strictEqual(await homekitGet(accessory(THERMOSTAT), Thermostat, HeatingThresholdTemperature), 20);
  });

  it('reports a heat setpoint change as the heating threshold', async () => {
    const { isy, accessory } = await startPlatform({ extraNodes: [node] });

    isy.setState(THERMOSTAT, 118, 'CLISPH');
    await flush();

    assert.strictEqual(pushedValue(accessory(THERMOSTAT), Thermostat, HeatingThresholdTemperature), 15);
  });

  it('reports a temperature change', async () => {
    const { isy, accessory } = await startPlatform({ extraNodes: [node] });

    isy.setState(THERMOSTAT, 154);
    await flush();

    assert.strictEqual(pushedValue(accessory(THERMOSTAT), Thermostat, CurrentTemperature), 25);
    assert.strictEqual(accessory(THERMOSTAT).platformAccessory.getService(Thermostat).testCharacteristic(Characteristic.On), false);
  });

  it('sends the cool setpoint from HomeKit in Fahrenheit half degrees', async () => {
    const { isy, accessory } = await startPlatform({ extraNodes: [node] });

    await homekitSet(accessory(THERMOSTAT), Thermostat, CoolingThresholdTemperature, 20);

    assert.strictEqual(isy.state(THERMOSTAT, 'CLISPC'), 136);
  });

  it('reads the heat setpoint as the target temperature in heat mode', async () => {
    const { accessory } = await startPlatform({ extraNodes: [node] });

    assert.strictEqual(await homekitGet(accessory(THERMOSTAT), Thermostat, TargetTemperature), 20);
  });

  it('reads the cool setpoint as the target temperature in cool mode', async () => {
    const { accessory } = await startPlatform({ extraNodes: [inMode(COOL)] });

    assert.strictEqual(await homekitGet(accessory(THERMOSTAT), Thermostat, TargetTemperature), 25);
  });

  it('sends the target temperature as the heat setpoint in heat mode', async () => {
    const { isy, accessory } = await startPlatform({ extraNodes: [node] });

    await homekitSet(accessory(THERMOSTAT), Thermostat, TargetTemperature, 15);

    assert.strictEqual(isy.state(THERMOSTAT, 'CLISPH'), 118);
    assert.strictEqual(isy.state(THERMOSTAT, 'CLISPC'), 154);
  });

  it('sends the target temperature as the cool setpoint in cool mode', async () => {
    const { isy, accessory } = await startPlatform({ extraNodes: [inMode(COOL)] });

    await homekitSet(accessory(THERMOSTAT), Thermostat, TargetTemperature, 20);

    assert.strictEqual(isy.state(THERMOSTAT, 'CLISPC'), 136);
    assert.strictEqual(isy.state(THERMOSTAT, 'CLISPH'), 136);
  });

  it('leaves both setpoints alone when the target temperature is set in auto mode', async () => {
    const { isy, accessory } = await startPlatform({ extraNodes: [inMode(AUTO)] });

    await homekitSet(accessory(THERMOSTAT), Thermostat, TargetTemperature, 22);

    assert.deepStrictEqual(isy.commands, []);
  });

  it('reports a heat setpoint change as the target temperature in heat mode', async () => {
    const { isy, accessory } = await startPlatform({ extraNodes: [node] });

    isy.setState(THERMOSTAT, 118, 'CLISPH');
    await flush();

    assert.strictEqual(pushedValue(accessory(THERMOSTAT), Thermostat, TargetTemperature), 15);
  });

  it('reports the cool setpoint as the target temperature once the mode changes to cool', async () => {
    const { isy, accessory } = await startPlatform({ extraNodes: [node] });

    isy.setState(THERMOSTAT, COOL, 'CLIMD');
    await flush();

    assert.strictEqual(pushedValue(accessory(THERMOSTAT), Thermostat, TargetTemperature), 25);
  });

  [
    ['the mode first', [TargetHeatingCoolingState, COOL], [TargetTemperature, 24]],
    ['the temperature first', [TargetTemperature, 24], [TargetHeatingCoolingState, COOL]],
  ].forEach(([order, ...writes]) => {
    it(`sends the target temperature to the new mode's setpoint when HomeKit changes both at once, ${order}`, async () => {
      const { isy, accessory } = await startPlatform({ extraNodes: [node] });

      await Promise.all(writes.map(([type, value]) => homekitSet(accessory(THERMOSTAT), Thermostat, type, value)));

      assert.strictEqual(isy.state(THERMOSTAT, 'CLIMD'), COOL);
      assert.strictEqual(isy.state(THERMOSTAT, 'CLISPC'), 150);
      assert.strictEqual(isy.state(THERMOSTAT, 'CLISPH'), 136);
    });
  });

  [['off', OFF], ['auto', AUTO]].forEach(([name, mode]) => {
    it(`shows the real target temperature again after one is set in ${name} mode`, async () => {
      const { accessory } = await startPlatform({ extraNodes: [inMode(mode)] });

      await homekitSet(accessory(THERMOSTAT), Thermostat, TargetTemperature, 22);

      assert.strictEqual(pushedValue(accessory(THERMOSTAT), Thermostat, TargetTemperature), 20);
    });
  });

  it('reports a heating threshold set from HomeKit as the target temperature', async () => {
    const { accessory } = await startPlatform({ extraNodes: [node] });

    await homekitSet(accessory(THERMOSTAT), Thermostat, HeatingThresholdTemperature, 15);

    assert.strictEqual(pushedValue(accessory(THERMOSTAT), Thermostat, TargetTemperature), 15);
  });

  it('reports a target temperature set from HomeKit as the heating threshold', async () => {
    const { accessory } = await startPlatform({ extraNodes: [node] });

    await homekitSet(accessory(THERMOSTAT), Thermostat, TargetTemperature, 15);

    assert.strictEqual(pushedValue(accessory(THERMOSTAT), Thermostat, HeatingThresholdTemperature), 15);
  });

  it('reads an ISY program mode as the HomeKit mode it runs in', async () => {
    const { accessory } = await startPlatform({ extraNodes: [inMode(PROGRAM_COOL)] });

    assert.strictEqual(await homekitGet(accessory(THERMOSTAT), Thermostat, TargetHeatingCoolingState), COOL);
    assert.strictEqual(await homekitGet(accessory(THERMOSTAT), Thermostat, TargetTemperature), 25);
  });

  it('sends the target temperature as the heat setpoint in program heat mode, and keeps the program', async () => {
    const { isy, accessory } = await startPlatform({ extraNodes: [inMode(PROGRAM_HEAT)] });

    await homekitSet(accessory(THERMOSTAT), Thermostat, TargetHeatingCoolingState, 1);
    await homekitSet(accessory(THERMOSTAT), Thermostat, TargetTemperature, 15);

    assert.strictEqual(isy.state(THERMOSTAT, 'CLISPH'), 118);
    assert.strictEqual(isy.state(THERMOSTAT, 'CLIMD'), PROGRAM_HEAT);
  });
});
