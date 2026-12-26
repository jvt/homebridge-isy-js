
import type { Categories } from 'homebridge';
import type { InsteonSmokeSensorDevice } from 'isy-nodejs';
import { ISYDeviceAccessory } from './ISYDeviceAccessory';
import type { ISYPlatform } from './ISYPlatform';
import { Characteristic, Service } from './plugin';
export class ISYSmokeSensorAccessory extends ISYDeviceAccessory<InsteonSmokeSensorDevice, Categories.SENSOR> {
	constructor(device: InsteonSmokeSensorDevice, platform: ISYPlatform) {
		super(device, platform);
		this.doorWindowState = false;
	}
	// Handles the identify command.
	// Translates the state of the underlying device object into the corresponding homekit compatible state
	// Handles the request to get he current door window state.
	public map(propertyName: any, propertyValue: any) {
		const o = super.map(propertyName, propertyValue);
		if (propertyName === 'ST') {
			o.characteristic = Characteristic.SmokeDetected;
			o.characteristicValue = propertyValue ? Characteristic.SmokeDetected.SMOKE_DETECTED : Characteristic.SmokeDetected.SMOKE_NOT_DETECTED;
		}
		return o;
	}
	// Mirrors change in the state of the underlying isj-js device object.
	// Returns the set of services supported by this object.
	public setupServices() {
		super.setupServices();
		const sensorService = this.getOrAddService(Service.SmokeSensor);
		this.primaryService = sensorService;
		sensorService.getCharacteristic(Characteristic.SmokeDetected).onGet(() => this.device.smokeDetected);
	}
}
