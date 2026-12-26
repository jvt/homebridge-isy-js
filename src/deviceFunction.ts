import type { ISYNode } from 'isy-nodejs';
import type { DeviceFilterRule } from '../typings/config';
import { ISYPlatform } from './ISYPlatform';

type DeviceFunction = (device: ISYNode) => unknown;

const compiled = new WeakMap<DeviceFilterRule, DeviceFunction>();

function compile(source: string): DeviceFunction {
	try {
		return new Function('device', `return (${source.trim().replace(/;+$/, '')}\n);`) as DeviceFunction;
	} catch {
		return new Function('device', source) as DeviceFunction;
	}
}

function guard(source: string): DeviceFunction {
	let warned = false;
	const warn = (problem: string, error: unknown) => {
		if (!warned) {
			warned = true;
			ISYPlatform.Instance.log.warn(`The custom function ${JSON.stringify(source)} ${problem}: ${error}`);
		}
	};
	let run: DeviceFunction;
	try {
		run = compile(source);
	} catch (error) {
		warn('is not valid JavaScript, so its rule matches no devices', error);
		return () => false;
	}
	return (device) => {
		try {
			return run(device);
		} catch (error) {
			warn(`failed for ${device.name}. Its rule does not match any device it fails for`, error);
			return false;
		}
	};
}

export function matchesFunction(device: ISYNode, filter: DeviceFilterRule, source: string): boolean {
	const run = compiled.get(filter) ?? guard(source);
	compiled.set(filter, run);
	return Boolean(run(device));
}
