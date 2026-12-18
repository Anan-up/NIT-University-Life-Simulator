/* 代表周的模拟参数，不对应真实班次、价格或门禁规定。 */
(function (N) {
  'use strict';
  N.data.mobility = {
    // factor 是相对步行的耗时系数，energy 为每多少步行分钟消耗 1 精力
    modes: {
      walk: { name: '步行', factor: 1, fare: 0, energy: 12 },
      bike: { name: '共享单车', factor: 0.52, fare: 1, energy: 20, price: 25 },
      ebike: { name: '电动车', factor: 0.34, fare: 0, energy: 45, price: 480 },
      bus: { name: '校车', factor: 0.21, fare: 2, energy: 0 }
    },
    bus: { first: 8 * 60 + 2, last: 21 * 60 + 2, interval: 12 },
    rainChance: 0.32, nightFactor: 1.1, curfew: '23:00',
    rain: { delay: 0.4, late: 0.14, mood: 2 },
    gear: {
      umbrella: { name: '雨伞', price: 18, delay: 0.16, late: 0.06, mood: 1 },
      coat: { name: '雨衣', price: 45, delay: 0.08, late: 0.03, mood: 0 }
    },
    run: {
      points: ['nw_field', 'se_stadium', 'e_field'],
      dailyLimit: 1, weeklyLimit: 4, weekTarget: 3, kmPerRun: 2,
      weekFitness: 1, termFitness: 3, energy: 4, minutes: 15
    }
  };
})(window.NLGG);
