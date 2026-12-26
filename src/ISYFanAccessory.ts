import './ISYPlatform';

import type { Categories } from 'homebridge';
import type * as HB from 'homebridge';
import type { InsteonFanDevice } from 'isy-nodejs';
import { States } from 'isy-nodejs';
import type { PropertyValue } from './ISYAccessory';
import { ISYDeviceAccessory } from './ISYDeviceAccessory';
import type { ISYPlatform } from './ISYPlatform';
import { Characteristic, HAP, Service } from './plugin';
import { isType } from './utils';

export class ISYFanAccessory extends ISYDeviceAccessory<InsteonFanDevice, Categories.FAN> {
	public fanService!: HB.Service;
	public lightService?: HB.Service;
	constructor(device: InsteonFanDevice, platform: ISYPlatform) {
		super(device, platform);
		this.category = HAP.Categories.FAN;

	}

	public map(propertyName: string, propertyValue: PropertyValue) {

		if (propertyName === 'motor.ST') {

			return { characteristicValue: this.convertTo(propertyName, propertyValue), characteristic: Characteristic.RotationSpeed, service: this.fanService };
		} else if (propertyName === 'light.ST' && this.lightService) {
			return { characteristicValue: propertyValue, characteristic: Characteristic.Brightness, service: this.lightService };
		}
		return { characteristicValue: propertyValue, service: this.fanService };

	}

	public convertTo(propertyName: string, value: PropertyValue): PropertyValue {
		if (propertyName === 'motor.ST') {
			if (value === States.Fan.High) {
				return 99.9;
			} else if (value === States.Fan.Medium) {
				return 66.6;
			} else if (value === States.Fan.Low) {
				return 33.3;
			}
			return States.Off;
		} else {
			return super.convertTo(propertyName, value);
		}

	}

	public convertFrom(characteristic: HB.Characteristic, value: PropertyValue): PropertyValue {
		if (isType(characteristic,Characteristic.RotationSpeed)) {
			this.logger.debug('Characteristic is RotationSpeed');

			const speed = Number(value);
			if (speed > 66.6) {
				return States.Fan.High;
			} else if (speed > 33.3) {
				return States.Fan.Medium;
			} else if (speed > 0) {
				return States.Fan.Low;
			}
			return States.Off;
		} else {

			return super.convertFrom(characteristic, value);
		}
	}
	public handlePropertyChange(propertyName: string, value: PropertyValue, oldValue: PropertyValue, formattedValue: string) {
		super.handlePropertyChange(propertyName, value, oldValue, formattedValue);
		this.fanService.getCharacteristic(Characteristic.On).updateValue(this.device.motor.isOn);
		if (this.lightService) {
			this.lightService.getCharacteristic(Characteristic.On).updateValue(this.device.light.isOn);
		}
	}

	// Mirrors change in the state of the underlying isj-js device object.

	// Returns the services supported by the fan device.
	public setupServices() {
		super.setupServices();
		const fanService = this.getOrAddService(Service.Fan);
		this.fanService = fanService;
		if (this.device.light) {
			const lightService = this.getOrAddService(Service.Lightbulb);
			lightService.getCharacteristic(Characteristic.On).onSet(this.bind((value) => this.device.light.updateIsOn(Boolean(value)))).onGet((() => this.device.light.isOn).bind(this));
			lightService.getCharacteristic(Characteristic.Brightness).onSet(this.bind((value) => this.device.light.updateBrightnessLevel(Number(value)))).onGet(() => this.known(this.device.light.brightnessLevel));
			this.lightService = lightService;
		}

		const rotationSpeed = fanService.getCharacteristic(Characteristic.RotationSpeed);
		rotationSpeed.onSet(this.bind((value) => this.device.motor.updateFanSpeed(Number(this.convertFrom(rotationSpeed, value))))).onGet((() => this.convertTo('motor.ST', this.device.motor.fanSpeed)).bind(this)).setProps({minStep: 33.3});
		fanService.getCharacteristic(Characteristic.On).onSet(this.bind((value) => this.device.motor.updateIsOn(Boolean(value)))).onGet((() => this.device.motor.isOn).bind(this));

		fanService.isPrimaryService = true;
		this.primaryService = fanService;

	}
}
