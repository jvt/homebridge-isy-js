"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ISYSceneAccessory = void 0;
require("./utils");
const isy_nodejs_1 = require("isy-nodejs");
const ISYAccessory_1 = require("./ISYAccessory");
const plugin_1 = require("./plugin");
const utils_1 = require("./utils");
class ISYSceneAccessory extends ISYAccessory_1.ISYAccessory {
    constructor(scene, platform) {
        super(scene, platform);
        this.category = 5 /* LIGHTBULB */;
        this.dimmable = scene.isDimmable;
        this.lights = this.findLights();
        Object.values(scene.members)
            .filter((member) => member instanceof isy_nodejs_1.InsteonFanDevice)
            .forEach((fan) => fan.on('PropertyChanged', this.handlePropertyChange.bind(this)));
        // this.logger = function(msg) {log("Scene Accessory: " + scene.name + ": " + msg); };
    }
    get isOn() {
        return this.lights.length > 0 && this.lights.every((light) => light.isOn);
    }
    get brightnessLevel() {
        if (this.lights.length === 0) {
            return 0;
        }
        const levels = this.lights.map((light) => light instanceof isy_nodejs_1.InsteonDimmableDevice ? Number(light.brightnessLevel) || 0 : light.isOn ? 100 : 0);
        return Math.round(levels.reduce((total, level) => total + level, 0) / levels.length);
    }
    findLights() {
        const members = Object.values(this.device.members);
        const switchable = members
            .map((member) => member instanceof isy_nodejs_1.InsteonFanDevice ? member.light : member)
            .filter((member) => member instanceof isy_nodejs_1.InsteonRelayDevice);
        const lights = switchable.filter((member) => !(member instanceof isy_nodejs_1.InsteonKeypadButtonDevice));
        return lights.length > 0 ? lights : switchable;
    }
    // Handles the identify command
    identify() {
        const that = this;
    }
    // Handles request to set the current powerstate from homekit. Will ignore redundant commands.
    // Mirrors change in the state of the underlying isj-js device object.
    handlePropertyChange(propertyName, value, oldValue, formattedValue) {
        this.primaryService.getCharacteristic(plugin_1.Characteristic.On).updateValue(this.isOn);
        if (this.dimmable) {
            this.primaryService.getCharacteristic(plugin_1.Characteristic.Brightness).updateValue(this.brightnessLevel);
        }
    }
    // Handles request to get the current on state
    // Returns the set of services supported by this object.
    setupServices() {
        super.setupServices();
        if (this.dimmable) {
            this.primaryService = this.platformAccessory.getOrAddService(plugin_1.Service.Lightbulb);
            utils_1.onSet(this.primaryService.getCharacteristic(plugin_1.Characteristic.Brightness), this.bind(this.device.updateBrightnessLevel)).onGet(() => this.brightnessLevel);
        }
        else {
            this.primaryService = this.platformAccessory.getOrAddService(plugin_1.Service.Switch);
        }
        this.primaryService
            .getCharacteristic(plugin_1.Characteristic.On)
            .onGet(() => this.isOn).onSet(this.bind(this.device.updateIsOn));
    }
}
exports.ISYSceneAccessory = ISYSceneAccessory;
//# sourceMappingURL=ISYSceneAccessory.js.map