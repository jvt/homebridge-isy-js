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

export class ISYThermostatAccessory extends ISYDeviceAccessory<InsteonThermostatDevice, Categories.THERMOSTAT> {
	private get targetSetPoint(): number {
		return Number(this.device.mode) === Characteristic.TargetHeatingCoolingState.COOL ? this.device.coolSetPoint : this.device.heatSetPoint;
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
				this.primaryService.updateCharacteristic(Characteristic.CoolingThresholdTemperature, toCelsius(this.device.coolSetPoint));
				this.pushTargetTemperature();
				break;
			case Props.Climate.HeatSetPoint:
				this.primaryService.updateCharacteristic(Characteristic.HeatingThresholdTemperature, toCelsius(this.device.heatSetPoint));
				this.pushTargetTemperature();
				break;
			case Props.Climate.OperatingMode:
				this.primaryService.updateCharacteristic(Characteristic.CurrentHeatingCoolingState, this.device.operatingMode);
				break;
			case Props.Climate.Mode:
				this.primaryService.updateCharacteristic(Characteristic.TargetHeatingCoolingState, this.device.mode);
				this.pushTargetTemperature();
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
			.onGet(() => this.device.mode)
			.onSet((value) => this.setHeatingCoolingMode(value));
		this.primaryService.getCharacteristic(Characteristic.CurrentRelativeHumidity).onGet(() => this.device.humidity);
	}

	private pushTargetTemperature() {
		this.primaryService.updateCharacteristic(Characteristic.TargetTemperature, toCelsius(this.targetSetPoint));
	}

	private async setTargetTemperature(temp: CharacteristicValue) {
		switch (Number(this.device.mode)) {
			case Characteristic.TargetHeatingCoolingState.HEAT:
				return this.setHeatSetPoint(temp);
			case Characteristic.TargetHeatingCoolingState.COOL:
				return this.setCoolSetPoint(temp);
			default:
				this.logger.debug(`Ignoring target temperature ${temp} because ${this.displayName} is not heating or cooling.`);
		}
	}

	private async setCoolSetPoint(temp: CharacteristicValue) {
		const newSetPoint = toFahrenheit(Number(temp));
		if (Math.abs(newSetPoint - this.device.coolSetPoint) >= 1) {
			await this.device.updateCoolSetPoint(newSetPoint);
		}
	}

	private async setHeatSetPoint(temp: CharacteristicValue) {
		const newSetPoint = toFahrenheit(Number(temp));
		if (Math.abs(newSetPoint - this.device.heatSetPoint) >= 1) {
			await this.device.updateHeatSetPoint(newSetPoint);
		}
	}

	private async setHeatingCoolingMode(mode: CharacteristicValue) {
		if (mode !== this.device.mode) {
			await this.device.updateMode(Number(mode));
		}
	}
}
