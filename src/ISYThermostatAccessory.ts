import './utils';

import type { InsteonThermostatDevice } from 'isy-nodejs';
import { Props } from 'isy-nodejs';

import type { Categories, CharacteristicValue } from 'homebridge';
import type { PropertyValue } from './ISYAccessory';
import { ISYDeviceAccessory } from './ISYDeviceAccessory';
import { Characteristic, Service } from './plugin';
import { toCelsius, toFahrenheit } from './utils';

// isy-nodejs declares these values as strings, but it sends Number(value) to the ISY and stores the
// value as given. HomeKit supplies numbers, and the redundant-command checks below compare against
// the stored value, so the values must stay numbers.
declare module 'isy-nodejs/lib/Devices/Insteon/InsteonThermostatDevice' {
	interface InsteonThermostatDevice {
		updateCoolSetPoint(value: number): Promise<unknown>;
		updateHeatSetPoint(value: number): Promise<unknown>;
		updateMode(value: number): Promise<unknown>;
	}
}

const OFF = 0;
const HEAT = 1;
const COOL = 2;
const AUTO = 3;
// Indexed by the ISY's mode number: off, heat, cool, auto, fan only, program auto, program heat, program cool.
// HomeKit has only the first four, so fan only shows as off and each program mode as the mode it runs.
const HOMEKIT_MODES = [OFF, HEAT, COOL, AUTO, OFF, AUTO, HEAT, COOL];

export class ISYThermostatAccessory extends ISYDeviceAccessory<InsteonThermostatDevice, Categories.THERMOSTAT> {
	private requestedMode?: number;

	private get mode(): number {
		return this.requestedMode ?? HOMEKIT_MODES[Number(this.device.mode)] ?? OFF;
	}

	private get targetSetPoint(): number {
		return this.mode === COOL ? this.device.coolSetPoint : this.device.heatSetPoint;
	}

	public map(propertyName: string, propertyValue: PropertyValue) {
		if (propertyName === Props.Status) {
			return { characteristicValue: toCelsius(Number(propertyValue)), characteristic: Characteristic.CurrentTemperature, service: this.primaryService };
		}
		return super.map(propertyName, propertyValue);
	}

	public handlePropertyChange(propertyName: string, value: PropertyValue, oldValue: PropertyValue, formattedValue: string) {
		super.handlePropertyChange(propertyName, value, oldValue, formattedValue);
		switch (propertyName) {
			case Props.Climate.Temperature:
				this.primaryService.updateCharacteristic(Characteristic.CurrentTemperature, toCelsius(this.device.currentTemperature));
				break;
			case Props.Climate.CoolSetPoint:
				this.pushSetPoints();
				break;
			case Props.Climate.HeatSetPoint:
				this.pushSetPoints();
				break;
			case Props.Climate.OperatingMode:
				this.primaryService.updateCharacteristic(Characteristic.CurrentHeatingCoolingState, this.device.operatingMode);
				break;
			case Props.Climate.Mode:
				this.primaryService.updateCharacteristic(Characteristic.TargetHeatingCoolingState, this.mode);
				this.pushSetPoints();
				break;
			case Props.Climate.FanMode:
				this.primaryService.updateCharacteristic(Characteristic.CurrentFanState, this.device.fanMode);
				break;
			case Props.Climate.Humidity:
				this.primaryService.updateCharacteristic(Characteristic.CurrentRelativeHumidity, this.device.humidity);
				break;
			default:
				break;
		}
	}

	public setupServices() {
		super.setupServices();
		this.primaryService = this.getOrAddService(Service.Thermostat);
		this.primaryService.setCharacteristic(Characteristic.TemperatureDisplayUnits, 1);
		if (!this.primaryService.testCharacteristic(Characteristic.CurrentFanState)) {
			this.primaryService.addCharacteristic(Characteristic.CurrentFanState);
		}
		this.primaryService.getCharacteristic(Characteristic.CurrentFanState).onGet(() => this.device.fanMode);
		this.primaryService.getCharacteristic(Characteristic.CurrentTemperature).onGet(() => toCelsius(this.device.currentTemperature));
		this.primaryService.getCharacteristic(Characteristic.TargetTemperature)
			.onGet(() => toCelsius(this.targetSetPoint))
			.onSet((value) => this.setTargetTemperature(value));
		this.primaryService.getCharacteristic(Characteristic.CoolingThresholdTemperature)
			.onGet(() => toCelsius(this.device.coolSetPoint))
			.onSet((value) => this.setCoolSetPoint(value));
		this.primaryService.getCharacteristic(Characteristic.HeatingThresholdTemperature)
			.onGet(() => toCelsius(this.device.heatSetPoint))
			.onSet((value) => this.setHeatSetPoint(value));
		this.primaryService.getCharacteristic(Characteristic.CurrentHeatingCoolingState).onGet(() => this.device.operatingMode);
		this.primaryService.getCharacteristic(Characteristic.TargetHeatingCoolingState)
			.onGet(() => this.mode)
			.onSet((value) => this.setHeatingCoolingMode(value));
		this.primaryService.getCharacteristic(Characteristic.CurrentRelativeHumidity).onGet(() => this.device.humidity);
	}

	private pushSetPoints() {
		this.primaryService.updateCharacteristic(Characteristic.CoolingThresholdTemperature, toCelsius(this.device.coolSetPoint));
		this.primaryService.updateCharacteristic(Characteristic.HeatingThresholdTemperature, toCelsius(this.device.heatSetPoint));
		this.primaryService.updateCharacteristic(Characteristic.TargetTemperature, toCelsius(this.targetSetPoint));
	}

	private async setTargetTemperature(temp: CharacteristicValue) {
		// HomeKit can change the mode in the same request, in either order.
		await new Promise(setImmediate);
		switch (this.mode) {
			case HEAT:
				return this.setHeatSetPoint(temp);
			case COOL:
				return this.setCoolSetPoint(temp);
			default:
				this.logger.debug(`Ignoring target temperature ${temp} because ${this.displayName} is not heating or cooling.`);
				setImmediate(() => this.pushSetPoints());
		}
	}

	private async setCoolSetPoint(temp: CharacteristicValue) {
		const newSetPoint = toFahrenheit(Number(temp));
		if (Math.abs(newSetPoint - this.device.coolSetPoint) >= 1) {
			await this.device.updateCoolSetPoint(newSetPoint);
			setImmediate(() => this.pushSetPoints());
		}
	}

	private async setHeatSetPoint(temp: CharacteristicValue) {
		const newSetPoint = toFahrenheit(Number(temp));
		if (Math.abs(newSetPoint - this.device.heatSetPoint) >= 1) {
			await this.device.updateHeatSetPoint(newSetPoint);
			setImmediate(() => this.pushSetPoints());
		}
	}

	private async setHeatingCoolingMode(mode: CharacteristicValue) {
		if (Number(mode) === this.mode) {
			return;
		}
		this.requestedMode = Number(mode);
		try {
			await this.device.updateMode(Number(mode));
		} finally {
			this.requestedMode = undefined;
		}
	}
}
