import type * as HB from 'homebridge';
import type { CharacteristicGetCallback, CharacteristicSetCallback, CharacteristicValue, Logging, LogLevel, WithUUID } from 'homebridge';
import type { ISYNode } from 'isy-nodejs';
import { Family, ISYDevice } from 'isy-nodejs';
import type { LoggerLike } from 'isy-nodejs/lib/Utils';
import type { DeviceConfig, DeviceFilterRule, IgnoreDeviceRule, PlatformConfig, RenameDeviceRule } from '../typings/config';
import { matchesFunction } from './deviceFunction';
import { ISYPlatform } from './ISYPlatform';

declare global {
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	interface Promise<T> {
		handleWith(callback: CharacteristicGetCallback | CharacteristicSetCallback): Promise<void>;
	}
}

const MIN_LIGHT_LEVEL = 0.0001;

export function isMatch(device: ISYNode, filter?: DeviceFilterRule): boolean {
	if (!filter) {
		return true;
	}
	if (filter.lastAddressDigit) {
		if (!device.address.endsWith(filter.lastAddressDigit)) {
			return false;
		}
	}
	if (filter.name) {
		return device.name?.includes(filter.name.trim()) ?? false;
	}
	if (filter.folder) {
		return device.folder?.trim().toUpperCase() === filter.folder.trim().toUpperCase();
	}
	if (filter.nodeDef) {
		return device.nodeDefId?.includes(filter.nodeDef) ?? false;
	} /*to support _ADV variants*/
	if (filter.family) {
		// console.log(typeof filter.family, filter.family, typeof Family[filter.family]);
		// console.log(typeof device.family, device.family, typeof Family[device.family]);

		const t = Family[device.family] === filter.family;
		// console.log(t);
		return t;
	}
	if (filter.typeCode) {
		if (device instanceof ISYDevice) {
			return device.type?.includes(filter.typeCode) ?? false;
		}
	}
	if (filter.address) {
		return device.address.toString().includes(filter.address);
	}
	if (filter.function) {
		return matchesFunction(device, filter, filter.function);
	}
	return false;
}

export function cleanConfig(config: PlatformConfig) {
	config.devices = (config.devices ?? []).filter(Boolean);
	if (!config.includeAllScenes && config.includeAllScenes !== undefined) {
		if (config.includedScenes) {
			for (const i of config.includedScenes as string[]) {

				config.devices.push(
					{
						filter:
						{
							name: i,
							filterType: 'name',
						},
						exclude: false,

					} as DeviceConfig,
				);
			}
		}
		config.devices.push(
			{
				filter:
				{
					filterType: 'family',
					family: 'Scene',

				},
				exclude: true,

			} as DeviceConfig,
		);
	}
	if (config.ignoreDevices) {
		for (const i of (config.ignoreDevices as IgnoreDeviceRule[]).filter(Boolean)) {

			const l = {
				filter:
					{

					} as DeviceFilterRule,
				exclude: true,
			} as DeviceConfig & { filter: DeviceFilterRule };
			if (i.nameContains && i.nameContains !== '') {
				l.filter.name = i.nameContains;
				l.filter.filterType = 'name';
			} else if (i.address && i.address !== '') {
				l.filter.address = i.address;
				l.filter.filterType = 'address';
			} else if (i.folder && i.folder !== '') {
				l.filter.folder = i.folder;
				l.filter.filterType = 'folder';
			} else if (i.family && i.family !== '') {
				l.filter.family = Family[i.family as keyof typeof Family];
				l.filter.filterType = 'family';
			} else if (i.nodeDef && i.nodeDef !== '') {
				l.filter.nodeDef = i.nodeDef;
				l.filter.filterType = 'nodeDef';
			} else if (i.typeCode && i.typeCode !== '') {
				l.filter.typeCode = i.typeCode;
				l.filter.filterType = 'typeCode';
			}
			if (i.lastAddressDigit && i.lastAddressDigit !== '') {
				l.filter.lastAddressDigit = i.lastAddressDigit.toString();
			}
			config.devices.push(
				l,
			);
		}

		config.ignoreDevices = undefined;
	}
	if (config.renameDevices) {
		for (const i of (config.renameDevices as RenameDeviceRule[]).filter(Boolean)) {
			const r = {
				filter:
				{

				},

				exclude: false,
				newName: i.newName,

			} as DeviceConfig & { filter: DeviceFilterRule };
			if (i.name && i.name !== '') {
				r.filter.name = i.name;
				r.filter.filterType = 'name';
			} else if (i.address && i.address !== '') {
				r.filter.address = i.address;
				r.filter.filterType = 'address';
			}
			r.exclude = false;
			r.newName = i.newName;

			config.devices.push(
				r,
			);
		}
		config.renameDevices = undefined;
	}

	return config;
}

export function isKnown(value: unknown): boolean {
	return value !== undefined && value !== null && !Number.isNaN(value);
}

export function describeError(error: unknown): string {
	return error instanceof Error ? error.stack ?? error.message : String(error);
}

export function settled(promise: Promise<unknown>, timeout: number): Promise<void> {
	return new Promise((resolve) => {
		const timer = setTimeout(resolve, timeout);
		const finish = () => {
			clearTimeout(timer);
			resolve();
		};
		promise.then(finish, finish);
	});
}

export function toCelsius(temp: number): number {
	return ((temp - 32.0) * 5.0) / 9.0;
}
export function toFahrenheit(temp: number): number {
	return Math.round((temp * 9.0) / 5.0 + 32.0);
}

export function toLightLevel(level: number): number {
	return Math.max(level, MIN_LIGHT_LEVEL);
}

export function isType<K extends WithUUID<{new ():HB.Characteristic}>>(instance: HB.Characteristic, characteristic: K)
{
	return instance.UUID === characteristic.UUID || instance instanceof characteristic;
}

export function clone(logger: Logging, prefix: string): Logging & LoggerLike {

	const copy1 = { ...logger };
	copy1.prefix = copy1.prefix = prefix ?? logger.prototype;

	const copy = logger.info.bind(copy1) as Logging & LoggerLike;
	Object.assign(copy, logger);
	copy.prefix = prefix ?? logger.prefix;

	copy.isDebugEnabled = () => ISYPlatform.Instance.debugLoggingEnabled;

	copy.isErrorEnabled = () => true;

	copy.isWarnEnabled = () => true;

	copy.isFatalEnabled = () => true;

	copy.isTraceEnabled = () => true;

	// copy._log = logger._log.bind(copy);
	copy.debug = logger.debug.bind(copy);
	// copy.fatal = logger..bind(copy);
	copy.info = logger.info.bind(copy);
	copy.error = logger.error.bind(copy);
	copy.warn = logger.warn.bind(copy);

	copy.trace = (message: string, ...args: unknown[]) => {
		copy.log('trace' as LogLevel, message, ...args);
	};

	copy.fatal = (message: string, ...args: unknown[]) => {
		copy.log('fatal' as LogLevel, message, ...args);
	};

	return copy;

}

Promise.prototype.handleWith = async function <T extends CharacteristicValue>(callback: CharacteristicGetCallback | CharacteristicSetCallback): Promise<void> {
	return (this as Promise<T>).then((value) => {
		callback(null, value);
	}, (msg) => {
		callback(new Error(msg), msg);
	});
};
