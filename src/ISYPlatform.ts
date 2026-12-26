import { writeFile } from 'fs';
import { APIEvent } from 'homebridge';
import type { API, Categories, DynamicPlatformPlugin, Logging, PlatformAccessory } from 'homebridge';
import type { Family, ISYDevice, ISYNode } from 'isy-nodejs';
import { ELKAlarmPanelDevice, InsteonDimmableDevice, InsteonDoorWindowSensorDevice, InsteonFanDevice, InsteonKeypadDimmerDevice, InsteonLeakSensorDevice, InsteonLockDevice, InsteonMotionSensorDevice, InsteonOutletDevice, InsteonRelayDevice, InsteonSmokeSensorDevice, InsteonThermostatDevice, ISY, VariableType } from 'isy-nodejs';
import type { DeviceConfig, PlatformConfig } from '../typings/config';
import type { ISYAccessory } from './ISYAccessory';
import { ISYDimmableAccessory } from './ISYDimmableAccessory';
import { ISYDoorWindowSensorAccessory } from './ISYDoorWindowSensorAccessory';
import { ISYElkAlarmPanelAccessory } from './ISYElkAlarmPanelAccessory';
import { ISYFanAccessory } from './ISYFanAccessory';
import { ISYGarageDoorAccessory } from './ISYGarageDoorAccessory';
import { ISYKeypadDimmerAccessory } from './ISYKeypadDimmerAccessory';
import { ISYLeakSensorAccessory } from './ISYLeakSensorAccessory';
import { ISYLockAccessory } from './ISYLockAccessory';
import { ISYMotionSensorAccessory } from './ISYMotionSensorAccessory';
import { ISYOutletAccessory } from './ISYOutletAccessory';
import { ISYRelayAccessory } from './ISYRelayAccessory';
import { ISYSceneAccessory } from './ISYSceneAccessory';
import { ISYSmokeSensorAccessory } from './ISYSmokeSensorAccessory';
import { ISYThermostatAccessory } from './ISYThermostatAccessory';
import { PlatformName, PluginName } from './plugin';
import './utils';
import { cleanConfig, clone, describeError, isKnown, isMatch } from './utils';

type AnyAccessory = ISYAccessory<ISYNode, Categories>;

const DEFAULT_COMMAND_TIMEOUT = 10000;
const MAX_COMMAND_TIMEOUT = 60000;
const RELAY_NODE_DEF = 'RelayLampSwitch';
const MAX_ACCESSORIES = 149;

export class ISYPlatform implements DynamicPlatformPlugin {

	public log: Logging;
	public config: PlatformConfig;
	public host: string;
	public username: string;
	public password: string;
	public elkEnabled: boolean;
	public debugLoggingEnabled: boolean;
	public commandTimeout: number;
	public homebridge: API;
	public static Instance: ISYPlatform;
	public accessories: PlatformAccessory[] = [];
	public accessoriesWrappers: Map<string, AnyAccessory> = new Map<string, AnyAccessory>();
	public accessoriesToRegister: PlatformAccessory[] = [];
	public accessoriesToConfigure: Map<string, PlatformAccessory> = new Map<string, PlatformAccessory>();
	public deviceConfigMap: Map<string, DeviceConfig[]> = new Map<string, DeviceConfig[]>();
	private failedAddresses: Set<string> = new Set<string>();
	private nodesLoaded = false;

