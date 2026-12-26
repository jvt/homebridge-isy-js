# Change Log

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