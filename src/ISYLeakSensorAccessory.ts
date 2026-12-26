import './utils';

import type { Categories } from 'homebridge';
import type { InsteonLeakSensorDevice } from 'isy-nodejs';

import type { PropertyValue } from './ISYAccessory';
import { ISYDeviceAccessory } from './ISYDeviceAccessory';
import { Characteristic, Service } from './plugin';

export class ISYLeakSensorAccessory extends ISYDeviceAccessory<InsteonLeakSensorDevice, Categories.SENSOR> {

	// Handles the identify command.
	// Translates the state of the underlying device object into the corresponding homekit compatible state
	public map(propertyName: string, propertyValue: PropertyValue)  {
		if (propertyName === 'ST') {
			return { characteristicValue: propertyValue == 0 ? Characteristic.LeakDetected.LEAK_DETECTED : Characteristic.LeakDetected.LEAK_NOT_DETECTED, characteristic: Characteristic.LeakDetected, service: this.primaryService };
		}
		return { characteristicValue: propertyValue, service: this.primaryService };
	}

	// Mirrors change in the state of the underlying isj-js device object.
	public handlePropertyChange(propertyName: string, value: PropertyValue, oldValue: PropertyValue, formattedValue: string) {
		super.handlePropertyChange(propertyName, value, oldValue, formattedValue);

	}
	// Returns the set of services supported by this object.
	public setupServices() {
		super.setupServices();

		const sensorService = this.getOrAddService(Service.LeakSensor);
		this.primaryService = sensorService;
		sensorService.getCharacteristic(Characteristic.LeakDetected).onGet(() => !this.device.leakDetected);

	}
}