	public isy: ISY;
	constructor(log: Logging, config: PlatformConfig, homebridge: API) {
		this.log = log;
		this.config = config;
		this.host = config.host;
		this.username = config.username;
		this.password = config.password;
		this.elkEnabled = config.elkEnabled ?? false;
		this.debugLoggingEnabled = config.debugLoggingEnabled ?? false;
		this.commandTimeout = this.readCommandTimeout(config.commandTimeout);
		this.config = cleanConfig(config);
		writeFile(`${homebridge.user.storagePath()}/effectiveConfig.json`, JSON.stringify(this.config, null, '\t'), null, () => this.log('platform config saved to :', `${homebridge.user.storagePath()}/effectiveConfig.json`));
		this.homebridge = homebridge;
		ISYPlatform.Instance = this;
		config.address = this.host;
		config.displayNameFormat = config.deviceNaming?.format;
		const isylog = clone(log, 'isy-nodejs');

		this.isy = new ISY(config, isylog, homebridge.user.storagePath());
		this.ignoreMissingVariables();
		this.watchNodeLoading();
		this.keepFolderOutOfSpokenName();
		const p = this.createAccessories().then(() => true, (error) => {
			this.log.error('Could not load the ISY devices:', describeError(error));
			return false;
		});

		homebridge.on(APIEvent.DID_FINISH_LAUNCHING, async () => {
			this.log('Homebridge Launched');
			const loaded = await p;
			this.log('ISY API Initialized');
			this.log('Homebridge API Version', this.homebridge.version);
			this.log('Homebridge Server Version', this.homebridge.serverVersion);
			this.log('ISY Host Address', this.host);
			this.log('ISY Model', this.isy.model);
			this.log('ISY Firmware Version', this.isy.serverVersion);
			this.log(`Total Accessories: ${this.accessories.length}`);
			this.log(`Total Accessories Identified: ${this.accessoriesWrappers.size}`);
			this.log(`Accessories to Register: ${this.accessoriesToRegister.length}`);

			if (this.accessoriesToRegister.length > 0) {
				this.log('Registering Platform Accessories');
				this.homebridge.registerPlatformAccessories(
					PluginName, PlatformName, this.accessoriesToRegister);
				this.accessoriesToRegister = [];
			}
			if (loaded && this.nodesLoaded) {
				this.removeStaleAccessories();
			}
			this.homebridge.updatePlatformAccessories(this.accessories);

		});

	}

	// Checks the device against the configuration to see if it should be ignored.
	// TODO: allow multiple rules...
	public shouldIgnore(device: ISYNode) {
		const configs = this.deviceConfigMap.get(device.address) ?? [];
		if (this.config.deviceDefaults?.exclude) {
			const include = configs.find((q: DeviceConfig, r: number, z: DeviceConfig[]) => {
				return isMatch(device, q.filter) && !q.exclude;
			});
			if (include) {
				this.log(`Device: ${device.displayName}`, ' will be included due to rule: ', JSON.stringify(include));
				return false;
			}
			return true;
		} else {
			const ignore = configs.find((p, q, r) => p.exclude);
			if (ignore) {
				const include = configs.find((q: DeviceConfig, r: number, z: DeviceConfig[]) => {
					return isMatch(device, q.filter) && !q.exclude;
				});
				if (include) {
					this.log(`Device: ${device.displayName} would have been ignored due to rule: `, JSON.stringify(ignore), 'but will be included due to rule: ', JSON.stringify(include));
					return false;
				}
				this.log(`Device: ${device.displayName} will be ignored due to rule: `, JSON.stringify(ignore));
				return true;
			}
			return false;
		}
	}

	public rename(device: ISYNode) {
		const configs = this.deviceConfigMap.get(device.address) ?? [];

		const renameRule = configs.find((p, q, r) => p.newName);
		if (renameRule?.newName) {
			device.displayName = renameRule.newName;
			this.log(`Device: ${device.displayName} was renamed due to rule: `, JSON.stringify(renameRule));
			return;
		} else {
			if (this.config.deviceNaming) {
				if (this.config.deviceNaming.remove) {
					for (const removeText of this.config.deviceNaming.remove.filter(Boolean)) {
						device.displayName = device.displayName.replace(removeText, '');
					}
				}
				if (this.config.deviceNaming.replace) {
					for (const replaceRule of this.config.deviceNaming.replace.filter((rule) => rule?.replace)) {
						device.displayName = device.displayName.replace(replaceRule.replace, replaceRule.with ?? '');

					}
				}
			}
		}
	}

	public getGarageEntry(address: string) {
		return this.config.garageDoors?.find((garageEntry) => garageEntry?.address === address) ?? null;
	}
	public renameDeviceIfNeeded(device: ISYNode) {
		const deviceAddress = device.address;
		const deviceName = device.name;
		// if (this.config.renameDevices === undefined) {
		// return deviceName;
		// }
		if (this.config.transformNames !== undefined) {
			if (this.config.transformNames.remove !== undefined) {
				for (const removeText of this.config.transformNames.remove) {
					deviceName.replace(removeText, '');

				}
			}
			if (this.config.transformNames.replace !== undefined) {
				for (const replaceRule of this.config.transformNames.replace) {
					deviceName.replace(replaceRule.replace, replaceRule.with);

				}
			}
		}
		if (this.config.renameDevices !== undefined) {
			for (const rule of this.config.renameDevices) {
				if (rule.name !== undefined && rule.name !== '') {
					if (deviceName.indexOf(rule.name) === -1) {
						continue;
					}
				}
				if (rule.address !== undefined && rule.address !== '') {
					if (deviceAddress !== rule.address) {
						continue;
					}
				}
				if (rule.newName === undefined) {
					this.log.info(`Rule to rename device is present but no new name specified. Impacting device: ${deviceName}`);
					return deviceName;
				} else {
					this.log.info(`Renaming device: ${deviceName}[${deviceAddress}] to [${rule.newName}] because of rule [${rule.name}] [${rule.newName}] [${rule.address}]`);
					return rule.newName;
				}
			}
		}
		return deviceName;
	}

public configureAccessory(accessory: PlatformAccessory) {
		const i = this.accessoriesWrappers.get(accessory.UUID);
		if (i) {
			this.log('Accessory Wrapper Exists');
			i.configure(accessory);
		} else {
			this.accessoriesToConfigure.set(accessory.UUID, accessory);
		}
		this.accessories.push(accessory);

		return true;
	}

