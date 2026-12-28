# Change Log

## 0.8.0 (12-27-2026)

### Upgrading

- Devices and scenes you have hidden, or deleted from the ISY, are now removed from Home when Homebridge starts and reaches the ISY. Their rooms and automations go with them, and if you bring one back later, Home treats it as new.
- The plugin now adds up to 149 accessories, the most HomeKit allows on one bridge, instead of 100 devices. If you have more than 100 devices, the rest now appear in Home.
- Scenes and the Elk panel now count towards the limit, and devices are added first. If your devices and scenes together pass 149, the ones past the limit are removed from Home, along with their rooms and automations. Hide the ones you don't need before upgrading. The log names the ones left out.

### Thermostat fixes

- Changing the temperature from Home in Heat or Cool mode now reaches the thermostat.
- Setpoint and mode changes made on the ISY now update the target temperature in Home.
- The ISY's program modes show as the mode they run in, for example Program Heat as Heat. Fan Only shows as Off.

### Other fixes

- Identify now beeps switches, dimmers and keypads.
- Turning on a fan at a set speed no longer sends both commands at once, so they can't arrive in the wrong order. Fan commands now follow the command timeout setting.
- A motion sensor status change no longer adds a stray "Active" value to the accessory's information.

### Removed

- The `mapping`, `triggers` and `nodeServer` settings, which never did anything. A config that still has them keeps working.

## 0.7.0 (12-26-2026)

### Upgrading

- Accessory names can change. Devices with ISY notes but no Spoken value now use their own name, for example "Den Kitchen Island Light" instead of "Den Kitchen".
- The bottom half of a dual on/off outlet appears as a new accessory.

### New

- Device rules can use a custom JavaScript function to choose which devices and scenes they match, for example `device.spokenName` to show only devices with a Spoken value in their ISY notes. Choose "Custom Function" in the settings form, or set `filterType` to `function` in the config. Only use code you trust, because it runs with the same access as Homebridge.
- Node 26 support.
- Garage doors have their own section in the settings form.

### Settings form fixes

- Filter value fields now show in the current Homebridge UI.
- Saving the form unchanged no longer hides every device. The default is now "Exposed by Default".
- Saving the form no longer deletes the garage door settings.

### Other fixes

- The bottom half of a dual on/off outlet is now added.
- Outlets no longer throw an error each time their state changes.
- Arming or disarming an Elk alarm panel from HomeKit no longer waits until it times out.
- Motion Sensor II light levels are no longer sent as a temperature.
- The plugin starts on an ISY with no variables.

## 0.6.1 (12-26-2026)

### New

- The command timeout is now a setting, "Command Timeout (ms)" in the Homebridge UI or `commandTimeout` in the config. It is how long a command to a light, switch, outlet or scene waits for the previous one to be answered before it is sent anyway. The default is still 10 seconds, and the maximum is 60 seconds.

## 0.6.0 (12-26-2026)

The first release as `homebridge-isy-plus`, a fork of `homebridge-isy` 0.5.0-rc21.

### Upgrading

- Uninstall `homebridge-isy` first. Homebridge can't run both, because they use the same `ISY` platform name. Your config stays the same.
- Requires Homebridge 1.8 or newer, on Node 22 or 24.

### New

- Homebridge 2 support.

### Startup crashes fixed

- One bad rule or device no longer stops the plugin. A device that can't be set up is logged and skipped, and the rest still load.
- Device rules without a filter no longer crash the plugin. They match every device.
- `null` settings or rules, type code filters, and `nodeDef` filters on an ISY with scenes no longer crash the plugin.
- MorningLinc locks and Insteon thermostats no longer crash the plugin. Locks can now be read, locked and unlocked.

### Other fixes

- Scenes show as on when all their lights are on, instead of always off. Dimmable scenes show the average brightness of their lights. Lights the ISY has no status for are ignored.
- Motion sensors no longer report "no motion" every time HomeKit reads them.
- Thermostats send temperature changes to HomeKit, and no longer report heat setpoint changes as the cooling setpoint.
- Lights no longer lose their state when HomeKit sets on and brightness together.
- Values the ISY doesn't have show as not responding, without the repeated `NaN` warnings in the log.
- Motion sensors, FanLincs and on/off outlets no longer throw an error when the ISY reports a property the plugin doesn't handle.
- The plugin no longer changes Homebridge classes that other plugins share.

### Known issues

- With `elkEnabled` on, the plugin can still crash while loading the Elk panel, for example when the panel can't be reached.

## 0.5.0-rc21 (7-16-2020)

### MINOR FIXES - UPDATES FOR ZWAVE ISSUES AND FATAL ERRORS IN FUTURE RELEASE

    1. Fixed issues with response back to HomeKit
    2. Fixed scene status update issues

## 0.5.0-rc12 (7-12-2020)

    1. Garage Door Init issues
    2. FanLinc Light is excluded frosm HomeKit when not present
    3. FanLinc Speed is now adjusted in increments of 33%

## 0.5.0-rc11 (6-25-2020)

    1. ISY connectivity issues will no longer cause devices to deregister from homebridge
    2. Garage Door status sensor refresh no longer throws error

## 0.5.0-rc9

### BUGFIXES

    1. Leak sensor status inverted
    2. Issue with brightness level and on/off state refreshing correctly

## 0.5.0-rc7

    BUGFIX - Handling for unidentified relays/dimmers.

## 0.5.0-rc6

    BUGFIX - Response not detected when setting characteristics

## 0.2.0 and earlier

- 0.2.0 - Development resumed.
  - Support for v5.0.12+
  - Support for Insteon Thermostat/Insteon Thermostat Adapter added
  - Fixed characteristic update logic to capture externally initiated changes w/o triggering update back to isy.
  - Requires new version of [isy-js](https://github.com/pradeepmouli/isy-js.git)
- 0.1.9 - (Rodtoll) Active development ended.
- 0.1.8 - Fixed crash in tests (race condition) and fixed crash in garage door device.
- 0.1.7 - Fixed crash when there is no ignoreDevices entry. Also added new renameDevices section to enable device renaming. Added note to highlight ISY 99 is no longer supported, you needed an ISY 994 or newer. Added checks to ensure device list doesn't exceed 100 devices. Simplified ignore syntax so blank elements no longer needed.
- 0.1.6 - Addressed crash when identify called on lights.
- 0.1.4 - Release for testing alternative garage logic. No change for anyone wanting to use it with the standard logic.
- 0.1.3 - Added improved debug output. Fixed bug where plugin would crash when there are no garage door opener present.
- 0.1.2 - Added garage door opener support
- Previous - Changes not tracked in this document.
