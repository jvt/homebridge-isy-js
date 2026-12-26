import './utils';

import type { InsteonOnOffOutletDevice, InsteonOutletDevice } from 'isy-nodejs';

import type { Categories, Service as HAPService } from 'homebridge';
import type { PropertyValue } from './ISYAccessory';
import { ISYDeviceAccessory } from './ISYDeviceAccessory';
import { Characteristic, Service } from './plugin';

export class ISYOnOffOutletAccessory extends ISYDeviceAccessory<InsteonOnOffOutletDevice, Categories.OUTLET> {
	public get outlet1Service(): HAPService {
		if (!this.primaryService) {
			this.primaryService = this.getOrAddService(Service.Outlet);
		}
		return this.primaryService;
	}

	public _outlet2Service?: HAPService;

	public get outlet2Service(): HAPService {

		if (!this._outlet2Service) {
			this._outlet2Service = this.platformAccessory.addService(new Service.Outlet('Outlet 2','2'));
		}
		return this._outlet2Service;

	}

	public map(propertyName: string, propertyValue: PropertyValue) {
		if (propertyName === 'outlet1.ST') {
			return { characteristicValue: propertyValue, characteristic: Characteristic.On, service: this.outlet1Service };
		} else if (propertyName === 'outlet2.ST') {
			return { characteristicValue: propertyValue, characteristic: Characteristic.On, service: this.outlet2Service };
		}
		return { characteristicValue: propertyValue, service: this.outlet1Service };
	}

	public setupServices() {
		super.setupServices();

		this.outlet1Service.getCharacteristic(Characteristic.On).onSet((value) => this.device.outlet1.updateIsOn(value as boolean));
		this.outlet1Service.getCharacteristic(Characteristic.On).onGet(() => this.device.outlet1.isOn);
		this.outlet1Service.getCharacteristic(Characteristic.OutletInUse).onGet(() => true);
		this.outlet2Service.getCharacteristic(Characteristic.On).onSet((value) => this.device.outlet2.updateIsOn(value as boolean));
		this.outlet2Service.getCharacteristic(Characteristic.On).onGet(() => this.device.outlet2.isOn);
		this.outlet2Service.getCharacteristic(Characteristic.OutletInUse).onGet(() => true);
	}
}

export class ISYOutletAccessory extends ISYDeviceAccessory<InsteonOutletDevice, Categories.OUTLET> {

	// Handles the identify command
	// Handles a request to set the outlet state. Ignores redundant sets based on current states.
	// Handles a request to get the current in use state of the outlet. We set this to true always as
	// there is no way to deterine this through the isy.

	// Mirrors change in the state of the underlying isj-js device object.
	public handlePropertyChange(propertyName: string, value: PropertyValue, oldValue: PropertyValue, formattedValue: string) {
		super.handlePropertyChange(propertyName, value, oldValue, formattedValue);
		this.primaryService.updateCharacteristic(Characteristic.On, this.device.isOn);
	}
	// Returns the set of services supported by this object.
	public setupServices() {
		super.setupServices();
		const outletService = this.getOrAddService(Service.Outlet);

		this.primaryService = outletService;
		outletService.getCharacteristic(Characteristic.On).onSet(this.bind((value) => this.device.updateIsOn(Boolean(value))));
		outletService.getCharacteristic(Characteristic.On).onGet(() => this.device.isOn);
		outletService.getCharacteristic(Characteristic.OutletInUse).onGet(() => true); /*Insteon Outlets Do not report this*/

	}
}
