const assert = require('assert');
const { PlatformAccessory } = require('homebridge/lib/platformAccessory');
const { Service, Characteristic, flush, homekitGet, homekitSet, pushedValue, startPlatform } = require('./support/platform');

const { Thermostat } = Service;
const { CoolingThresholdTemperature, CurrentTemperature, HeatingThresholdTemperature } = Characteristic;
const THERMOSTAT = 'CC 0 4 1';
const node = `<node flag="128" nodeDefId="Thermostat"><address>${THERMOSTAT}</address><name>Hall Thermostat</name><type>5.11.16.0</type><enabled>true</enabled><pnode>${THERMOSTAT}</pnode>
  <property id="ST" value="140" formatted="70" uom="101"/>
  <property id="CLISPH" value="136" formatted="68" uom="101"/>
  <property id="CLISPC" value="154" formatted="77" uom="101"/>
  <property id="CLIMD" value="1" formatted="Heat" uom="98"/>
  <property id="CLIHCS" value="0" formatted="Idle" uom="66"/>
  <property id="CLIFS" value="8" formatted="Auto" uom="99"/>
  <property id="CLIHUM" value="40" formatted="40%" uom="22"/></node>`;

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
});