	// Calls the isy-nodejs library, retrieves the list of devices, and maps them to appropriate ISYXXXXAccessory devices.
	public async createAccessories() {
		await this.isy.initialize(() => true);
		const results: AnyAccessory[] = [];
		const leftOut: string[] = [];
		const hasRoomFor = (name: string) => {
			if (results.length < MAX_ACCESSORIES) {
				return true;
			}
			leftOut.push(name);
			return false;
		};
		this.log(`Accessories to configure: ${this.accessoriesToConfigure.size}`);
		const deviceList = this.isy.deviceList;
		this.log.info(`ISY has ${deviceList.size} devices and ${this.isy.sceneList.size} scenes`);
		for (const device of [...deviceList.values(), ...this.isy.sceneList.values()]) {
			this.skipOnError(device, () => {
				this.deviceConfigMap.set(device.address, (this.config.devices ?? []).filter((config) => isMatch(device, config.filter)));
			});
		}
		for (const device of deviceList.values()) {
			this.skipOnError(device, () => {
				if (this.shouldIgnore(device) || device.hidden) {
					return;
				}
				this.rename(device);
				if (!device.address.endsWith('1') && !this.switchesOwnLoad(device)) {
					return;
				}
				if (!hasRoomFor(device.displayName)) {
					return;
				}
				const homeKitDevice = this.createGarageDoor(device) ?? this.createAccessory(device);
				if (homeKitDevice) {
					results.push(homeKitDevice);
				} else {
					this.log.warn(`Device ${device.displayName} is not supported yet.`);
				}
			});
		}
		for (const scene of this.isy.sceneList.values()) {
			this.skipOnError(scene, () => {
				if (!this.shouldIgnore(scene) && hasRoomFor(scene.displayName)) {
					results.push(new ISYSceneAccessory(scene, this));
				}
			});
		}
		this.skipOnError({ name: 'Elk alarm panel' }, () => {
			if (this.isy.elkEnabled && this.isy.getElkAlarmPanel() && hasRoomFor('Elk alarm panel')) {
				const panelDevice = this.isy.getElkAlarmPanel();
				panelDevice.name = this.renameDeviceIfNeeded(panelDevice);
				results.push(new ISYElkAlarmPanelAccessory(panelDevice, this));
			}
		});
		if (leftOut.length > 0) {
			this.log.warn(`HomeKit allows ${MAX_ACCESSORIES} accessories on one bridge. Hide some devices or scenes to add these ${leftOut.length}: ${leftOut.join(', ')}`);
		}
		this.log.info(`Filtered device list has: ${results.length} devices`);
		for (const homeKitDevice of results) {
			this.skipOnError({ name: homeKitDevice.displayName, address: homeKitDevice.address }, () => {
				const cached = this.accessoriesToConfigure.get(homeKitDevice.UUID);
				homeKitDevice.configure(cached);
				this.accessoriesWrappers.set(homeKitDevice.UUID, homeKitDevice);
				if (cached) {
					this.accessoriesToConfigure.delete(homeKitDevice.UUID);
				} else {
					this.accessories.push(homeKitDevice.platformAccessory);
					this.accessoriesToRegister.push(homeKitDevice.platformAccessory);
				}
			});
		}
	}

	private removeStaleAccessories() {
		const stale = [...this.accessoriesToConfigure.values()].filter((accessory) => !this.failedAddresses.has(accessory.context.address));
		if (stale.length === 0) {
			return;
		}
		this.log.info(`Removing ${stale.length} accessories that are no longer on the ISY or are excluded: ${stale.map((accessory) => accessory.displayName).join(', ')}`);
		this.homebridge.unregisterPlatformAccessories(PluginName, PlatformName, stale);
		this.accessories = this.accessories.filter((accessory) => !stale.includes(accessory));
		stale.forEach((accessory) => this.accessoriesToConfigure.delete(accessory.UUID));
	}

