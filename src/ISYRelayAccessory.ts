
import type { Categories } from 'homebridge';
import type { InsteonRelayDevice } from 'isy-nodejs';
import { InsteonDimmableDevice } from 'isy-nodejs';
import { ISYDeviceAccessory } from './ISYDeviceAccessory';
import type { PropertyValue } from './ISYAccessory';
import type { ISYPlatform } from './ISYPlatform';
import { Characteristic, HAP, Service } from './plugin';
import { describeError } from './utils';

export class ISYRelayAccessory<T extends InsteonRelayDevice> extends ISYDeviceAccessory<T, Categories.SWITCH | Categories.LIGHTBULB | Categories.OUTLET> {
	public dimmable: boolean;

	constructor(device: T, platform: ISYPlatform) {
		super(device, platform);
		this.category = HAP.Categories.SWITCH;
		this.dimmable = device instanceof InsteonDimmableDevice;

	}

	public identify() {
		this.device.sendCommand('BEEP').catch((error: unknown) => this.logger.warn(`Could not beep ${this.displayName}:`, describeError(error)));
	}

	public map(propertyName: keyof T, propertyValue: PropertyValue) {
		const o = super.map(propertyName, propertyValue);
		if (propertyName === 'ST') {
			o.characteristic = Characteristic.On;
			o.service = this.primaryService;
			o.characteristicValue = this.device.isOn;
		}

		return o;
	}

	// Mirrors change in the state of the underlying isj-js device object.
	// public handleExternalChange(propertyName: string, value: any, formattedValue: string) {
		// super.handleExternalChange(propertyName, value, formattedValue);
		// l
		// this.primaryService.getCharacteristic(Characteristic.On).updateValue(this.device.isOn);
	// }

	// Returns the set of services supported by this object.
	public setupServices() {
		super.setupServices();
		this.primaryService = this.getOrAddService(Service.Switch);
		this.primaryService.getCharacteristic(Characteristic.On).onGet(() => this.device.isOn).onSet(this.bind((value) => this.device.updateIsOn(Boolean(value))));

	}
}
