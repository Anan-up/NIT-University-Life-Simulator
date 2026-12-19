/**
 * Node 端流程测试入口（阶段4）
 * 用法：node tests/flow-test.cjs
 * 直接复用浏览器端的 js/dev/flowTests.js，两边跑的是同一套用例。
 */
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
global.window = global;

[
  'js/core/ns.js',
  'js/config/colleges.js',
  'js/config/dorms.js',
  'js/config/mapData.js',
  'js/config/activities.js',
  'js/config/events.js',
  'js/config/npcs.js',
  'js/config/academics.js', 'js/config/career.js', 'js/config/timeline.js', 'js/config/campusLife.js',
  'js/systems/dormSystem.js',
  'js/systems/mapSystem.js',
  'js/systems/moveSystem.js',
  'js/systems/settlementSystem.js',
  'js/systems/timeSystem.js',
  'js/systems/activitySystem.js',
  'js/systems/npcSystem.js',
  'js/systems/eventSystem.js',
  'js/systems/saveSystem.js',
  'js/systems/assignSystem.js',
  'js/dev/validator.js',
  'js/game/state.js',
  'js/systems/academicSystem.js', 'js/systems/careerSystem.js', 'js/systems/campusLifeSystem.js', 'js/game/game.js',
  'js/dev/flowTests.js'
].forEach(function (f) {
  require(path.join(ROOT, f));
});

const NLGG = global.NLGG;
const report = NLGG.dev.flowTests.runAll();

report.tests.forEach(function (t) {
  console.log('\n=== ' + t.name + ' === ' + (t.pass ? 'PASS' : 'FAIL'));
  if (t.error) {
    console.log('ERROR:', t.error);
    return;
  }
  t.checks.forEach(function (c) {
    console.log((c.ok ? '  ✓ ' : '  ✗ ') + c.text);
  });
  if (t.summary) console.log('\n' + t.summary);
});

console.log('\n==============================');
console.log('总结果：' + (report.pass ? 'PASS（全部通过）' : 'FAIL'));
process.exit(report.pass ? 0 : 1);
