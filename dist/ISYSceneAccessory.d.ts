import './utils';
import { InsteonRelayDevice, ISYScene } from 'isy-nodejs';
import { Categories } from 'homebridge';
import { ISYAccessory } from './ISYAccessory';
export declare class ISYSceneAccessory extends ISYAccessory<ISYScene, Categories.LIGHTBULB> {
    dimmable: boolean;
    lights: InsteonRelayDevice[];
    constructor(scene: ISYScene, platform: any);
    get isOn(): boolean;
    get brightnessLevel(): number;
    private findLights;
    identify(): void;
    handlePropertyChange(propertyName: string, value: any, oldValue: any, formattedValue: string): void;
    setupServices(): void;
}
//# sourceMappingURL=ISYSceneAccessory.d.ts.map