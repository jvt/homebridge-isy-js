import './utils';

import { InsteonDimmableDevice, InsteonFanDevice, InsteonKeypadButtonDevice, InsteonRelayDevice, ISYScene } from 'isy-nodejs';

import { Categories } from 'homebridge';
import { ISYAccessory } from './ISYAccessory';
import { Characteristic, Service } from './plugin';
import { onSet } from './utils';

export class ISYSceneAccessory extends ISYAccessory<ISYScene, Categories.LIGHTBULB> {
	public dimmable: boolean;
	public lights: InsteonRelayDevice[];

	constructor(scene: ISYScene, platform) {
		super(scene, platform);
		this.category = Categories.LIGHTBULB;

		this.dimmable = scene.isDimmable;
		this.lights = this.findLights();
		Object.values(scene.members)
			.filter((member) => member instanceof InsteonFanDevice)
			.forEach((fan) => fan.on('PropertyChanged', this.handlePropertyChange.bind(this)));

		// this.logger = function(msg) {log("Scene Accessory: " + scene.name + ": " + msg); };
	}

	get isOn(): boolean {
		return this.lights.length > 0 && this.lights.every((light) => light.isOn);
	}

	get brightnessLevel(): number {
		if (this.lights.length === 0) {
			return 0;
		}
		const levels = this.lights.map((light) => light instanceof InsteonDimmableDevice ? Number(light.brightnessLevel) || 0 : light.isOn ? 100 : 0);
		return Math.round(levels.reduce((total, level) => total + level, 0) / levels.length);
	}

	private findLights(): InsteonRelayDevice[] {
		const members: any[] = Object.values(this.device.members);
		const switchable = members
			.map((member) => member instanceof InsteonFanDevice ? member.light : member)
			.filter((member) => member instanceof InsteonRelayDevice);
		const lights = switchable.filter((member) => !(member instanceof InsteonKeypadButtonDevice));
		return lights.length > 0 ? lights : switchable;
	}

	// Handles the identify command
	public identify() {
		const that = this;
	}
	// Handles request to set the current powerstate from homekit. Will ignore redundant commands.

	// Mirrors change in the state of the underlying isj-js device object.
	public handlePropertyChange(propertyName: string, value: any, oldValue: any, formattedValue: string) {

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
			this.primaryService = this.platformAccessory.getOrAddService(Service.Lightbulb);
			onSet(this.primaryService.getCharacteristic(Characteristic.Brightness), this.bind(this.device.updateBrightnessLevel)).onGet(() => this.brightnessLevel);

		} else {
			this.primaryService = this.platformAccessory.getOrAddService(Service.Switch);
		}
		this.primaryService
			.getCharacteristic(Characteristic.On)
			.onGet(() => this.isOn).onSet(this.bind(this.device.updateIsOn));

	}
}