	private readCommandTimeout(value: unknown): number {
		if (typeof value === 'number' && value > 0 && value <= MAX_COMMAND_TIMEOUT) {
			return value;
		}
		if (isKnown(value)) {
			this.log.warn(`Ignoring commandTimeout ${JSON.stringify(value)} because it is not a number from 1 to ${MAX_COMMAND_TIMEOUT}. Using ${DEFAULT_COMMAND_TIMEOUT} ms.`);
		}
		return DEFAULT_COMMAND_TIMEOUT;
	}

	// isy-nodejs logs a failed or partial load and carries on, which would look like every device had been removed.
	private watchNodeLoading() {
		let failed = false;
		const loadDevices = this.isy.loadDevices.bind(this.isy);
		this.isy.loadDevices = (nodes) => loadDevices(nodes).catch((error) => {
			failed = true;
			throw error;
		});
		const loadScenes = this.isy.loadScenes.bind(this.isy);
		this.isy.loadScenes = (nodes) => loadScenes(nodes).catch((error) => {
			failed = true;
			throw error;
		});
		const loadNodes = this.isy.loadNodes.bind(this.isy);
		this.isy.loadNodes = async () => {
			await loadNodes();
			this.nodesLoaded = !failed;
		};
	}

	private ignoreMissingVariables() {
		const loadVariables = this.isy.loadVariables.bind(this.isy);
		this.isy.loadVariables = (type) => loadVariables(type).catch(() => this.log.info(`Could not load ${VariableType[type]} variables from the ISY. The plugin does not use them.`));
	}

	// isy-nodejs uses the folder as the spoken name when a device's notes have no spoken value.
	private keepFolderOutOfSpokenName() {
		const callISY = this.isy.callISY.bind(this.isy);
		this.isy.callISY = async (url) => {
			const response = await callISY(url);
			if (isKnown(response?.NodeProperties)) {
				const notes = response.NodeProperties;
				response.NodeProperties = { ...notes, spoken: String(notes.spoken ?? '').trim() };
			}
			return response;
		};
	}

	private switchesOwnLoad(device: ISYDevice<Family>): boolean {
		return device instanceof InsteonRelayDevice && (device.nodeDefId?.startsWith(RELAY_NODE_DEF) ?? false);
	}

	private skipOnError({ name, address }: { name: string; address?: string }, setUp: () => void) {
		try {
			setUp();
		} catch (error) {
			if (address) {
				this.failedAddresses.add(address);
			}
			this.log.error(`Skipping ${name} because it could not be set up:`, describeError(error));
		}
	}

	private createGarageDoor(device: ISYDevice<Family>): ISYGarageDoorAccessory | null {
		const garageInfo = this.getGarageEntry(device.address);
		if (!garageInfo) {
			return null;
		}
		const relayDevice = this.isy.getDevice(`${device.address.slice(0, -1)}2`);
		return new ISYGarageDoorAccessory(device, relayDevice, garageInfo.name, garageInfo.timeToOpen, garageInfo.alternate, this);
	}

	public createAccessory(device: ISYDevice<Family>): AnyAccessory | null {

		if (device instanceof InsteonKeypadDimmerDevice) {
			return new ISYKeypadDimmerAccessory(device, this);
		} else if (device instanceof InsteonDimmableDevice) {
			return new ISYDimmableAccessory(device, this);
		} else if (device instanceof InsteonRelayDevice) {
			return new ISYRelayAccessory(device, this);
		} else if (device instanceof InsteonLockDevice) {
			return new ISYLockAccessory(device, this);
		} else if (device instanceof InsteonOutletDevice) {
			return new ISYOutletAccessory(device, this);
		} else if (device instanceof InsteonLeakSensorDevice) {
			return new ISYLeakSensorAccessory(device, this);
		} else if (device instanceof InsteonSmokeSensorDevice) {
			return new ISYSmokeSensorAccessory(device, this);
		} else if (device instanceof InsteonFanDevice) {
			return new ISYFanAccessory(device, this);
		} else if (device instanceof InsteonDoorWindowSensorDevice) {
			return new ISYDoorWindowSensorAccessory(device, this);
		} else if (device instanceof ELKAlarmPanelDevice) {
			return new ISYElkAlarmPanelAccessory(device, this);
		} else if (device instanceof InsteonMotionSensorDevice) {
			return new ISYMotionSensorAccessory(device, this);
		} else if (device instanceof InsteonThermostatDevice) {
			return new ISYThermostatAccessory(device, this);
		}

		return null;
	}
}
