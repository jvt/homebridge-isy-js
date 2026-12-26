import type { Categories, CharacteristicGetCallback, CharacteristicSetCallback, CharacteristicValue, Service as HAPService } from 'homebridge';
import type { InsteonLockDevice } from 'isy-nodejs';

import type { PropertyValue } from './ISYAccessory';
import { ISYDeviceAccessory } from './ISYDeviceAccessory';
import { Characteristic, HAP, Service } from './plugin';

export class ISYLockAccessory extends ISYDeviceAccessory<InsteonLockDevice, Categories.DOOR_LOCK> {
	public lockService!: HAPService;

	// Handles an identify request

	// Handles a set to the target lock state. Will ignore redundant commands.
	public setTargetLockState(lockState: CharacteristicValue, callback: CharacteristicSetCallback) {
		this.logger.info(`Sending command to set lock state to: ${lockState}`);
		if (lockState !== this.getDeviceCurrentStateAsHK()) {
			const targetLockValue = lockState === 0 ? false : true;
			this.device.sendNonSecureLockCommand(targetLockValue).handleWith(callback);
		} else {
			callback();
		}
	}
	// Translates underlying lock state into the corresponding homekit state
	public getDeviceCurrentStateAsHK() {
		return this.device.isLocked ? 1 : 0;
	}
	// Handles request to get the current lock state for homekit
	public getLockCurrentState(callback: (arg0: null, arg1: number) => void) {
		callback(null, this.getDeviceCurrentStateAsHK());
	}
	// Handles request to get the target lock state for homekit
	public getTargetLockState(callback: CharacteristicGetCallback) {
		this.getLockCurrentState(callback);
	}
	// Mirrors change in the state of the underlying isy-nodejs device object.
	public handlePropertyChange(propertyName: string, value: PropertyValue, oldValue: PropertyValue, formattedValue: string) {
		this.lockService.updateCharacteristic(Characteristic.LockTargetState, this.getDeviceCurrentStateAsHK());
		this.lockService.updateCharacteristic(Characteristic.LockCurrentState, this.getDeviceCurrentStateAsHK());
	}
	// Returns the set of services supported by this object.
	public setupServices() {
		super.setupServices();
		const lockMechanismService = this.getOrAddService(Service.LockMechanism);
		this.lockService = lockMechanismService;
		this.primaryService = lockMechanismService;
		lockMechanismService.getCharacteristic(Characteristic.LockTargetState).on(HAP.CharacteristicEventTypes.SET, this.setTargetLockState.bind(this));
		lockMechanismService.getCharacteristic(Characteristic.LockTargetState).on(HAP.CharacteristicEventTypes.GET, this.getTargetLockState.bind(this));

		lockMechanismService.getCharacteristic(Characteristic.LockCurrentState).on(HAP.CharacteristicEventTypes.GET, this.getLockCurrentState.bind(this));

	}
}
