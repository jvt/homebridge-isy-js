import type { Family } from 'isy-nodejs';

export interface IgnoreDeviceRule {
	nameContains?: string;
	lastAddressDigit?: string|number;
	address?: string;
	typeCode?: string;
	family?: string|number|Family;
	nodeDef?: string;
	folder?: string;
}

export interface DeviceFilterRule {
	name?: string;
	lastAddressDigit?: string;
	address?: string;
	typeCode?: string;
	family?: Family | keyof typeof Family;
	nodeDef?: string;
	folder?: string;
	function?: string;
	filterType?: 'name' | 'lastAddressDigit' | 'address' | 'typeCode' | 'family' | 'nodeDef' | 'folder' | 'function';
}


export interface RenameDeviceRule {
	name?: string;
	address?: string;
	newName: string;
}

export interface DeviceConfig extends DeviceConfigDetail
{
	filter?: DeviceFilterRule

}

export interface DeviceConfigDetail
{
	triggers?: DevicePropertyTrigger[];
	mapping?: DeviceServiceMapping;
	exclude: boolean;
	newName?: string;
}

export interface DeviceServiceMapping
{
	service: string;
	properties: PropertyCharacteristicMapping[];
}


export interface PropertyCharacteristicMapping
{
	property: string;
	characteristic: string;
}

export interface DevicePropertyTrigger
{
	property: string;
	value: string;
	target:
	{
		name: string;
		address: string;
		command: string;
	}
}

export interface DeviceNameRules
{
	format: string;
	remove?: string[],
	replace?:
	{
		replace: string,
		with: string;
	}[]
}

export interface PlatformConfig {
	platform: string;
	name: string;
	host: string;
	username: string;
	password: string;
	useHttps: boolean;
	elkEnabled: boolean;
	debugLoggingEnabled: boolean;
	commandTimeout?: number;
	deviceDefaults?: DeviceConfig;
	deviceNaming?: DeviceNameRules;

	devices?: DeviceConfig[];

	garageDoors?: GarageDoorConfig[];
	includeAllScenes?: boolean;
	includedScenes?: string[];
	ignoreDevices?: IgnoreDeviceRule[];
	renameDevices?: RenameDeviceRule[];
	transformNames?: Omit<DeviceNameRules, 'format'>;
	address?: string;
	displayNameFormat?: string;
}

export interface GarageDoorConfig {
	address: string;
	name: string;
	timeToOpen: number;
	alternate?: boolean;
}