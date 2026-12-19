/**
 * Node 端阶段6 审计入口
 * 用法：node tests/stage6-audit.cjs
 * 与 test.html 共用 js/dev/stage6Tests.js（9 类测试清单 + 6 类风险检查）。
 * 这里额外装一个内存 localStorage，保证「损坏存档」「存读档」用例在 Node 里也走真实读写路径。
 */
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
global.window = global;

// 极简 localStorage 垫片（Node 没有；浏览器里用的是真 localStorage）
if (!global.localStorage) {
  const store = {};
  global.localStorage = {
    get length() { return Object.keys(store).length; },
    key: function (i) { return Object.keys(store)[i] || null; },
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem: function (k, v) { store[k] = String(v); },
    removeItem: function (k) { delete store[k]; },
    clear: function () { Object.keys(store).forEach(function (k) { delete store[k]; }); }
  };
}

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
  'js/dev/stage6Tests.js'
].forEach(function (f) { require(path.join(ROOT, f)); });

const NLGG = global.NLGG;
const report = NLGG.dev.stage6Tests.runAll();

let total = 0, okCount = 0;
report.tests.forEach(function (t) {
  console.log('\n=== ' + t.name + ' === ' + (t.pass ? 'PASS' : 'FAIL'));
  if (t.error) { console.log('ERROR:', t.error); return; }
  (t.checks || []).forEach(function (c) {
    total++;
    if (c.ok) okCount++;
    console.log((c.ok ? '  ✓ ' : '  ✗ ') + c.text);
  });
  if (t.summary) console.log('  ' + t.summary);
});

console.log('\n==============================');
console.log('阶段6 审计：' + (report.pass ? 'PASS' : 'FAIL') + ' · ' + report.tests.filter(function (t) { return t.pass; }).length + '/' + report.tests.length +
  ' 组 · ' + okCount + '/' + total + ' 条断言');
process.exit(report.pass ? 0 : 1);
