import './utils';

import type { InsteonThermostatDevice } from 'isy-nodejs';
import { Props } from 'isy-nodejs';

import type { Categories, CharacteristicGetCallback, CharacteristicSetCallback, CharacteristicValue } from 'homebridge';
import type { PropertyValue } from './ISYAccessory';
import { ISYDeviceAccessory } from './ISYDeviceAccessory';
import { Characteristic, HAP, Service } from './plugin';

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

// import { Service } from 'homebridge/node_modules/hap-nodejs/dist/lib/Service';
// import { Characteristic } from 'homebridge/node_modules/hap-nodejs/dist/lib/Characteristic';
export class ISYThermostatAccessory extends ISYDeviceAccessory<InsteonThermostatDevice, Categories.THERMOSTAT> {
	public toCelsius(temp: number): number {
		return ((temp - 32.0) * 5.0) / 9.0;
	}
	public toFahrenheit(temp: number): number {
		return Math.round((temp * 9.0) / 5.0 + 32.0);
	}
	public getCurrentTemperature(callback: CharacteristicGetCallback) {
		this.logger.info(`Getting Current Temperature - Device says: ${this.device.currentTemperature} says: ${this.toCelsius(this.device.currentTemperature)}`);
		callback(null, this.toCelsius(this.device.currentTemperature));
	}

