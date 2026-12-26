import type * as HB from 'homebridge';
import type { Categories } from 'homebridge';
import type { InsteonMotionSensorDevice } from 'isy-nodejs';

import type { PropertyValue } from './ISYAccessory';
import { ISYDeviceAccessory } from './ISYDeviceAccessory';
import { Characteristic, Service } from './plugin';
import { toCelsius, toLightLevel } from './utils';

export class ISYMotionSensorAccessory extends ISYDeviceAccessory<InsteonMotionSensorDevice, Categories.SENSOR> {

	get motionSensorService(): HB.Service {
		return this.getOrAddService(Service.MotionSensor);
	}

	get lightSensorService(): HB.Service {
		return this.getOrAddService(Service.LightSensor);
	}

	get batteryLevelService(): HB.Service {
		return this.getOrAddService(Service.Battery);
	}

	get temperatureSensorService(): HB.Service {
		return this.getOrAddService(Service.TemperatureSensor);
	}

	public map(propertyName: string, propertyValue: PropertyValue) {
		// let o = super(propertyValue,propertyValue);
		switch (propertyName) {
			case 'CLITEMP':
				return { characteristicValue: toCelsius(Number(propertyValue)), characteristic: Characteristic.CurrentTemperature, service: this.temperatureSensorService };
			case 'BATLVL':
				return { characteristicValue: propertyValue, characteristic: Characteristic.BatteryLevel, service: this.batteryLevelService };
			case 'ST':
				return { characteristicValue: propertyValue, characteristic: Characteristic.Active, service: this.informationService };
			case 'LUMIN':
				return { characteristicValue: toLightLevel(Number(propertyValue)), characteristic: Characteristic.CurrentAmbientLightLevel, service: this.lightSensorService };
			case 'motionDetected':
				return { characteristicValue: propertyValue, characteristic: Characteristic.MotionDetected, service: this.motionSensorService };
		}
		return { characteristicValue: propertyValue, service: this.motionSensorService };

	}

	public handleControlTrigger(controlName: string) {
		super.handleControlTrigger(controlName);
		if (controlName === 'DON') {
			this.updateCharacteristicValue(true, Characteristic.MotionDetected, this.motionSensorService);
		} else if (controlName === 'DOF') {
			this.updateCharacteristicValue(false, Characteristic.MotionDetected, this.motionSensorService);
		}
	}

	public setupServices() {
		super.setupServices();
		this.primaryService = this.motionSensorService;
		this.motionSensorService.getCharacteristic(Characteristic.MotionDetected).onGet(() => this.device.motionDetected);
		this.temperatureSensorService.getCharacteristic(Characteristic.CurrentTemperature).onGet(() => this.known(toCelsius(this.device.CLITEMP)));
		this.batteryLevelService.getCharacteristic(Characteristic.BatteryLevel).onGet(() => this.known(this.device.BATLVL));
		this.lightSensorService.getCharacteristic(Characteristic.CurrentAmbientLightLevel).onGet(() => toLightLevel(this.known(this.device.LUMIN)));

	}
}
