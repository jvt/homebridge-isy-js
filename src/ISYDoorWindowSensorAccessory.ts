import './utils';

import type { Categories } from 'homebridge';
import type { InsteonDoorWindowSensorDevice } from 'isy-nodejs';

import type { PropertyValue } from './ISYAccessory';
import { ISYDeviceAccessory } from './ISYDeviceAccessory';
import { Characteristic, Service } from './plugin';

export class ISYDoorWindowSensorAccessory extends ISYDeviceAccessory<InsteonDoorWindowSensorDevice, Categories.SENSOR> {

	// Handles the identify command.
	// Translates the state of the underlying device object into the corresponding homekit compatible state

	// Handles the request to get he current door window state.
	public map(propertyName: string, propertyValue: PropertyValue) {
		const o = super.map(propertyName, propertyValue);
		if (propertyName === 'ST') {
			o.characteristic = Characteristic.ContactSensorState;
			o.characteristicValue = propertyValue ? Characteristic.ContactSensorState.CONTACT_NOT_DETECTED : Characteristic.ContactSensorState.CONTACT_DETECTED;
		}
		return o;
	}

	// Mirrors change in the state of the underlying isj-js device object.

	// Returns the set of services supported by this object.
	public setupServices() {
		super.setupServices();

		const sensorService = this.getOrAddService(Service.ContactSensor);
		this.primaryService = sensorService;
		sensorService.getCharacteristic(Characteristic.ContactSensorState).onGet(() => this.device.isOpen);

	}
}
