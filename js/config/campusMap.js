/* 地图 UI 和无界面计算共用同一份几何数据，避免显示路线与计费分离。 */
(function(global){
  'use strict';
  const N=global.NLGG,M=N.data.mapData;
  const {width,height}=M.canvas;
  N.data.campusMap={
    version:2,base:{src:'assets/map/campus-handdrawn.png',reference:'assets/map/campus-reference.webp',
      width,height,world:{width,height}},
    hotspots:M.buildingSpots,buildingSpots:M.buildingSpots,dormSpots:M.dormSpots,roadPaths:M.roadPaths,
    waypoints:M.waypoints,roadEdges:M.roadEdges,links:M.links,campusBounds:M.campusBounds,
    pixelPath:M.pixelPath,aliases:M.aliases,
    // 两张图视角不同。禁止把旧地图经纬度锚点套到本图。
    calibration:{ref:{},anchors:[]}
  };
  N.meta.loaded.push('campusMap');
})(window);
