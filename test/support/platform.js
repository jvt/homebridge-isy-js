const fs = require('fs');
const os = require('os');
const path = require('path');
const { User } = require('homebridge/lib/user');

const storage = fs.mkdtempSync(path.join(os.tmpdir(), 'homebridge-isy-test-'));
User.setStoragePath(storage);
process.on('exit', () => fs.rmSync(storage, { recursive: true, force: true }));

const nodeMajor = Number(process.versions.node.split('.')[0]);
if (nodeMajor > 22) {
  throw new Error(`Run the tests on Node 22 (see .nvmrc). isy-nodejs calls util.isNullOrUndefined, which Node ${nodeMajor} no longer has.`);
}

const { HomebridgeAPI } = require('homebridge/lib/api');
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

async function startPlatform({ configName = 'testconfig', config = {}, extraNodes, host, cached = [] } = {}) {
  const isy = await FakeIsy.create({ extraNodes, host });
  running.add(isy);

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
  api.on('registerPlatformAccessories', (accessories) => registered.push(...accessories));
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
  return withTimeout(`Get ${target.displayName}`, (callback) => target.getValue(callback));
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
  Service,
  characteristic,
  flush,
  homekitGet,
  homekitSet,
  pushedValue,
  startPlatform,
  stopPlatforms,
};