	public getCoolSetPoint(callback: CharacteristicGetCallback)  {
		this.logger.info(`Getting Cooling Set Point - Device says: ${this.device.coolSetPoint} translation says: ${this.toCelsius(this.device.coolSetPoint)}`);
		callback(null, this.toCelsius(this.device.coolSetPoint));
	}
	public getHeatSetPoint(callback: CharacteristicGetCallback)  {
		this.logger.info(`Getting Heating Set Point - Device says: ${this.device.heatSetPoint} translation says: ${this.toCelsius(this.device.heatSetPoint)}`);
		callback(null, this.toCelsius(this.device.heatSetPoint));
	}
	public getMode(callback: CharacteristicGetCallback) {
		this.logger.info(`Getting Heating Cooling Mode - Device says: ${this.device.mode}`);
		callback(null, this.device.mode);
	}
	public getOperatingMode(callback: CharacteristicGetCallback)  {
		this.logger.info(`Getting Heating Cooling State - Device says: ${this.device.operatingMode}`);
		callback(null, this.device.operatingMode);
	}
	public getFanMode(callback: CharacteristicGetCallback) {
		this.logger.info(`Getting Fan State - Device says: ${this.device.fanMode}`);
		callback(null, this.device.fanMode);
	}
	public getHumidity(callback: CharacteristicGetCallback) {
		this.logger.info(`Getting Current Rel. Humidity - Device says: ${this.device.humidity}`);
		callback(null, this.device.humidity);
	}
	public map(propertyName: string, propertyValue: PropertyValue) {
		if (propertyName === Props.Status) {
			return { characteristicValue: this.toCelsius(Number(propertyValue)), characteristic: Characteristic.CurrentTemperature, service: this.primaryService };
		}
		return super.map(propertyName, propertyValue);
	}
	// Mirrors change in the state of the underlying isy-nodejs device object.
	public handlePropertyChange(propertyName: string, value: PropertyValue, oldValue: PropertyValue, formattedValue: string) {
		super.handlePropertyChange(propertyName, value, oldValue, formattedValue);
		switch (propertyName) {
			case Props.Climate.Temperature:
				this.primaryService.getCharacteristic(Characteristic.CurrentTemperature).updateValue(this.toCelsius(this.device.currentTemperature));
				break;
			case Props.Climate.CoolSetPoint:
				this.primaryService.getCharacteristic(Characteristic.CoolingThresholdTemperature).updateValue(this.toCelsius(this.device.coolSetPoint));
				break;
			case Props.Climate.HeatSetPoint:
				this.primaryService.getCharacteristic(Characteristic.HeatingThresholdTemperature).updateValue(this.toCelsius(this.device.heatSetPoint));
				break;
			case Props.Climate.OperatingMode:
				this.primaryService.getCharacteristic(Characteristic.CurrentHeatingCoolingState).updateValue(this.device.operatingMode);
				break;
			case Props.Climate.Mode:
				this.primaryService.getCharacteristic(Characteristic.TargetHeatingCoolingState).updateValue(this.device.mode);
				break;
			case Props.Climate.FanMode:
				this.primaryService.getCharacteristic(Characteristic.CurrentFanState).updateValue(this.device.fanMode);
				break;
			case Props.Climate.Humidity:
				this.primaryService.getCharacteristic(Characteristic.CurrentRelativeHumidity).updateValue(this.device.humidity);
				break;
			default:
				break;
		}
	}
	public setupServices() {
		super.setupServices();
		this.primaryService = this.getOrAddService(Service.Thermostat);
		// primaryService.getCharacteristic(Characteristic.TargetTemperature).on("get", this.getTargetTemperature.bind(this));
		// primaryService.getCharacteristic(Characteristic.TargetTemperature).on("set", this.setTargetTemperature.bind(this));
		this.primaryService.setCharacteristic(Characteristic.TemperatureDisplayUnits, 1);
		if (!this.primaryService.testCharacteristic(Characteristic.CurrentFanState)) {
			this.primaryService.addCharacteristic(Characteristic.CurrentFanState);
		}
		this.primaryService.getCharacteristic(Characteristic.CurrentFanState).on(HAP.CharacteristicEventTypes.GET, (f) => this.getFanMode(f));
		this.primaryService.getCharacteristic(Characteristic.CurrentTemperature).on(HAP.CharacteristicEventTypes.GET, this.getCurrentTemperature.bind(this));
		this.primaryService.getCharacteristic(Characteristic.CoolingThresholdTemperature).on(HAP.CharacteristicEventTypes.GET, this.getCoolSetPoint.bind(this));
		this.primaryService.getCharacteristic(Characteristic.CoolingThresholdTemperature).on(HAP.CharacteristicEventTypes.SET, this.setCoolSetPoint.bind(this));
		this.primaryService.getCharacteristic(Characteristic.HeatingThresholdTemperature).on(HAP.CharacteristicEventTypes.GET, this.getHeatSetPoint.bind(this));
		this.primaryService.getCharacteristic(Characteristic.HeatingThresholdTemperature).on(HAP.CharacteristicEventTypes.SET, this.setHeatSetPoint.bind(this));
		this.primaryService.getCharacteristic(Characteristic.CurrentHeatingCoolingState).on(HAP.CharacteristicEventTypes.GET, this.getOperatingMode.bind(this));
		this.primaryService.getCharacteristic(Characteristic.TargetHeatingCoolingState).on(HAP.CharacteristicEventTypes.GET, this.getMode.bind(this));
		this.primaryService.getCharacteristic(Characteristic.TargetHeatingCoolingState).on(HAP.CharacteristicEventTypes.SET, this.setHeatingCoolingMode.bind(this));
		this.primaryService.getCharacteristic(Characteristic.CurrentRelativeHumidity).on(HAP.CharacteristicEventTypes.GET, this.getHumidity.bind(this));

		// primaryService
		//   .getCharacteristic(Characteristic.RotationSpeed)
		//   .on(HAP.CharacteristicEventTypes.SET, this.setThermostatRotationSpeed.bind(this));

	}
	public setCoolSetPoint(temp: CharacteristicValue, callback: CharacteristicSetCallback) {
		this.logger.info(`Sending command to set cool set point (pre-translate) to: ${temp}`);
		const newSetPoint = this.toFahrenheit(Number(temp));
		this.logger.info(`Sending command to set cool set point to: ${newSetPoint}`);
		if (Math.abs(newSetPoint - this.device.coolSetPoint) >= 1) {
			this.device.updateCoolSetPoint(newSetPoint).handleWith(callback);
		} else {
			this.logger.info(`Command does not change actual set point`);
			callback();
		}
	}
	public setHeatSetPoint(temp: CharacteristicValue, callback: CharacteristicSetCallback) {
		this.logger.info(`Sending command to set heat set point (pre-translate) to: ${temp}`);
		const newSetPoint = this.toFahrenheit(Number(temp));
		this.logger.info(`Sending command to set heat set point to: ${newSetPoint}`);
		if (Math.abs(newSetPoint - this.device.heatSetPoint) >= 1) {
			this.device
				.updateHeatSetPoint(newSetPoint).handleWith(callback);
		} else {
			this.logger.info(`Command does not change actual set point`);
			callback();
		}
	}
	public setHeatingCoolingMode(mode: CharacteristicValue, callback: CharacteristicSetCallback) {
		this.logger.info(`Sending command to set heating/cooling mode (pre-translate) to: ${mode}`);
		// this.logger.info("THERM: " + this.device.name + " Sending command to set cool set point to: " + newSetPoint);
		if (mode !== this.device.mode) {
			this.device
				.updateMode(Number(mode)).handleWith(callback);
		} else {
			this.logger.info(`Command does not change actual mode`);
			callback();
		}
	}
}
