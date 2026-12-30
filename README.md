# Homebridge ISY Plus

[![CI](https://github.com/jvt/homebridge-isy-plus/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/jvt/homebridge-isy-plus/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/homebridge-isy-plus)](https://www.npmjs.com/package/homebridge-isy-plus)

Control the Insteon devices and scenes on your Universal Devices ISY from Apple Home and Siri.

Homebridge ISY Plus is a [Homebridge](https://homebridge.io) plugin. It connects to the ISY over your local network, finds the devices and scenes you have already set up there, and adds them to Apple Home. Changes made at a wall switch or by an ISY program are reflected in Home in near realtime.

## Who it is for

This plugin is for you if you have:

- an ISY 994 or newer controller running firmware 5.0.16 or later
- Insteon devices linked to it
- Homebridge running on your network

The ISY 99i is not supported. Z-Wave and Zigbee devices are not supported either, even when they are paired with the ISY.

## Supported devices

| On the ISY | In Apple Home |
| --- | --- |
| Dimmers | Dimmable light |
| Relays and on/off switches | Switch |
| Keypad dimmers | Dimmable light, plus a programmable button for each key |
| Outlets | Outlet |
| FanLinc | Fan with three speeds, plus its light |
| Thermostats | Thermostat |
| MorningLinc locks | Lock |
| Door and window sensors | Contact sensor |
| Motion sensors | Motion, light level, temperature and battery |
| Leak sensors | Leak sensor |
| Smoke sensors | Smoke sensor |
| I/O Linc garage kits | Garage door opener ([needs setup](#garage-doors)) |
| Scenes | Dimmable light or switch |
| Elk alarm panel | Security system ([experimental](#elk-alarm-panels)) |

## Installation

You need Homebridge 1.8 or newer (Homebridge 2 works too) on Node 22, 24 or 26.

1. In the Homebridge UI, open **Plugins**, search for `homebridge-isy-plus` and install it. Or use the command line:

   ```sh
   npm install -g homebridge-isy-plus
   ```

2. Open the plugin's settings and enter your ISY's IP address, username and password. Choose HTTP or HTTPS to match how you reach the ISY.
3. Restart Homebridge. Your devices and scenes appear in the Home app once Homebridge is paired with it.

If you edit `config.json` by hand, this is all you need to start:

```json
"platforms": [
    {
        "platform": "ISY",
        "name": "ISY",
        "host": "192.168.1.50",
        "useHttps": false,
        "username": "admin",
        "password": "<your-password>"
    }
]
```

Live updates always use an unencrypted connection, even with `useHttps` on, so the ISY must also accept plain HTTP on port 80.

### Switching from another ISY plugin

- **`homebridge-isy`:** uninstall it first. Both plugins use the platform name `ISY`, so they can't be installed together. Your existing configuration keeps working.
- **`homebridge-isy-js`:** this one uses a different platform name, so you can run both while you move over.

## Configuration

Everything below is optional, and can be set in the Homebridge UI or in `config.json`.

| Setting | Default | What it does |
| --- | --- | --- |
| `deviceDefaults.exclude` | `false` | Set to `true` to hide everything except the devices you include |
| `devices` | none | [Rules](#choosing-and-renaming-devices) to hide, include or rename devices |
| `deviceNaming` | see below | [How names are built](#device-names) |
| `garageDoors` | none | [Garage doors](#garage-doors) that use an I/O Linc |
| `commandTimeout` | `10000` | [How long a command waits](#command-timeout) for the one before it, in milliseconds |
| `elkEnabled` | `false` | Adds an [Elk alarm panel](#elk-alarm-panels) |
| `debugLoggingEnabled` | `false` | Logs more detail |

### Choosing and renaming devices

Each rule in `devices` has a `filter` that picks devices and scenes, and says what to do with them: `"exclude": true` hides them, `"exclude": false` includes them, and `newName` renames them.

```json
"devices": [
    { "filter": { "filterType": "family", "family": "Scene" }, "exclude": true },
    { "filter": { "filterType": "folder", "folder": "Old Stuff" }, "exclude": true },
    { "filter": { "filterType": "address", "address": "1 24 A5 1" }, "exclude": false, "newName": "Porch Light" }
]
```

| `filterType` | Matches when |
| --- | --- |
| `name` | the ISY name contains this text (case-sensitive) |
| `address` | the address contains this text |
| `folder` | the device is in this ISY folder |
| `family` | the device belongs to this family, such as `Scene` or `Insteon` |
| `nodeDef` | the node definition contains this text, such as `KeypadButton` |
| `typeCode` | the ISY type code contains this text, such as `1.32` |
| `function` | your [JavaScript](#custom-function-filter) returns a true value |

Put the value in a field with the same name as the `filterType`. You can add `lastAddressDigit` to any filter to match only addresses that end in that digit.

- If one rule hides a device and another includes it, the device is included. A rename rule without `"exclude": true` counts as including it.
- A rule with no `filter` matches everything.
- A device you hide, or delete from the ISY, is removed from Home the next time Homebridge starts and reaches the ISY. If you bring it back later, Home treats it as new, so its room and automations have to be set up again.

#### Custom function filter

For anything the other filters can't express, set `filterType` to `function` and write a JavaScript expression, or a function body with `return`. `device` is the ISY device or scene, with properties such as `name`, `address`, `folder`, `location`, `spokenName`, `nodeDefId` and `type`.

This shows only the devices and scenes that have a Spoken value in their ISY notes, and names them exactly that:

```json
"deviceNaming": { "format": "${spokenName ?? name}" },
"deviceDefaults": { "exclude": true },
"devices": [
    { "filter": { "filterType": "function", "function": "device.spokenName" }, "exclude": false }
]
```

If the function fails for a device, the rule does not match that device and the first failure is logged. The code runs with the same access as Homebridge, so only use code you trust.

### Device names

By default, a device's name in Home is its location followed by its spoken name, both taken from its notes on the ISY. Without a location, the ISY folder is used. Without a spoken name, the ISY device name is used. For example, "Vent" in the folder "Bathroom" becomes "Bathroom Vent".

Use `deviceNaming` to change that:

```json
"deviceNaming": {
    "format": "${location ?? folder} ${spokenName ?? name}",
    "remove": ["Dimmer", "Switch"],
    "replace": [{ "replace": ".", "with": " " }]
}
```

- `format` can use `location`, `folder`, `spokenName` and `name`. `??` means "or, if that is missing".
- `remove` and `replace` then tidy up the result. Each entry changes only the first match in a name.

A `newName` in a device rule replaces all of this for the devices it matches.

### Garage doors

An I/O Linc looks like an ordinary relay to the ISY, so tell the plugin which ones control a garage door:

```json
"garageDoors": [
    { "address": "17 79 81 1", "name": "Garage Door", "timeToOpen": 12000 }
]
```

- `address` is the I/O Linc's sensor, which ends in 1.
- `timeToOpen` is how long the door takes to open, in milliseconds.
- Set `alternate` to `true` if the sensor is on when the door is closed.

The sensor only knows whether the door is closed, so the plugin works out the rest from timing. If Homebridge starts while the door is moving, the state can be wrong. Close the door and restart Homebridge to correct it.

### Command timeout

Commands to a device are sent one at a time. `commandTimeout` is how long, in milliseconds, a command waits for the previous one to be answered before it is sent anyway. The maximum is `60000` (60 seconds).

This applies to lights, switches, outlets, fans and scenes. Commands to locks, garage doors, thermostats and Elk panels are sent right away.

Lower it if one unanswered command holds up the next for too long. The time counts from when the previous command was requested, including any time it spent waiting itself. If the timeout is too low, several quick changes to the same device can overlap, even when each one is answered in time. Raising it does not prevent "No Response" in the Home app, because HomeKit stops waiting after 9 seconds.

### Elk alarm panels

Set `elkEnabled` to `true` to add an Elk panel connected to the ISY. This is experimental: the plugin can crash while loading the panel, for example when the panel can't be reached. Leave it off if you don't have one.

## Good to know

- A scene shows as on only when all its lights are on, so you can still turn on the rest from Home.
- HomeKit allows 149 accessories on one bridge, so the plugin adds at most 149 devices and scenes and logs the ones it left out. Accessories already in Home keep their place, so new devices and scenes are the ones left out. If you have more, hide the ones you don't need. Other plugins on the same bridge count towards HomeKit's limit too; running this plugin as a [child bridge](https://github.com/homebridge/homebridge/wiki/Child-Bridges) gives it the full 149.

## Help and contributing

Report problems and ask questions in [GitHub issues](https://github.com/jvt/homebridge-isy-plus/issues). Include the Homebridge log and the model of the device, and remove any passwords first.

See [CONTRIBUTING.md](https://github.com/jvt/homebridge-isy-plus/blob/main/CONTRIBUTING.md) for running the tests and releasing, and [CHANGELOG.md](https://github.com/jvt/homebridge-isy-plus/blob/main/CHANGELOG.md) for what changed in each version.

## Credits and license

Homebridge ISY Plus is a fork of [homebridge-isy](https://github.com/pradeepmouli/homebridge-isy-js) by pradeepmouli, which is a fork of [homebridge-isy-js](https://github.com/rodtoll/homebridge-isy-js) by Rod Toll. It talks to the ISY through [isy-nodejs](https://www.npmjs.com/package/isy-nodejs).

(C) Joe Torraca 2026  

Licensed under the [MIT License](https://github.com/jvt/homebridge-isy-plus/blob/main/LICENSE).
