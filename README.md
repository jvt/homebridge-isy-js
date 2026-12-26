# Homebridge ISY Plus

Fork of [homebridge-isy](https://github.com/pradeepmouli/homebridge-isy-js) by pradeepmouli, which is itself a fork of [homebridge-isy-js](https://github.com/rodtoll/homebridge-isy-js) by rodtoll. It uses the [isy-nodejs](https://www.npmjs.com/package/isy-nodejs) library.

[![CI](https://github.com/jvt/homebridge-isy-plus/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/jvt/homebridge-isy-plus/actions/workflows/ci.yml)

(C) Rod Toll 2015-2017, Licensed under the MIT-LICENSE.

# Major Updates

Requires [Homebridge](https://github.com/homebridge/homebridge) 1.8 or newer, including Homebridge 2, on Node 22 or 24. Please see revised installation notes below.

### New Functionality

- Support for ISY 5.0.16+

- Installable & Configurable using [Homebridge Config-UI X](https://www.npmjs.com/package/homebridge-config-ui-x) **_WORKS as of RC3_**

- NEW: Configurable device naming convention (See sample config below).

  You can now configure how the device name should be passed to its corresponding Accessory (using javascript string interpolation syntax). For example, if "${location ?? folder} ${spokenName : name}" is provided to the config, all devices will be named according to the convention, location unless blank, then folder + spoken name, unless blank, then name.

- Pulls folders and notes from ISY

  1. Default behavior is that folder names will be appended to the device name e.g. if "Vent Switch" is in folder "Bathroom", the display name passed to homebridge will be Bathroom Switch Vent.
  2. If notes are in the ISY and have been populated fully, location and spoken name will be used to render the display name. E.g. if Bathroom.Switch.Vent has been updated with Bathroom as the Location and Vent as the spoken name, then Bathroom Vent will be used as the display name.

- Additional parameters available to filter devices (Device Family (e.g. Insteon, Zigbee, ZWave, etc...), Folder (ref. above), ISY Type Code (e.g. 15.1.1.1) and NodeDef (KeypadButton_ADV) if you want to use either NodeDef or Type Code please let me know)

- Global Renames - i.e. replace any instance of '.' with ' ' -> Switch.Vent -> Switch Vent or remove any instance of certain words e.g. Bathroom.Switch.Vent -> Bathroom Vent... see config sample below

- Support for additional devices (Need Testers):
  Insteon Thermostat/Thermostat Adapters
  Leak Sensors
  CO/Smoke Bridges (WIP)
  Remotes

### Bug Fixes/Under the hood:

- Uses more robust handling for device status changes from ISY and sending updates to ISY (e.g. using updateCharacteristic vs. setCharacteristic to not fire events)
- Migrated to typescript
- Upgraded to use latest version of hap-nodejs (requires homebridge-beta).

### TODO:

- Re-add support for non-insteon/elk native devices (ZWave & Zigbee)
- Test garage door openers & MorningLinc locks (Need Testers)
- Add support for Zigbee Devices
- Add Keypad Button support (Keypad Buttons will map to Stateless Programmable Switches)
- Incorporate individual device status in scene definitions
- Create configurable mappings for IOLinc to other types of accessories (e.g. curtains, sprinkler control & garage door openers)

### Future Work:

- Add NodeServer support. May implement or may implement in ISY-nodejs only, as using native homebridge plugins may be better solution. E.g. for nest devices, you would use a Nest NodeServer to integrate with the ISY, and the Nest homebridge plugin to integrate with HomeKit.

---

## Installation

1. Install homebridge using: npm install -g homebridge
2. Install this plugin using: npm install -g homebridge-isy-plus
3. Update your configuration file. See sampleconfig.json in this repository for a sample. Please note that the platform name has been changed to "ISY".

If you are switching from homebridge-isy, uninstall it first. Both plugins use the platform name "ISY", so they cannot be installed together, but your existing configuration keeps working.

IMPORTANT NOTE: Since the package and platform names are different (and the way accessory IDs are assigned), you can have both original version [homebridge-isy-js](https://www.npmjs.com/package/homebridge-isy-js) and homebridge-isy-plus installed (you will have two platform sections (one ISY and the other isy-js) your homebridge config). this is something I recommend if you have a lot of devices configured currently, and anything like the garage door opener/locks/elk that need to be tested. This way, you can wait to uninstall the old version once you've got everything configured and working correctly.

## Requirements

Only the ISY 994 and newer devices running 5.0.16+ are supported. The ISY 99i device is no longer supported as this library depends on a later version of the REST/Websocket interface.

## Configuration

Configuration sample (please refer to the homebridge-config-ui-x readme to add a section for that, and refer to the above if you want to add an additional section for homebridge-isy-js):

```json
     "platforms": [
        {
            "platform": "ISY",
            "name": "ISY",
            "host": "10.0.1.12",
            "username": "admin",
            "password": "password",
            "elkEnabled": true,
            "useHttps": false,
            "debugLoggingEnabled": false,
            "commandTimeout": 10000,
            "garageDoors": [
                { "address": "17 79 81 1", "name": "Garage Door", "timeToOpen": 12000 }
            ],
             "deviceDefaults":
            {
                "exclude":false
            },
            "deviceNaming": {
                "format": "${location ?? folder} ${spokenName ?? name}",
                "remove": [
                    "Dimmer",
                    "Switch",
                    "Fan "
                ],
                "replace": [{
                    "replace": ".",
                    "with": " "
                }]
            },
            "devices": [{
                    "filter": {
                        "filterType": "family",
                        "family": "Scene"
                    },
                    "exclude": true
                },
                {
                    "filter": {
                        "filterType": "nodeDef",
                        "nodeDef": "KeypadButton"
                    },
                    "exclude": true
                },
                {
                    "filter": {
                        "filterType": "name"
                    },
                    "exclude": true
                },
                {
                    "filter": {
                        "name": "ApplianceLinc",
                        "filterType": "name"
                    },
                    "exclude": true
                },
                {
                    "filter": {
                        "name": "S -",
                        "filterType": "name"
                    },
                    "exclude": true
                },
                {
                    "filter": {
                        "name": "ApplianceLink",
                        "filterType": "name"
                    },
                    "exclude": true
                },
                {
                    "filter": {
                        "address": "1 24 A5 1",
                        "filterType": "address"
                    },
                    "exclude": true
                },
                {
                    "filter": {
                        "filterType": "family"
                    },
                    "exclude": true
                },
                {
                    "filter": {
                        "folder": "Old Stuff",
                        "filterType": "folder"
                    },
                    "exclude": true
                },
                {
                    "filter": {
                        "nodeDef": "KeypadButton",
                        "filterType": "nodeDef"
                    },
                    "exclude": true
                },
                {
                    "filter": {
                        "name": "Unused",
                        "filterType": "name"
                    },
                    "exclude": true
                },
                {
                    "filter": {
                        "name": "Remote",
                        "filterType": "name"
                    },
                    "exclude": true
                },
                {
                    "filter": {
                        "name": "Keypad",
                        "filterType": "name",
                        "lastAddressDigit": "2"
                    },
                    "exclude": true
                },
                {
                    "filter": {
                        "name": "Keypad",
                        "filterType": "name",
                        "lastAddressDigit": "3"
                    },
                    "exclude": true
                },
                {
                    "filter": {
                        "name": "Keypad",
                        "filterType": "name",
                        "lastAddressDigit": "4"
                    },
                    "exclude": true
                },
                {
                    "filter": {
                        "name": "Keypad",
                        "filterType": "name",
                        "lastAddressDigit": "5"
                    },
                    "exclude": true
                },
                {
                    "filter": {
                        "name": "Keypad",
                        "filterType": "name",
                        "lastAddressDigit": "6"
                    },
                    "exclude": true
                },
                {
                    "filter": {
                        "name": "Keypad",
                        "filterType": "name",
                        "lastAddressDigit": "7"
                    },
                    "exclude": true
                },
                {
                    "filter": {
                        "name": "Keypad",
                        "filterType": "name",
                        "lastAddressDigit": "8"
                    },
                    "exclude": true
                }
            ]
        }
    ]
```

### Custom function filter

A device rule can use JavaScript to decide which devices and scenes it matches. Set `filterType` to `function` and write an expression, or a function body with `return`. `device` is the ISY device or scene, with properties such as `name`, `address`, `folder`, `location`, `spokenName`, `nodeDefId` and `type`.

For example, this shows only the devices and scenes that have a Spoken value in their ISY notes, and names them exactly that:

```json
"deviceNaming": { "format": "${spokenName ?? name}" },
"deviceDefaults": { "exclude": true },
"devices": [
    { "filter": { "filterType": "function", "function": "device.spokenName" }, "exclude": false }
]
```

If the function fails for a device, the rule does not match that device and the first failure is logged. The code runs with the same access as Homebridge, so only use code you trust.

### Command timeout

Commands to a device are sent one at a time. `commandTimeout` is how long, in milliseconds, a command waits for the previous one to be answered before it is sent anyway. The default is `10000` (10 seconds) and the maximum is `60000` (60 seconds).

This applies to lights, switches, outlets and scenes. Commands to fan motors, locks, garage doors, thermostats and Elk panels are sent right away.

Lower it if one unanswered command holds up the next for too long. The time counts from when the previous command was requested, including any time it spent waiting itself. If the timeout is too low, several quick changes to the same device can overlap, even when each one is answered in time. Raising it does not prevent "No Response" in the Home app, because HomeKit stops waiting after 9 seconds.

## Testing

Use Node 22 or 24 (`nvm install` picks up 22 from `.nvmrc`), then run `npm ci` and `npm test`. That tests against Homebridge 2. Run `npm run test:homebridge-1` to test the same build against Homebridge 1, and `npm run lint` to check the code with ESLint.

The tests run the built plugin with the real Homebridge and isy-nodejs packages against a simulated ISY on 5.x firmware. HTTP and websocket connections to the ISY are stubbed, so networking is not covered. Skipped tests give the reason in their title.

## Releasing

Publishing a GitHub Release runs `.github/workflows/publish.yml`, which tests the package and publishes it to npm. Prerelease versions such as `0.7.0-beta.1` get the `beta` dist-tag, and stable versions get `latest`.

For each release:

1. Set the new version with `npm version 0.6.1 --no-git-tag-version`, update `CHANGELOG.md`, and merge both to `main`.
2. Publish a GitHub Release from `main` with the tag `v0.6.1`. The workflow fails if the tag is not `v` plus the version in `package.json`.

One-time setup:

1. Create an npm account with two-factor authentication turned on.
2. npm only accepts a trusted publisher for a package that already exists, so publish the first version by hand. Use Node 22 or 24 in a fresh clone of `main`, and do not create a GitHub Release for this version:

   ```
   npm ci
   npm test
   npm login
   npm publish
   ```

3. When the next release is ready, open the package settings on npmjs.com and add a [trusted publisher](https://docs.npmjs.com/trusted-publishers) for GitHub Actions: user `jvt`, repository `homebridge-isy-plus`, workflow `publish.yml`, no environment, and `npm publish` allowed. Publish that release within 2 days, or the trusted publisher expires and has to be added again.
4. After that release succeeds, set the package's publishing access to require two-factor authentication and disallow tokens.

## Implementation Notes

- Scenes will not show as on until all light devices are on. This allows the UI to send an 'on' request to light up the rßest of them.
- Garage door openers (in this case an I/O Linc used in a garage kit) are complex to get correct. We only have the current state of the contact
  sensor to determine current status. In particular, if you startup the system while the garage door is changing state (opening or closing)
  the code will likely get the state incorrect. If you get into this state, close the garage door and restart homebridge. The garage door is assumed open at startup and closed at startup if the contact sensor
  says the door is open or closed respectively.

---

# History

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
