/* 默认使用原始几何。可选校准仅覆盖显示坐标，基础通勤仍使用 mapData。 */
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
  if(N.data.mapOverrides){
    try{Object.assign(N.data.campusMap,N.mapGeometry.project(N.data.mapOverrides));}
    catch(e){N.data.campusMap.overrideError=e.message;console.warn('显示层覆盖无效，保留原地图',e.message);}
  }
  N.meta.loaded.push('campusMap');
})(window);
