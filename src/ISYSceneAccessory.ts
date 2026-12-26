import './utils';

import type { ISYScene } from 'isy-nodejs';
import { InsteonDimmableDevice, InsteonFanDevice, InsteonKeypadButtonDevice, InsteonRelayDevice } from 'isy-nodejs';

import type { Categories } from 'homebridge';
import type { PropertyValue } from './ISYAccessory';
import { ISYAccessory } from './ISYAccessory';
import type { ISYPlatform } from './ISYPlatform';
import { Characteristic, HAP, Service } from './plugin';
import { isKnown } from './utils';

export class ISYSceneAccessory extends ISYAccessory<ISYScene, Categories.LIGHTBULB> {
	public dimmable: boolean;
	public lights: InsteonRelayDevice[];

	constructor(scene: ISYScene, platform: ISYPlatform) {
		super(scene, platform);
		this.category = HAP.Categories.LIGHTBULB;

		this.dimmable = scene.isDimmable;
		this.lights = this.findLights();
		Object.values(scene.members)
			.filter((member) => member instanceof InsteonFanDevice)
			.forEach((fan) => fan.on('PropertyChanged', this.handlePropertyChange.bind(this)));

		// this.logger = function(msg) {log("Scene Accessory: " + scene.name + ": " + msg); };
	}

	get isOn(): boolean {
		const lights = this.knownLights;
		return lights.length > 0 && lights.every((light) => light.isOn);
	}

	get brightnessLevel(): number {
		const lights = this.knownLights;
		if (lights.length === 0) {
			return 0;
		}
		const levels = lights.map((light) => light instanceof InsteonDimmableDevice ? Number(light.brightnessLevel) || 0 : light.isOn ? 100 : 0);
		return Math.round(levels.reduce((total, level) => total + level, 0) / levels.length);
	}

	private get knownLights(): InsteonRelayDevice[] {
		return this.lights.filter((light) => isKnown(light.ST));
	}

	private findLights(): InsteonRelayDevice[] {
		const members = Object.values(this.device.members);
		const switchable = members
			.map((member) => member instanceof InsteonFanDevice ? member.light : member)
			.filter((member) => member instanceof InsteonRelayDevice);
		const lights = switchable.filter((member) => !(member instanceof InsteonKeypadButtonDevice));
		return lights.length > 0 ? lights : switchable;
	}

	// Handles the identify command
	public identify() {}
	// Handles request to set the current powerstate from homekit. Will ignore redundant commands.

	// Mirrors change in the state of the underlying isj-js device object.
	public handlePropertyChange(propertyName: string, value: PropertyValue, oldValue: PropertyValue, formattedValue: string) {

		this.primaryService.getCharacteristic(Characteristic.On).updateValue(this.isOn);
		if (this.dimmable) {
			this.primaryService.getCharacteristic(Characteristic.Brightness).updateValue(this.brightnessLevel);
		}
	}
	// Handles request to get the current on state

	// Returns the set of services supported by this object.
	public setupServices() {
		super.setupServices();

		if (this.dimmable) {
			this.primaryService = this.getOrAddService(Service.Lightbulb);
			this.primaryService.getCharacteristic(Characteristic.Brightness).onSet(this.bind((value) => this.device.updateBrightnessLevel(Number(value)))).onGet(() => this.brightnessLevel);

		} else {
			this.primaryService = this.getOrAddService(Service.Switch);
		}
		this.primaryService
			.getCharacteristic(Characteristic.On)
			.onGet(() => this.isOn).onSet(this.bind((value) => this.device.updateIsOn(Boolean(value))));

	}
}
