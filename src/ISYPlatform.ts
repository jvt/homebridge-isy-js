import { writeFile } from 'fs';
import type { API, APIEvent, DynamicPlatformPlugin, Logging, PlatformAccessory } from 'homebridge';
import type { ISYDevice, ISYNode } from 'isy-nodejs';
import { ELKAlarmPanelDevice, InsteonDimmableDevice, InsteonDoorWindowSensorDevice, InsteonFanDevice, InsteonKeypadDimmerDevice, InsteonLeakSensorDevice, InsteonLockDevice, InsteonMotionSensorDevice, InsteonOutletDevice, InsteonRelayDevice, InsteonSmokeSensorDevice, InsteonThermostatDevice, ISY } from 'isy-nodejs';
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
import { cleanConfig, clone, isMatch } from './utils';

export class ISYPlatform implements DynamicPlatformPlugin {

	public log: Logging;
	public config: PlatformConfig;
	public host: string;
	public username: string;
	public password: string;
	public elkEnabled: boolean;
	public debugLoggingEnabled: boolean;
	public homebridge: API;
	public static Instance: ISYPlatform;
	public accessories: PlatformAccessory[] = [];
	public accessoriesWrappers: Map<string, ISYAccessory<any, any>> = new Map<string, ISYAccessory<any, any>>();
	public accessoriesToRegister: PlatformAccessory[] = [];
	public accessoriesToConfigure: Map<string, PlatformAccessory> = new Map<string, PlatformAccessory>();
	public deviceConfigMap: Map<string, DeviceConfig[]> = new Map<string, DeviceConfig[]>();

