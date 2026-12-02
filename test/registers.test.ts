import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (name: string): string => readFileSync(new URL('../registers/' + name, import.meta.url), 'utf8').trim();
const plans = JSON.parse(read('plans.json'));
const permits = new Map(read('permits.csv').split('\n').slice(1).map(line => {
  const [ref, ...values] = line.split(',');
  return [ref, values];
}));

test('每版通行边的起点终点及独立设施均有登记', () => {
  const facilities = new Set(plans.facilities.map(({id}) => id));
  for (const plan of plans.revisions) {
    const spaces = new Set(plan.spaces.map(({spaceId}) => spaceId));
    assert.equal(spaces.size, plan.spaces.length);
    for (const edge of plan.accessEdges) {
      assert(spaces.has(edge.from) && spaces.has(edge.to) && facilities.has(edge.property));
      assert(!edge.fromTime || Date.parse(edge.fromTime) < Date.parse(edge.toTime));
    }
  }
  for (const [, [, , space, revision, , start, end, , scope]] of permits) {
    assert(plans.revisions.find(row => row.revision === revision).spaces.some(({spaceId}) => spaceId === space));
    assert(Date.parse(start) < Date.parse(end));
    assert(scope.split('|').every(id => facilities.has(id)));
  }
});

test('实地事实能够查到独立委托与当时有效图号', () => {
  const source = JSON.parse(read('delegations.json'));
  for (const report of read('inspections.ndjson').split('\n').map(line => JSON.parse(line))) {
    const record = source.delegations.find(row => row.delegation === report.delegation);
    assert(record);
    const observed = Date.parse(report.observedAt);
    assert(observed >= Date.parse(record.starts) && observed < Date.parse(record.ends) && observed <= Date.parse(report.receiptAt));
    assert(record.types.includes(report.method));
    assert(source.agencies.find(row => row.agency === record.agency).facilities.includes(report.facility));
  }
});

test('两种物业回单均可回到许可证对应的独立范围', () => {
  for (const line of read('property-a.csv').split('\n').slice(1)) {
    const [, zone, ref, , , status] = line.split(',');
    assert.equal(permits.get(ref)?.[2], zone);
    assert.equal(status, 'OPENED');
  }
  const receipt = JSON.parse(read('property-b.ndjson'));
  assert(receipt.sites.includes(permits.get(receipt.permitRef)?.[2]));
  assert.equal(new Set(receipt.keyIds).size, receipt.keyIds.length);
  assert.equal(receipt.status, 'RECEIVED');
});
