import type { Categories } from 'homebridge';
import type { InsteonBaseDevice } from 'isy-nodejs';
import { ISYAccessory } from './ISYAccessory';

export class ISYDeviceAccessory<T extends InsteonBaseDevice, TCategory extends Categories> extends ISYAccessory<T, TCategory> {

	public identify() {
		this.device.sendBeep(100);
	}
}
