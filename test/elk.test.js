const assert = require('assert');
const { ELKAlarmPanelDevice } = require('isy-nodejs');
const { AlarmMode, AlarmState } = require('isy-nodejs/lib/Devices/Elk/ElkAlarmPanelDevice');
const { ISYElkAlarmPanelAccessory } = require('../dist/ISYElkAlarmPanelAccessory');
const { Service, Characteristic, homekitGet, homekitSet, pushedValue, startPlatform } = require('./support/platform');

const { SecuritySystemCurrentState, SecuritySystemTargetState } = Characteristic;

describe('Elk alarm panel', () => {
  it('sets up a security system that starts disarmed', async () => {
    const { platform } = await startPlatform();
    const panel = new ISYElkAlarmPanelAccessory(new ELKAlarmPanelDevice(platform.isy, 1), platform);

    panel.configure();

    assert.strictEqual(await homekitGet(panel, Service.SecuritySystem, SecuritySystemCurrentState), SecuritySystemCurrentState.DISARMED);
  });

  it('reports the panel as armed when it is armed in stay mode', async () => {
    const { platform } = await startPlatform();
    const device = new ELKAlarmPanelDevice(platform.isy, 1);
    const panel = new ISYElkAlarmPanelAccessory(device, platform);
    panel.configure();

    device.alarmMode = AlarmMode.STAY;
    device.alarmState = AlarmState.ARMED_FULLY;
    device.emit('PropertyChanged', 'alarmState', device.alarmState, AlarmState.READY_TO_ARM, 'ARMED_FULLY');

    assert.strictEqual(pushedValue(panel, Service.SecuritySystem, SecuritySystemCurrentState), SecuritySystemCurrentState.STAY_ARM);
    assert.strictEqual(pushedValue(panel, Service.SecuritySystem, SecuritySystemTargetState), SecuritySystemTargetState.STAY_ARM);
  });

  it('confirms to HomeKit that the arm command was sent', async () => {
    const { isy, platform } = await startPlatform();
    const panel = new ISYElkAlarmPanelAccessory(new ELKAlarmPanelDevice(platform.isy, 1), platform);
    panel.configure();

    await homekitSet(panel, Service.SecuritySystem, SecuritySystemTargetState, SecuritySystemTargetState.AWAY_ARM);

    assert.deepStrictEqual(isy.commands.filter((command) => command.startsWith('elk/')), ['elk/area/1/cmd/arm?armType=1']);
  });
});
