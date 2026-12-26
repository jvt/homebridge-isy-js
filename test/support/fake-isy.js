const fs = require('fs');
const path = require('path');
const { Builder, Parser } = require('xml2js');
const { ISY } = require('isy-nodejs');
const Utils = require('isy-nodejs/lib/Utils');

const FIXTURE = path.join(__dirname, '../fixtures/fake-isy-994i/example-nodes.xml');
const FAN_SPEEDS = [0, 63, 191, 255];
const CONTROLS = {
  ST: 'Status',
  OL: 'On Level',
  RR: 'Ramp Rate',
  DON: 'On',
  DOF: 'Off',
  DFON: 'Fast On',
  DFOF: 'Fast Off',
  BRT: 'Bright',
  DIM: 'Dim',
  BATLVL: 'Battery Level',
  LUMIN: 'Luminance',
  CLITEMP: 'Temperature',
  CLIHUM: 'Humidity',
  CLISPH: 'Heat Setpoint',
  CLISPC: 'Cool Setpoint',
  CLIMD: 'Thermostat Mode',
  CLIFS: 'Fan Setting',
  CLIHCS: 'Heat/Cool State',
};

const servers = new Map();
let nextServerId = 1;

Utils.getAsync = (url, options) => {
  const { host, pathname } = splitUrl(url);
  return servers.get(host).request(pathname, options);
};

ISY.prototype.initializeWebSocket = function () {
  servers.get(this.address).subscriber = this;
};

function splitUrl(url) {
  const [, host, pathname] = /^https?:\/\/([^/]+)\/rest\/(.*?)\/?$/.exec(url);
  return { host, pathname };
}

function parse(xml, options) {
  return new Promise((resolve, reject) => {
    new Parser(options).parseString(xml, (error, result) => (error ? reject(error) : resolve(result)));
  });
}

function toVersion5Node(node) {
  const property = node.property && node.property[0].$;
  if (!property) {
    return node;
  }
  if (property.uom === 'off/low/med/high') {
    node.nodeDefId = ['FanLincMotor'];
  }
  if (property.value.trim() === '') {
    Object.assign(property, { value: '', uom: '0' });
  } else if (property.uom !== '11') {
    property.uom = '100';
  }
  return node;
}

class FakeIsy {
  static async create({ extraNodes = [], host, disabledInStatus = false, notes = {} } = {}) {
    const fixture = await parse(fs.readFileSync(FIXTURE, 'utf8'));
    const document = await parse(`<nodes>${extraNodes.join('')}</nodes>`);
    const extras = (document.nodes && document.nodes.node) || [];
    fixture.nodes.node = fixture.nodes.node.map(toVersion5Node).concat(extras);
    fixture.nodes.group.forEach((group) => { group.family = ['6']; });
    const isy = new FakeIsy(fixture.nodes, host);
    isy.disabledInStatus = disabledInStatus;
    isy.notes = notes;
    return isy;
  }

  constructor(nodes, host = `fake-isy-${nextServerId++}`) {
    this.host = host;
    this.nodes = nodes;
    this.notes = {};
    this.commands = [];
    this.sequence = 0;
    this.subscriber = null;
    servers.set(this.host, this);
  }

  close() {
    if (this.subscriber) {
      clearInterval(this.subscriber.guardianTimer);
    }
    servers.delete(this.host);
  }

  find(address) {
    return this.nodes.node.find((node) => node.address[0] === address);
  }

  property(address, id = 'ST') {
    return this.find(address).property.map(({ $ }) => $).find((property) => property.id === id);
  }

  state(address, id) {
    return Number(this.property(address, id).value);
  }

  async request(pathname, options) {
    const xml = this.respond(pathname.split('/'));
    return parse(xml, options.xml2js);
  }

  respond(segments) {
    const [resource, address, action, name, value] = segments;
    if (resource === 'config') {
      return this.config();
    }
    if (resource === 'status') {
      return this.status();
    }
    if (resource === 'vars') {
      return address === 'definitions' ? '<CList><e id="1" name="Var"/><e id="2" name="Var2"/></CList>'
        : '<vars><var type="1" id="1"><val>0</val></var><var type="1" id="2"><val>0</val></var></vars>';
    }
    if (resource === 'nodes' && !address) {
      return new Builder({ rootName: 'nodes' }).buildObject(this.nodes);
    }
    if (resource === 'nodes' && action === 'notes' && address in this.notes) {
      return `<NodeProperties>${this.notes[address]}</NodeProperties>`;
    }
    if (resource === 'nodes' && action === 'cmd') {
      this.commands.push(segments.slice(1).join('/'));
      return this.command(address, name, value);
    }
    if (resource === 'nodes' && action === 'set') {
      this.commands.push(segments.slice(1).join('/'));
      this.setState(address, Number(value), name);
      return this.result(200);
    }
    if (resource === 'elk' && name === 'cmd') {
      this.commands.push(segments.join('/'));
      return this.result(200);
    }
    return this.result(404);
  }

  result(status) {
    return `<RestResponse succeeded="${status === 200}"><status>${status}</status></RestResponse>`;
  }

  config() {
    const controls = Object.entries(CONTROLS).map(([name, label]) => `<control><name>${name}</name><label>${label}</label></control>`);
    return `<configuration><deviceSpecs><model>ISY994i</model></deviceSpecs><app_version>5.0.16</app_version><controls>${controls.join('')}</controls></configuration>`;
  }

  status() {
    const node = this.nodes.node
      .filter(({ enabled, property }) => (this.disabledInStatus || enabled[0] === 'true') && property)
      .map(({ address, property }) => ({ $: { id: address[0] }, property }));
    return new Builder({ rootName: 'nodes' }).buildObject({ node });
  }

  command(address, name, level) {
    const scene = this.nodes.group.find((group) => group.address[0] === address);
    const targets = scene ? scene.members[0].link.map((link) => link._) : [address];
    if (!CONTROLS[name] || (!scene && !this.find(address))) {
      return this.result(404);
    }
    const isOff = name === 'DOF' || name === 'DFOF';
    const requested = level === undefined || scene ? 255 : Number(level);
    targets.forEach((target) => this.setState(target, isOff ? 0 : this.settle(target, requested)));
    return this.result(200);
  }

  settle(address, level) {
    const node = this.find(address);
    if (node.nodeDefId && node.nodeDefId[0] === 'FanLincMotor') {
      return FAN_SPEEDS.reduce((best, speed) => (Math.abs(speed - level) < Math.abs(best - level) ? speed : best));
    }
    return node.type[0].startsWith('1.') ? level : 255;
  }

  setState(address, value, id = 'ST') {
    const property = this.property(address, id);
    if (property.value === String(value)) {
      return;
    }
    property.value = String(value);
    property.uom = property.uom === '0' ? '100' : property.uom;
    this.send(id, address, `<action uom="${property.uom}" prec="0">${value}</action>`);
  }

  trigger(address, control) {
    this.send(control, address, '<action uom="2" prec="0">0</action>');
  }

  send(control, address, action) {
    const data = `<?xml version="1.0"?><Event seqnum="${++this.sequence}" sid="uuid:1"><control>${control}</control>${action}<node>${address}</node><eventInfo></eventInfo></Event>`;
    setImmediate(() => this.subscriber && this.subscriber.handleWebSocketMessage({ data }));
  }
}

module.exports = { FakeIsy };
