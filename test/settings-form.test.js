const assert = require('assert');
const { schema, layout } = require('../config.schema.json');

const RULE_FIELDS = layout.find(({ title }) => title === 'Device List (Optional)').items[0].items;
const FILTER_FIELD = 'devices[].filter.';

function visibleFields(filter) {
  const model = { devices: [{ filter: {} }, { filter }] };
  return RULE_FIELDS
    .filter(({ condition }) => !condition || new Function('model', 'arrayIndices', condition.functionBody)(model, [1]))
    .map(({ key }) => key)
    .filter((key) => key.startsWith(FILTER_FIELD) && key !== `${FILTER_FIELD}filterType`)
    .map((key) => key.slice(FILTER_FIELD.length));
}

describe('Settings form', () => {
  ['folder', 'family', 'address', 'nodeDef', 'typeCode', 'function'].forEach((filterType) => {
    it(`asks for the ${filterType} when a rule filters by ${filterType}`, () => {
      assert.deepStrictEqual(visibleFields({ filterType }), [filterType]);
    });
  });

  it('asks for the name and last address digit when a rule filters by name', () => {
    assert.deepStrictEqual(visibleFields({ filterType: 'name' }), ['name', 'lastAddressDigit']);
  });

  it('offers every filter type the plugin supports', () => {
    const { titleMap } = RULE_FIELDS.find(({ key }) => key === `${FILTER_FIELD}filterType`);
    const supported = schema.definitions.DeviceFilterRule.properties.filterType.enum;

    assert.deepStrictEqual(titleMap.map(({ value }) => value).sort(), [...supported].sort());
  });

  it('has fields for garage doors, so that saving does not remove them', () => {
    const fields = Object.keys(schema.properties.garageDoors.items.properties);

    assert.deepStrictEqual(fields, ['address', 'name', 'timeToOpen', 'alternate']);
    assert(JSON.stringify(layout).includes('"key":"garageDoors"'));
  });

  it('describes only the device rule settings the plugin acts on', () => {
    const { DeviceConfig, DeviceFilterRule } = schema.definitions;

    assert.deepStrictEqual(Object.keys(schema.definitions), ['DeviceConfig', 'DeviceFilterRule']);
    assert.deepStrictEqual(Object.keys(DeviceConfig.properties), ['filter', 'newName', 'exclude']);
    assert.deepStrictEqual(Object.keys(DeviceFilterRule.properties).sort(), [...DeviceFilterRule.properties.filterType.enum, 'filterType', 'lastAddressDigit'].sort());
  });

  it('shows no filter field the plugin ignores', () => {
    assert.deepStrictEqual(visibleFields({ filterType: 'family', family: 'Poly' }), ['family']);
  });

  it('exposes devices by default', () => {
    assert.strictEqual(schema.properties.deviceDefaults.properties.exclude.default, false);
  });
});
