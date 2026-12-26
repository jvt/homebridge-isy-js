
import type { InsteonDimmableDevice } from 'isy-nodejs';
import type { PropertyValue } from './ISYAccessory';
import type { ISYPlatform } from './ISYPlatform';
import { ISYRelayAccessory } from './ISYRelayAccessory';
import { Characteristic, HAP, Service } from './plugin';
import './utils';

export class ISYDimmableAccessory<T extends InsteonDimmableDevice> extends ISYRelayAccessory<T> {
	constructor(device: T, platform: ISYPlatform)  {
		super(device, platform);
		this.category = HAP.Categories.LIGHTBULB;
	}
	// Handles the identify command

	public map(propertyName: keyof T, propertyValue: PropertyValue) {
		const o = super.map(propertyName, propertyValue);
		if (o) {
			o.characteristic = Characteristic.Brightness;
			o.characteristicValue = propertyValue;
		}
		return o;
	}

	// Mirrors change in the state of the underlying isj-js device object.
	public handlePropertyChange(propertyName: string, value: PropertyValue, oldValue: PropertyValue, formattedValue: string) {

		this.primaryService.updateCharacteristic(Characteristic.On,this.device.isOn);
		super.handlePropertyChange(propertyName, value, oldValue, formattedValue);
	}

	// Returns the set of services supported by this object.
	public setupServices() {
		super.setupServices();

		this.platformAccessory.removeService(this.primaryService);
		this.primaryService = this.getOrAddService(Service.Lightbulb);
		this.primaryService.getCharacteristic(Characteristic.On).onSet(this.bind((value) => this.device.updateIsOn(Boolean(value))));
		this.primaryService.getCharacteristic(Characteristic.On).onGet(() => this.device.isOn);
		this.primaryService.getCharacteristic(Characteristic.Brightness).onGet(() => this.known(this.device.brightnessLevel));
		this.primaryService.getCharacteristic(Characteristic.Brightness).onSet(this.bind((value) => this.device.updateBrightnessLevel(Number(value)))).setProps(
			{},
		);
		// this.primaryService.getCharacteristic(Characteristic.Brightness).setProps({maxValue: this.device.OL});

	}
}
