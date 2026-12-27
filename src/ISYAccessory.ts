
import type * as HB from 'homebridge';
import type { CharacteristicSetHandler, CharacteristicValue, Logging, Nullable, WithUUID } from 'homebridge';
import type { ISYNode, ISYScene } from 'isy-nodejs';
import { Controls, Family } from 'isy-nodejs';
import type { ISYPlatform } from './ISYPlatform';
import { Characteristic, generate, HAP, PlatformAccessory, Service } from './plugin';
import { isKnown, settled } from './utils';

function controlLabel(name: string): string {
	return (Controls as Record<string, { label: string }>)[name]?.label ?? name;
}


export type PropertyValue = Nullable<CharacteristicValue>;

export class AccessoryContext {
	public address?: string;
}

export class ISYAccessory<T extends ISYNode, TCategory extends HB.Categories> {
	public logger: Logging;
	public device: T;
	public address: string;
	public context: AccessoryContext;
	public UUID: string;
	public informationService!: HB.Service;
	public name: string;
	public displayName: string;
	public platformAccessory!: HB.PlatformAccessory;
	public category!: TCategory;
	public primaryService!: HB.Service;
	private readonly commandTimeout: number;
	private readonly platform: ISYPlatform;
	private lastCommand: Promise<void> = Promise.resolve();

	public bind(send: (value: CharacteristicValue) => Promise<unknown>): CharacteristicSetHandler {
		return (value) => {
			const command = this.lastCommand.then(() => send(value)).then(() => {
				this.device.scenes?.forEach((scene: ISYScene) => scene.recalculateState());
			});
			this.lastCommand = settled(command, this.commandTimeout);
			return command;
		};
	}

	constructor(device: T, platform: ISYPlatform) {
		const s = generate(`${device.isy.address}:${device.address}1`);

		this.UUID = s;
		this.name = device.name;
		this.displayName = device.displayName;
		this.logger = platform.log;
		this.commandTimeout = platform.commandTimeout;
		this.platform = platform;
		this.device = device;
		this.address = device.address;
		this.context = new AccessoryContext();
		this.context.address = this.address;
		this.device.on('PropertyChanged', this.handlePropertyChange.bind(this));
		this.device.on('ControlTriggered', this.handleControlTrigger.bind(this));
	}

	public info(message: string) {
		this.logger.info(`${this.displayName}: ${message}`);
	}

	public debug(message: string) {
		this.platform.debug(`${this.displayName}: ${message}`);
	}

	public map(propertyName: keyof T, propertyValue: PropertyValue): { characteristicValue: PropertyValue, characteristic?: WithUUID<new () => HB.Characteristic>, service: HB.Service; } {
		const outputVal = this.convert(propertyValue, propertyName);
		if (propertyName === 'ST') {
			return { characteristicValue: outputVal, characteristic: Characteristic.On, service: this.primaryService };
		}
		return { characteristicValue: outputVal, service: this.primaryService };
	}

	public handleControlTrigger(controlName: string) {
		this.info(`${controlLabel(controlName)} triggered.`);
	}

	public configure(accessory?: HB.PlatformAccessory) {
		if (accessory) {
			accessory.displayName = this.displayName;
			this.platformAccessory = accessory;
			this.platformAccessory.context.address = this.address;
			this.debug('Configuring linked platform accessory');

		} else {
			this.platformAccessory = new PlatformAccessory(this.displayName, this.UUID, this.category);
			this.platformAccessory.context.address = this.address;
			this.debug('New platform accessory needed');

		}
		this.setupServices();
		this.primaryService.isPrimaryService = true;
		this.platformAccessory.on('identify', () => this.identify.bind(this));
	}

	public getOrAddService(service: WithUUID<typeof HB.Service> & (new () => HB.Service)): HB.Service {
		return this.platformAccessory.getService(service) ?? this.platformAccessory.addService(new service());
	}

	public setupServices() {
		this.informationService = this.getOrAddService(Service.AccessoryInformation);
		this.informationService
			.getCharacteristic(Characteristic.Manufacturer).updateValue(
				Family[this.device.family] ?? 'Universal Devices, Inc.');
		this.informationService.getCharacteristic(Characteristic.Model).updateValue(this.device.productName ?? this.device.name);
		this.informationService.getCharacteristic(Characteristic.SerialNumber).updateValue(String(this.device.modelNumber || this.device.address));
		this.informationService.getCharacteristic(Characteristic.FirmwareRevision).updateValue(String(this.device.version ?? '1.0'));
		// .setCharacteristic(Characteristic.ProductData, this.device.address);
	}

	public handlePropertyChange(propertyName: string, value: PropertyValue, oldValue: PropertyValue, formattedValue: string) {
		this.info(`Incoming update to ${controlLabel(propertyName)}. New Value: ${value} (${formattedValue}) Old Value: ${oldValue}`);
		const m = this.map(propertyName, value);
		if (m.characteristic) {
			this.debug(`Property mapped to: ${m.service.displayName} ${m.characteristic.name} (${m.characteristicValue})`);
			this.updateCharacteristicValue(m.characteristicValue, m.characteristic, m.service);
		} else {
			this.debug('Property not mapped.');
		}
	}

	public known<V>(value: V): V {
		if (!isKnown(value)) {
			throw new HAP.HapStatusError(HAP.HAPStatus.SERVICE_COMMUNICATION_FAILURE);
		}
		return value;
	}

	public updateCharacteristicValue(value: PropertyValue, characteristic: WithUUID<new () => HB.Characteristic>, service: HB.Service) {
		if (isKnown(value)) {
			service.updateCharacteristic(characteristic, value);
		}
	}

	public convert(value: PropertyValue, property: keyof T | HB.Characteristic): PropertyValue {
		if (property instanceof Characteristic) {
			return this.convertFrom(property, value);
		} else {
			return this.convertTo(property, value);
							}
	}

	public convertTo(propertyName: keyof T, value: PropertyValue): PropertyValue {
		return value;
	}

	public convertFrom(characteristic: HB.Characteristic, value: PropertyValue): PropertyValue {
		return value;
	}
	public identify() {
		// Do the identify action

	}
}