	public isy: ISY;
	constructor(log: Logging, config: PlatformConfig, homebridge: API) {
		this.log = log;
		this.config = config;
		this.host = config.host;
		this.username = config.username;
		this.password = config.password;
		this.elkEnabled = config.elkEnabled ?? false;
		this.debugLoggingEnabled = config.debugLoggingEnabled ?? false;
		this.config = cleanConfig(config);
		writeFile(`${homebridge.user.storagePath()}/effectiveConfig.json`, JSON.stringify(this.config, null, '\t'), null, () => this.log('platform config saved to :', `${homebridge.user.storagePath()}/effectiveConfig.json`));
		this.homebridge = homebridge;
		ISYPlatform.Instance = this;
		config.address = this.host;
		config.displayNameFormat = config.deviceNaming?.format;
		const isylog = clone(log, 'isy-nodejs');

		this.isy = new ISY(config, isylog, homebridge.user.storagePath());
		const p = this.createAccessories();

		homebridge.on('didFinishLaunching' as APIEvent.DID_FINISH_LAUNCHING, async () => {
			this.log('Homebridge Launched');
			await p;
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
			this.log(`Orphan Accessories: ${this.accessoriesToConfigure.size}`);

			/*if (this.accessoriesToConfigure.size > 0) {
				this.log('Removing Platform Accessories');
				this.homebridge.unregisterPlatformAccessories(PluginName, PlatformName, Array.from(this.accessoriesToConfigure.values()));
				this.accessoriesToConfigure.clear();
			}*/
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
					for (const removeText of this.config.deviceNaming.remove) {
						device.displayName = device.displayName.replace(removeText, '');
					}
				}
				if (this.config.deviceNaming.replace) {
					for (const replaceRule of this.config.deviceNaming.replace) {
						device.displayName = device.displayName.replace(replaceRule.replace, replaceRule.with);

					}
				}
			}
		}
	}

	public getGarageEntry(address: string) {
		const garageDoorList = this.config.garageDoors;
		if (garageDoorList !== undefined) {
			for (let index = 0; index < garageDoorList.length; index++) {
				const garageEntry = garageDoorList[index];
				if (garageEntry.address === address) {
					return garageEntry;
				}
			}
		}
		return null;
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
		await this.isy.initialize(() => true).then(() => {
			const results: Array<ISYAccessory<any, any>> = [];
			this.log(`Accessories to configure: ${this.accessoriesToConfigure.size}`);
			const deviceList = this.isy.deviceList;
			this.log.info(`ISY has ${deviceList.size} devices and ${this.isy.sceneList.size} scenes`);
			for (const device of deviceList.values()) {
				const configs = [];
				for (const config of this.config.devices ?? []) {
					if (isMatch(device, config.filter)) {
						configs.push(config);
				/* 		this.log.debug('Config', JSON.stringify(config, null, '\t'),
							'added for device', `${device.name}(${device.displayName})`); */
					}
				}
				this.deviceConfigMap.set(device.address, configs);
			}
			for (const device of this.isy.sceneList.values()) {
				const configs = [];
				for (const config of this.config.devices ?? []) {
					if (isMatch(device, config.filter)) {
						configs.push(config);
					/* 	this.log.debug('Config', JSON.stringify(config, null, '\t'),
							'added for scene', device.name + '(' + device.displayName + ')'); */
					}
				}
				this.deviceConfigMap.set(device.address, configs);
			}
			for (const device of deviceList.values()) {
				let homeKitDevice: ISYAccessory<any, any> | null;

				const garageInfo = this.getGarageEntry(device.address);
				if (!this.shouldIgnore(device) && !device.hidden) {

					if (results.length >= 100) {
						this.log.warn('Skipping any further devices as 100 limit has been reached');
						break;
					}

					this.rename(device);
					if (!device.address.endsWith('1')) {
						continue;
					}
					if (garageInfo !== null) {
						let relayAddress = device.address.substr(0, device.address.length - 1);
						relayAddress += `2`;
						const relayDevice = this.isy.getDevice(relayAddress);
						homeKitDevice = new ISYGarageDoorAccessory(device as InsteonRelayDevice, relayDevice as InsteonRelayDevice, garageInfo.name, garageInfo.timeToOpen, garageInfo.alternate, this);
					} else {
						homeKitDevice = this.createAccessory(device);
					}

					if (homeKitDevice !== null) {
						results.push(homeKitDevice);
						// if (homeKitDevice instanceof ISYKeypadDimmerAccessory) {
							// results.push(new ISYDimmableAccessory(device as InsteonDimmableDevice, this));
					// 	} Double device load not needed

						// Make sure the device is address to the global map
						// deviceMap[device.address] = homeKitDevice;

						// results.set(id,homeKitDevice);

					} else {
						this.log.warn(`Device ${device.displayName} is not supported yet.`);
					}
				}
			}
			for (const scene of this.isy.sceneList.values()) {
				if (!this.shouldIgnore(scene)) {
					results.push(new ISYSceneAccessory(scene, this));
				}
			}

			if (this.isy.elkEnabled && this.isy.getElkAlarmPanel()) {
				// if (results.size >= 100) {
				// this.logger('Skipping adding Elk Alarm panel as device count already at maximum');
				// }

				const panelDevice = this.isy.getElkAlarmPanel();
				panelDevice.name = this.renameDeviceIfNeeded(panelDevice);
				const panelDeviceHK = new ISYElkAlarmPanelAccessory(panelDevice, this);
				// deviceMap[panelDevice.address] = panelDeviceHK;
				results.push(panelDeviceHK);

			}
			this.log.info(`Filtered device list has: ${results.length} devices`);
			for (const homeKitDevice of results) {

				this.accessoriesWrappers.set(homeKitDevice.UUID, homeKitDevice);
				const s = this.accessoriesToConfigure.get(homeKitDevice.UUID);
				if (s !== null && s !== undefined) {
					// this.log("Configuring linked accessory");
					homeKitDevice.configure(s);
					this.accessoriesToConfigure.delete(homeKitDevice.UUID);
				} else {
					homeKitDevice.configure();
					this.accessories.push(homeKitDevice.platformAccessory);
					// this.homebridge.registerPlatformAccessories(pluginName, platformName, [homeKitDevice.platformAccessory]);

					this.accessoriesToRegister.push(homeKitDevice.platformAccessory);
				}

			}

		});
	}

	public createAccessory(device: ISYDevice<any>): ISYAccessory<any, any> | null {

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
