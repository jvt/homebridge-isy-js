import type { Categories, CharacteristicGetCallback, CharacteristicSetCallback, CharacteristicValue } from 'homebridge';
import type { InsteonRelayDevice } from 'isy-nodejs';

import type { PropertyValue } from './ISYAccessory';
import { ISYAccessory } from './ISYAccessory';
import type { ISYPlatform } from './ISYPlatform';
import { Characteristic, HAP, Service } from './plugin';

export class ISYGarageDoorAccessory extends ISYAccessory<InsteonRelayDevice, Categories.GARAGE_DOOR_OPENER> {
	public timeToOpen: number;
	public relayDevice: InsteonRelayDevice;
	public alternate: boolean;
	public targetGarageState: CharacteristicValue;
	public currentGarageState: CharacteristicValue;

	constructor(sensorDevice: InsteonRelayDevice, relayDevice: InsteonRelayDevice, name: string, timeToOpen: number, alternate: boolean | undefined, platform: ISYPlatform) {
		super(sensorDevice, platform);
		this.timeToOpen = timeToOpen;
		this.relayDevice = relayDevice;
		this.alternate = alternate === undefined ? false : alternate;
		if (this.getSensorState()) {
			this.logger.info(`GARAGE: ${this.name} Initial set during startup the sensor is open so defaulting states to open`);
			this.targetGarageState = Characteristic.TargetDoorState.OPEN;
			this.currentGarageState = Characteristic.CurrentDoorState.OPEN;
		} else {
			this.logger.info(`GARAGE: ${this.name} Initial set during startup the sensor is closed so defaulting states to closed`);
			this.targetGarageState = Characteristic.TargetDoorState.CLOSED;
			this.currentGarageState = Characteristic.CurrentDoorState.CLOSED;
		}
	}
	public getSensorState() {
		const openState = this.alternate ? 0 : 100;
		return this.device.ST == openState;
	}
	// Handles an identify request
	public sendGarageDoorCommand(callback: () => void) {
		this.relayDevice.sendCommand('DON').then(() => {
			setTimeout(() => {
				this.relayDevice.sendCommand('DOF').then(()=> {
					callback()
				})
			}, 2000)
		});
	}
	// Handles a set to the target lock state. Will ignore redundant commands.
	public setTargetDoorState(targetState: CharacteristicValue, callback: () => void) {
		if (targetState === this.targetGarageState) {
			this.logger.info('GARAGE: Ignoring redundant set of target state');
			callback();
			return;
		}
		this.targetGarageState = targetState;
		if (this.currentGarageState === Characteristic.CurrentDoorState.OPEN) {
			if (targetState === Characteristic.TargetDoorState.CLOSED) {
				this.logger.info(`GARAGE: Current state is open and target is closed. Changing state to closing and sending command`);
				this.primaryService.setCharacteristic(Characteristic.CurrentDoorState, Characteristic.CurrentDoorState.CLOSING);
				this.sendGarageDoorCommand(callback);
			}
		} else if (this.currentGarageState === Characteristic.CurrentDoorState.CLOSED) {
			if (targetState === Characteristic.TargetDoorState.OPEN) {
				this.logger.info(`GARAGE: Current state is closed and target is open. Changing state to opening and sending command`);
				this.primaryService.setCharacteristic(Characteristic.CurrentDoorState, Characteristic.CurrentDoorState.OPENING);
				this.sendGarageDoorCommand(callback);
				setTimeout(this.completeOpen.bind(this), this.timeToOpen);
				return;
			}
		} else if (this.currentGarageState === Characteristic.CurrentDoorState.OPENING) {
			if (targetState === Characteristic.TargetDoorState.CLOSED) {
				this.logger.info(`GARAGE: ${this.device.name} Current state is opening and target is closed. Sending command and changing state to closing`);
				this.primaryService.setCharacteristic(Characteristic.CurrentDoorState, Characteristic.CurrentDoorState.CLOSING);
				this.sendGarageDoorCommand(() => setTimeout(() => this.sendGarageDoorCommand(callback), 3000));
				return;
			}
		} else if (this.currentGarageState === Characteristic.CurrentDoorState.CLOSING) {
			if (targetState === Characteristic.TargetDoorState.OPEN) {
				this.logger.info(`GARAGE: ${this.device.name} Current state is closing and target is open. Sending command and setting timeout to complete`);
				this.primaryService.setCharacteristic(Characteristic.CurrentDoorState, Characteristic.CurrentDoorState.OPENING);
				this.sendGarageDoorCommand(() => {
					setTimeout(() => this.sendGarageDoorCommand(callback), 3000);
					setTimeout(this.completeOpen.bind(this), this.timeToOpen);
				});
			}
		}
	}
	// Handles request to get the current lock state for homekit
	public getCurrentDoorState(callback: CharacteristicGetCallback) {
		callback(null, this.currentGarageState);
	}
	public setCurrentDoorState(newState: CharacteristicValue, callback: CharacteristicSetCallback) {
		this.currentGarageState = newState;
		callback();
	}
	// Handles request to get the target lock state for homekit
	public getTargetDoorState(callback: CharacteristicGetCallback) {
		callback(null, this.targetGarageState);
	}
	public completeOpen() {
		if (this.currentGarageState === Characteristic.CurrentDoorState.OPENING) {
			this.logger.info('Current door has been opening long enough, marking open');
			this.primaryService.setCharacteristic(Characteristic.CurrentDoorState, Characteristic.CurrentDoorState.OPEN);
		} else {
			this.logger.info('Opening aborted so not setting opened state automatically');
		}
	}
	// Mirrors change in the state of the underlying isj-js device object.
	public handlePropertyChange(propertyName: string, value: PropertyValue, oldValue: PropertyValue, formattedValue: string) {
		super.handlePropertyChange(propertyName, value, oldValue, formattedValue);
		if (this.getSensorState()) {
			if (this.currentGarageState === Characteristic.CurrentDoorState.OPEN) {
				this.logger.info(`GARAGE:  ${this.device.name} Current state of door is open and now sensor matches. No action to take`);
			} else if (this.currentGarageState === Characteristic.CurrentDoorState.CLOSED) {
				this.logger.info(`GARAGE:  ${this.device.name} Current state of door is closed and now sensor says open. Setting state to opening`);
				this.primaryService.setCharacteristic(Characteristic.CurrentDoorState, Characteristic.CurrentDoorState.OPENING);
				this.targetGarageState = Characteristic.TargetDoorState.OPEN;
				this.primaryService.setCharacteristic(Characteristic.TargetDoorState, Characteristic.CurrentDoorState.OPEN);
				setTimeout(this.completeOpen.bind(this), this.timeToOpen);
			} else if (this.currentGarageState === Characteristic.CurrentDoorState.OPENING) {
				this.logger.info(`GARAGE:  ${this.device.name} Current state of door is opening and now sensor says open. waiting for timeout`);
			} else if (this.currentGarageState === Characteristic.CurrentDoorState.CLOSING) {
				this.logger.info(`GARAGE:  ${this.device.name} Current state of door is closing and sensor says opened, waiting for sensor`);
			}	
		} else {
			if (this.currentGarageState === Characteristic.CurrentDoorState.OPEN) {
				this.logger.info(`GARAGE:  ${this.device.name} Current state of door is open and now sensor shows closed. Setting current state to closed`);
				this.primaryService.setCharacteristic(Characteristic.CurrentDoorState, Characteristic.CurrentDoorState.CLOSED);
				this.targetGarageState = Characteristic.TargetDoorState.CLOSED;
				this.primaryService.setCharacteristic(Characteristic.TargetDoorState, Characteristic.TargetDoorState.CLOSED);
			} else if (this.currentGarageState === Characteristic.CurrentDoorState.CLOSED) {
				this.logger.info(`GARAGE:  ${this.device.name} Current state of door is closed and now sensor shows closed. No action to take`);
			} else if (this.currentGarageState === Characteristic.CurrentDoorState.OPENING) {
				this.logger.info(`GARAGE:  ${this.device.name} Current state of door is opening and now sensor shows closed. Setting current state to closed`);
				this.primaryService.setCharacteristic(Characteristic.CurrentDoorState, Characteristic.CurrentDoorState.CLOSED);
				this.targetGarageState = Characteristic.TargetDoorState.CLOSED;
				this.primaryService.setCharacteristic(Characteristic.TargetDoorState, Characteristic.TargetDoorState.CLOSED);
			} else if (this.currentGarageState === Characteristic.CurrentDoorState.CLOSING) {
				this.logger.info(`GARAGE:  ${this.device.name} Current state of door is closing and now sensor shows closed. Setting current state to closed`);
				this.primaryService.setCharacteristic(Characteristic.CurrentDoorState, Characteristic.CurrentDoorState.CLOSED);
				this.targetGarageState = Characteristic.TargetDoorState.CLOSED;
				this.primaryService.setCharacteristic(Characteristic.TargetDoorState, Characteristic.TargetDoorState.CLOSED);
			}
		}
	}

	public getObstructionState(callback: CharacteristicGetCallback) {
		callback(null, false);
	}
	// Returns the set of services supported by this object.
	public setupServices() {
		super.setupServices();
		const primaryService = this.getOrAddService(Service.GarageDoorOpener);
		this.primaryService = primaryService;
		primaryService.getCharacteristic(Characteristic.TargetDoorState).on(HAP.CharacteristicEventTypes.SET, this.setTargetDoorState.bind(this));
		primaryService.getCharacteristic(Characteristic.TargetDoorState).on(HAP.CharacteristicEventTypes.GET, this.getTargetDoorState.bind(this));
		primaryService.getCharacteristic(Characteristic.CurrentDoorState).on(HAP.CharacteristicEventTypes.GET, this.getCurrentDoorState.bind(this));
		primaryService.getCharacteristic(Characteristic.CurrentDoorState).on(HAP.CharacteristicEventTypes.SET, this.setCurrentDoorState.bind(this));
		primaryService.getCharacteristic(Characteristic.ObstructionDetected).on(HAP.CharacteristicEventTypes.GET, this.getObstructionState.bind(this));

	}
}
