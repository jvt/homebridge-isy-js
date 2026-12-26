const fs = require('fs');
const os = require('os');
const path = require('path');

const homebridge = path.dirname(require.resolve(process.env.HOMEBRIDGE || 'homebridge'));
const { User } = require(path.join(homebridge, 'user.js'));
const { PlatformAccessory } = require(path.join(homebridge, 'platformAccessory.js'));
const { HomebridgeAPI } = require(path.join(homebridge, 'api.js'));

const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'homebridge-isy-test-'));
User.setStoragePath(storage);

const { FakeIsy } = require('./fake-isy');
const plugin = require('../../dist/plugin');

const { Service, Characteristic } = new HomebridgeAPI().hap;
const CALLBACK_TIMEOUT = 1000;
const realSetTimeout = setTimeout;
const running = new Set();

function createLog() {
  const entries = [];
  const record = (level) => (...message) => { entries.push([level, message.join(' ')]); };
  const log = record('info');
  ['info', 'debug', 'warn', 'error'].forEach((level) => { log[level] = record(level); });
  log.log = (level, ...message) => record(level)(...message);
  log.entries = entries;
  return log;
}

function loadConfig(name) {
  const file = path.join(__dirname, '..', `${name}.json`);
  return JSON.parse(fs.readFileSync(file, 'utf8')).platforms[0];
}

async function startPlatform({ configName = 'testconfig', config = {}, extraNodes, host, disabledInStatus, notes, unreachable = false, cached = [] } = {}) {
  const isy = await FakeIsy.create({ extraNodes, host, disabledInStatus, notes });
  running.add(isy);
  if (unreachable) {
    isy.request = async () => { throw new Error('connect EHOSTUNREACH'); };
  }

  const api = new HomebridgeAPI();
  let Platform;
  api.on('registerPlatform', (name, constructor) => { Platform = constructor; });
  plugin.default(api);

  class ObservablePlatform extends Platform {
    createAccessories() {
      this.ready = super.createAccessories();
      return this.ready;
    }
  }

  const registered = [];
  const changes = [];
  api.on('registerPlatformAccessories', (accessories) => {
    registered.push(...accessories);
    changes.push('register');
  });
  const unregistered = [];
  api.on('unregisterPlatformAccessories', (accessories) => {
    unregistered.push(...accessories);
    changes.push('unregister');
  });
  const launched = new Promise((resolve) => { api.once('updatePlatformAccessories', resolve); });

  const log = createLog();
  const platform = new ObservablePlatform(log, { ...loadConfig(configName), ...config, host: isy.host }, api);
  cached.forEach((accessory) => platform.configureAccessory(accessory));
  await platform.ready;
  api.signalFinished();
  await launched;

  const accessories = [...platform.accessoriesWrappers.values()];
  return {
    isy,
    log,
    platform,
    registered,
    unregistered,
    changes,
    accessories,
    accessory: (address) => {
      const match = accessories.find((candidate) => candidate.address === address);
      if (!match) {
        throw new Error(`No accessory for ${address}`);
      }
      return match;
    },
  };
}

function stopPlatforms() {
  running.forEach((isy) => isy.close());
  running.clear();
}

function removeStorage() {
  return fs.promises.rm(storage, { recursive: true, force: true, maxRetries: 10, retryDelay: 20 });
}

async function flush() {
  for (let turn = 0; turn < 20; turn++) {
    await new Promise(setImmediate);
  }
}

function characteristic(accessory, service, type) {
  return accessory.platformAccessory.getService(service).getCharacteristic(type);
}

function withTimeout(description, run) {
  return new Promise((resolve, reject) => {
    const timer = realSetTimeout(() => reject(new Error(`${description} never called back`)), CALLBACK_TIMEOUT);
    run((error, value) => {
      clearTimeout(timer);
      return error ? reject(error) : resolve(value);
    });
  });
}

function homekitGet(accessory, service, type) {
  const target = characteristic(accessory, service, type);
  return target.handleGetRequest();
}

async function homekitSet(accessory, service, type, value) {
  const target = characteristic(accessory, service, type);
  await withTimeout(`Set ${target.displayName}`, (callback) => target.setValue(value, callback));
  await flush();
}

function pushedValue(accessory, service, type) {
  return characteristic(accessory, service, type).value;
}

module.exports = {
  Characteristic,
  HomebridgeAPI,
  PlatformAccessory,
  Service,
  characteristic,
  flush,
  homekitGet,
  homekitSet,
  pushedValue,
  removeStorage,
  startPlatform,
  stopPlatforms,
};
