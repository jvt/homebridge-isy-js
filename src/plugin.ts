
import type { API, Characteristic as C, HAP as HAPType, PlatformAccessory as PA, Service as S, User as U } from 'homebridge';
import { ISYPlatform } from './ISYPlatform';
import './utils';

export const PluginName = 'homebridge-isy-plus';
export const PlatformName = 'ISY';

export let PlatformAccessory: typeof PA;
export let Service: typeof S;
export let Characteristic: typeof C;
export let User: typeof U;
export let HAP: HAPType;
export let generate: HAPType['uuid']['generate'];

export default (homebridge: API) => {

	PlatformAccessory = homebridge.platformAccessory;
	Service = homebridge.hap.Service;
	Characteristic = homebridge.hap.Characteristic;
	User = homebridge.user;
	HAP = homebridge.hap;
	generate = homebridge.hap.uuid.generate;

	homebridge.registerPlatform(PluginName, PlatformName, ISYPlatform);
};
