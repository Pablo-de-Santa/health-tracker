import test from 'node:test';
import assert from 'node:assert/strict';
import { overviewPages, routeTestConnectors } from '../../src/app/results/overview-tests.ts';

test('the six overview positions prioritize purchases and rotate the remaining slots', () => {
  const tests = Array.from({ length: 12 }, (_, i) => ({ system: String(i), owned: false }));
  const empty = overviewPages(tests);
  assert.deepEqual(empty.map(page => page.length), [6, 6]);
  assert.equal(new Set(empty.flat().map(test => test.system)).size, 12);

  const one = overviewPages(tests.map((test, i) => ({ ...test, owned: i === 7 })));
  assert.ok(one.every(page => page.length === 6 && page[0].system === '7' && page[0].owned));
  assert.equal(new Set(one.flat().map(test => test.system)).size, 12);

  const eight = overviewPages(tests.map((test, i) => ({ ...test, owned: i < 8 })));
  assert.equal(eight.length, 2);
  assert.deepEqual(eight[0].slice(0, 4), eight[1].slice(0, 4));
  assert.ok(eight.every(page => page.length === 6 && page.every(test => test.owned)));
  assert.equal(new Set(eight.flat().map(test => test.system)).size, 8);
});

test('connectors preserve their vertical order on each side, including tied anchors', () => {
  const anchors = [[821, 640], [910, 241], [804, 340], [948, 340], [820, 340], [932, 230]]
    .map(([x, y], slot) => ({ slot, x, y, width: 158 }));
  const routes = routeTestConnectors(anchors, 1440, 920);
  assert.equal(routes.filter(route => route.path).length, 6);
  const left = routes.slice(0, 3), right = routes.slice(3);
  assert.ok(Math.max(...left.map(route => route.dotX)) < Math.min(...right.map(route => route.dotX)));
  for (const side of [left, right]) {
    assert.deepEqual(side.map(route => route.dotY), side.map(route => route.dotY).sort((a, b) => a - b));
    assert.equal(new Set(side.map(route => route.dotY)).size, side.length);
    assert.ok(side.every((route, index) => !index || route.y > side[index - 1].y));
  }
});
import { anatomySystems, biomarkers, resultsFor, statusFor, resultPosition, referencePositions, trendGeometry, formatValue } from '../../src/app/results/health-data.ts';

const marker = id => biomarkers.find(result => result.id === id);
test('upper-limit references exclude the threshold; interval references include endpoints', () => {
  assert.equal(statusFor(marker('total'), 5.2), 'above');
  assert.equal(statusFor(marker('chloride'), 98), 'within');
  assert.equal(statusFor(marker('chloride'), 107), 'within');
  assert.equal(statusFor(marker('chloride'), 97), 'below');
  assert.equal(statusFor(marker('ldl'), 3.1), 'above');
});
test('a biomarker can belong to multiple systems without inventing unmeasured results', () => {
  assert.ok(resultsFor('cardio').some(result => result.id === 'triglycerides'));
  assert.ok(resultsFor('metabolic').some(result => result.id === 'triglycerides'));
  assert.ok(resultsFor('neural').some(result=>result.id==='b12'));
  assert.deepEqual(resultsFor('male-reproductive'), []);
  assert.deepEqual(resultsFor('female-reproductive'), []);
  assert.ok(resultsFor('skeletal').some(result=>result.id==='vitamin-d'));
});

test('all twelve systems exist, with fictional tests for ten and no reproductive tests',()=>{
  assert.equal(anatomySystems.length,12);
  assert.equal(new Set(anatomySystems.map(system=>system.id)).size,12);
  for(const system of anatomySystems)assert.equal(resultsFor(system.id).length>0,!system.id.includes('reproductive'));
});
test('gauge positions and reference bands use the same numeric domain', () => {
  for (const marker of biomarkers) {
    const range = referencePositions(marker);
    assert.equal(resultPosition(marker, marker.reference.high), range.end);
    assert.equal(resultPosition(marker, -1e6), 0);
    assert.equal(resultPosition(marker, 1e6), 100);
    assert.ok(range.start <= range.end);
  }
});
test('trend geometry shows increasing chloride and decreasing HbA1c in the correct direction', () => {
  const chloride = trendGeometry(marker('chloride'));
  const hba1c = trendGeometry(marker('hba1c'));
  assert.ok(chloride.end < chloride.start);
  assert.ok(hba1c.end > hba1c.start);
});
test('historical values preserve marker-specific precision', () => {
  assert.equal(formatValue(marker('total'), 0), '4.8');
  assert.equal(formatValue(marker('total'), 1), '5.2');
  assert.equal(formatValue(marker('chloride'), 0), '103');
});
