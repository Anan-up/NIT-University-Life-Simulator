/* 南阳理工学院手绘图原图坐标。legend 是图例序号，与宿舍号、教学楼号分开。
 * spot 的后四项为中心 x/y、热区宽/高。楼群按图上的透视方向倾斜，连体楼单独画轮廓。
 * 校准只改这里的坐标和道路，存档仍使用 id。 */
(function(global) {
  'use strict';
  const NLGG = global.NLGG;
  const nodes = [], aliases = Object.create(null);
  const campusBounds = [
    {id:'nw',name:'西北校区',color:'#155da2',label:[175,710],poly:[[34,497],[530,177],[664,321],[679,414],[809,357],[931,616],[755,670],[830,842],[818,883],[683,929],[543,984],[438,955],[334,901],[233,751],[64,663]]},
    {id:'se',name:'东南校区',color:'#086c57',label:[1080,518],poly:[[755,670],[931,616],[986,708],[1111,564],[1275,617],[1303,427],[1456,405],[1566,565],[1680,817],[1723,831],[1765,974],[1189,1143],[1030,1221],[923,1001],[818,883],[830,842]]},
    {id:'e',name:'东校区',color:'#a64915',label:[1682,316],poly:[[1456,405],[1565,415],[1746,307],[1840,291],[1907,325],[1897,466],[2022,535],[2047,620],[2047,888],[1765,974],[1723,831],[1680,817],[1566,565]]}
  ];
  function spot(legend,id,name,type,campus,x,y,w,h,opts={}) {
    const slant=opts.slant ?? (type==='dorm'||type==='teach'?Math.min(11,w*.14):0);
    const l=x-w/2,r=x+w/2,t=y-h/2,b=y+h/2;
    const poly=opts.poly || (slant?[[l,t+slant],[r,t-slant],[r,b-slant],[l,b+slant]]:null);
    let rect=[l,t,w,h];
    if(poly){
      const xs=poly.map(p=>p[0]),ys=poly.map(p=>p[1]);
      rect=[Math.min(...xs),Math.min(...ys),Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys)];
    }
    const s={id,buildingId:id,nodeId:id,name,type,campus,legend,x,y,anchor:[x,y],
      rect,poly,shape:poly?'poly':type==='field'?'ellipse':'rect',
      short:opts.short||name,aliases:opts.aliases||[],college:opts.college||'',note:opts.note||'',
      open:opts.open||['morning','afternoon','evening'],tags:opts.tags||[],
      desc:[opts.college,opts.note,legend?'手绘图 '+legend+' 号':name].filter(Boolean).join(' · '),
      via:opts.via,activityAt:opts.activityAt,callout:opts.callout};
    nodes.push(s);
    for(const k of [id,name,...s.aliases]) aliases[k]=id;
    return s;
  }
  const cn=n=>n<10?'一二三四五六七八九'[n-1]:(n>=20?'二十':'十')+(n%10?cn(n%10):'');
  // 楼号、图例、中心、宽高、可选轮廓
  [
    [1,10,425,565,52,33],[2,9,393,531,52,38],[3,11,459,603,53,36],
    [4,12,509,633,54,38],[5,8,361,494,53,37],[6,7,327,455,53,40],
    [7,18,491,754,71,44],[8,17,457,707,49,41],[9,19,425,777,47,39],[10,16,404,723,48,42],
    [11,46,1615,837,65,36],[12,44,1597,794,65,38],[13,43,1576,747,65,41],
    [14,42,1500,774,66,42],[15,40,1481,728,66,41],[16,41,1558,704,67,39],
    [17,39,1539,663,67,42],[18,47,1632,880,66,39],
    [19,50,1669,942,38,55,[[1651,897],[1671,890],[1689,932],[1689,963],[1654,976],[1654,935],[1660,932],[1651,924]]],
    [20,49,1634,962,40,41,[[1592,919],[1607,913],[1620,944],[1654,935],[1654,976],[1618,988],[1617,954],[1593,957]]],
    [21,48,1589,979,48,43,[[1549,940],[1561,935],[1574,967],[1617,954],[1618,990],[1566,1004],[1551,977]]],
    [22,61,1884,571,86,39],[23,62,1907,621,86,40],[24,65,1926,667,85,41],[25,67,1947,728,86,40]
  ].forEach(([n,k,x,y,w,h,poly])=>{
    const d=spot(k,'d'+n,n+'#学生公寓','dorm',n<=10?'nw':n<=21?'se':'e',x,y,w,h,
      {short:n+'#',aliases:['dorm_'+n,n+'号学生公寓',n+'#宿舍',cn(n)+'号公寓'],poly,
       note:n>=19&&n<=21?'连体公寓按图例分翼，分界待校准':n===22?'图例 61，紧邻学生餐厅前排':'',
       via:({1:[461,514],7:[536,742],8:[458,675],9:[448,790],10:[425,747],11:[1661,821],12:[1642,778],13:[1625,739],
       14:[1452,793],15:[1435,748],16:[1607,697],17:[1588,655],18:[1641,914],19:[1641,914],20:[1600,922],21:[1560,931],
       22:[1846,599],23:[1865,647],24:[1883,691],25:[1904,743]})[n]});
    d.dormId=d.id;
  });
  const colleges={
    1:'继续教育学院、范蠡商学院',2:'生化学院综合实验教学中心',4:'招生服务大厅',
    5:'土木工程学院',6:'智能制造学院',7:'建筑学院',8:'数字媒体与艺术设计学院',
    9:'生物与化学工程学院',10:'马克思主义学院',11:'张仲景国医国药学院',12:'信息工程学院',
    13:'信息化建设与管理中心',14:'计算机与软件学院',17:'数理学院',19:'外国语学院',20:'传媒学院',22:'教师教育学院'
  };
  const oldTeach={1:'nw_teach1',10:'se_teach3',12:'se_teach4',14:'se_teach14',22:'e_teach5'};
  [
    [1,4,331,390,80,40],[2,5,433,357,75,38],[3,6,273,442,33,67],[4,3,528,309,101,48],
    [5,20,508,801,78,44],[6,23,538,870,76,44],[7,24,634,841,78,45],[8,21,594,784,73,48],
    [9,28,909,802,82,45],[10,31,935,854,80,45],[11,34,958,906,82,44],
    [12,29,1091,750,65,43],[13,32,1112,801,68,43],[14,30,1197,714,71,44],[15,33,1221,767,70,43],
    [16,66,1745,792,40,53],[17,63,1719,717,62,40],[18,55,1659,674,28,49],
    [19,57,1723,666,65,35],[20,59,1809,630,70,36],[21,58,1806,570,37,52],
    [22,56,1715,586,112,36],[23,54,1629,627,29,43]
  ].forEach(([n,k,x,y,w,h])=>{
    const id=oldTeach[n]||'teach_'+n;
    spot(k,id,n+'#教学楼','teach',n<=8?'nw':n<=15?'se':'e',x,y,w,h,{
      aliases:['teach_'+n,n+'号教学楼',...({1:['第一教学楼'],10:['第十教学楼'],12:['第十二教学楼'],22:['第二十二教学楼']})[n]||[]],
      short:n+'教',college:colleges[n],activityAt:n<=8?'nw_teach1':n<=15?'se_teach14':'e_teach5',
      slant:[3,16,18,21,23].includes(n)?-6:undefined,
      via:({1:[375,376],2:[396,368],3:[248,451],4:[474,348],5:[552,788],6:[556,834],7:[627,815],8:[572,810],
        9:[850,821],10:[873,873],11:[897,925],12:[1135,740],13:[1157,794],14:[1135,740],15:[1165,816],
        16:[1703,797],17:[1670,747],18:[1637,708],19:[1682,620],20:[1865,647],21:[1819,546],22:[1757,621],23:[1604,639]})[n]
    });
  });
  const proxy='游戏功能点，图中未单列';
  spot(1,'nw_admin','行政楼','service','nw',414,285,45,37,{activityAt:'se_center'});
  spot(2,'nw_hall','中込会馆','service','nw',524,257,59,45,{college:'国际交流合作中心'});
  spot(13,'nw_lib','领创空间','lib','nw',451,465,82,51,{note:'兼容原西北自习点',aliases:['西北图书馆'],slant:10});
  spot(14,'nw_club','毕业大厅','club','nw',518,542,61,97,{note:'兼容原西北社团点',open:['afternoon','evening']});
  spot(15,'nw_canteen1','学苑餐厅','canteen','nw',394,668,79,44,{slant:18,aliases:['西北食堂']});
  spot(22,'nw_workshop','实习车间','lab','nw',457,844,32,89,{poly:[[430,809],[448,796],[483,872],[463,889]],activityAt:'se_lab'});
  spot(25,'nw_industry','国家产教融合大楼','lab','nw',725,815,66,77,{short:'产教融合',activityAt:'se_lab'});
  spot(26,'nw_experts','专家公寓','service','nw',662,700,116,31,{slant:8});
  spot(27,'nw_hospital','学术交流中心（校医院）','service','nw',661,644,86,60,{short:'校医院',aliases:['校医院','学术交流中心']});
  spot(69,'nw_staff','教工三村','service','nw',793,527,180,202,{poly:[[680,428],[803,365],[902,593],[760,641]],via:[754,668]});
  spot(35,'se_lab','汇森实验大楼','lab','se',1021,1046,81,75,{short:'汇森实验楼',aliases:['计算中心'],slant:10});
  spot(36,'se_lib','图书馆','lib','se',1265,1012,78,81,{aliases:['图书馆·中心馆'],slant:9,via:[1314,988]});
  spot(37,'se_gym','体育馆','field','se',1443,998,163,86,{slant:22,activityAt:'se_stadium'});
  spot(38,'se_staff','教工四村','service','se',1460,561,98,158,{poly:[[1419,484],[1505,484],[1518,586],[1490,598],[1496,691],[1463,696],[1451,615],[1420,619]],via:[1419,584]});
  spot(45,'se_canteen2','南苑餐厅','canteen','se',1528,863,69,81,{slant:-10,aliases:['东南食堂'],via:[1488,871]});
  spot(51,'talent_1','1#人才公寓','service','e',1633,493,111,132,{slant:21});
  spot(52,'talent_2','2#人才公寓','service','e',1747,459,109,132,{slant:21});
  spot(53,'talent_3','3#人才公寓','service','e',1844,429,60,142,{slant:11});
  spot(60,'e_canteen3','学生餐厅','canteen','e',1864,540,83,33,{poly:[[1826,529],[1887,511],[1904,536],[1835,562]],aliases:['东区食堂'],via:[1819,546]});
  spot(64,'e_club','大学生活动中心','club','e',1842,727,44,67,{short:'活动中心',slant:-8,activityAt:'nw_club'});
  spot(68,'e_logistics','后勤附属用房','service','e',1836,808,63,37,{short:'后勤',slant:10});
  spot(null,'nw_gate','北大门','gate','nw',375,324,46,37,{activityAt:'se_gate',via:[375,324],callout:[245,242,116,56]});
  spot(null,'se_gate','东门','gate','se',1703,928,26,41,{note:'东门指示处，入口待校准',aliases:['南门'],via:[1703,928],callout:[1691,948,78,52]});
  spot(null,'e_gate','东校区大门','gate','e',1733,831,46,18,{note:'16 教旁，按气泡尖端估位',activityAt:'se_gate',via:[1733,831],callout:[1680,853,187,48]});
  spot(null,'nw_field','西北校区操场','field','nw',615,508,109,142,{short:'西北操场',aliases:['西北运动场']});
  spot(null,'se_stadium','东南校区操场','field','se',1406,841,125,146,{short:'东南操场',aliases:['东运动场'],via:[1375,754]});
  spot(null,'e_field','东校区操场','field','e',1972,811,78,95,{short:'东区操场',aliases:['东区运动场']});
  spot(null,'se_auditorium','第三报告厅','service','se',1203,1052,40,51,{note:'图 1 标注图书馆西侧楼梯，待校准',activityAt:'se_teach14'});
  spot(null,'se_center','13教旁事务点（游戏）','service','se',1063,824,20,21,{short:'事务',note:proxy,aliases:['学生事务大厅'],open:['morning','afternoon']});
  spot(null,'e_lib','东区自习点（游戏）','lib','e',1772,678,27,25,{short:'自习',note:proxy,aliases:['东区图书馆']});
  spot(null,'e_lab','东区实训点（游戏）','lab','e',1714,753,20,20,{short:'实训',note:proxy,aliases:['东区实训楼']});
  spot(null,'link_nw_se','西北–东南通道','link',null,754,668,32,32,{short:'通道',via:[754,668]});
  spot(null,'link_se_e','东南–东区通道','link',null,1681,804,28,28,{short:'通道',via:[1681,804]});
  // 每行一条连续道路。共用顶点即路口，桥仅在显式连接处通行。
  const roadPaths=[];
  function road(id,name,campus,...points){roadPaths.push({id,name,type:'road',campus,points});}
  road('north','北大门内路','nw',[375,324],[375,350],[375,376],[396,368],[406,425],[411,473],[422,489],[461,514],[494,558],[531,603],[552,601],[577,652]);
  road('west','西侧步道','nw',[375,324],[281,383],[228,409],[248,451],[281,512],[314,571],[347,633]);
  road('dormNorth','西北公寓北侧','nw',[281,512],[298,431],[355,422],[406,425]);
  road('north2','教学区路','nw',[375,324],[437,277],[474,348],[510,445],[560,549],[588,616],[577,652]);
  road('track','操场北侧','nw',[411,473],[510,445],[630,411],[670,499],[707,575],[754,668]);
  road('northPath','西北公寓西侧','nw',[298,431],[312,503],[348,547],[383,580],[415,593],[469,629],[531,603]);
  road('westBridge','学术交流中心桥','nw',[707,575],[648,594],[588,616],[577,652],[603,684],[683,683],[727,674],[754,668]);
  road('dormLane','学苑餐厅侧路','nw',[347,633],[384,613],[415,593],[458,675],[505,706],[536,742],[552,788],[572,810],[627,815],[694,789],[722,768]);
  road('bend','临河弯道','nw',[577,652],[550,699],[536,742]);
  road('workshop','实习车间侧路','nw',[384,613],[354,661],[368,699],[377,740],[403,758],[425,747],[465,735],[505,706]);
  road('southWalk','公寓间步道','nw',[425,747],[448,790],[472,842],[556,834],[572,810]);
  road('bridge','西北校区出口','se',[807,772],[781,715],[754,668]);
  road('campusWalk','产教融合楼侧路','nw',[722,768],[735,729],[727,674]);
  road('main','教工三村南侧','se',[754,668],[838,642],[931,616],[975,720]);
  road('middle','教学区主路','se',[807,772],[909,740],[975,720],[1009,709],[1113,677],[1199,650],[1283,625],[1360,601],[1419,584]);
  road('hslab','实验楼西路','se',[807,772],[850,821],[873,873],[897,925],[946,1021],[1033,1211]);
  road('lake','湖西路','se',[1009,709],[1040,778],[1067,839],[1104,918],[1158,1033],[1207,1137]);
  road('linkSouth','教学楼南侧步道','se',[1067,839],[1114,839],[1165,816]);
  road('teaching','14教西路','se',[1113,677],[1135,740],[1157,794],[1165,816],[1206,910]);
  road('sport','操场北侧路','se',[1165,816],[1243,793],[1278,782],[1329,765],[1375,754],[1428,738]);
  road('dormSouth','南苑餐厅西路','se',[1419,584],[1404,654],[1428,738],[1435,748],[1452,793],[1488,871],[1519,941],[1566,1032]);
  road('lib','图书馆与体育馆连桥','se',[1158,1033],[1190,1023],[1203,996],[1279,949],[1314,988],[1350,978],[1410,962],[1519,941],[1560,931],[1600,922],[1641,914],[1681,904],[1703,928]);
  road('ring','南侧沿河路','se',[1033,1211],[1207,1137],[1368,1092],[1566,1032],[1703,991],[1703,928]);
  road('seDorm','东南公寓步道','se',[1588,655],[1607,697],[1625,739],[1642,778],[1661,821],[1681,904]);
  road('village','教工四村支路','se',[1588,655],[1565,607],[1537,547],[1518,551],[1465,567],[1419,584]);
  road('access','东南校区出口','se',[1661,821],[1681,804]);
  road('gate','东校区入口','e',[1681,804],[1703,797],[1733,831],[1795,840],[1877,814],[1910,779]);
  road('classEast','东校区教学区西路','e',[1703,797],[1670,747],[1637,708],[1604,639],[1584,607],[1565,565],[1528,503]);
  road('talent','人才公寓南路','e',[1584,607],[1640,588],[1705,551],[1760,533],[1819,518],[1880,510]);
  road('eastCanteen','学生餐厅西路','e',[1819,518],[1819,546],[1846,599],[1865,647],[1883,691],[1904,743],[1910,779],[1951,866],[1965,906]);
  road('northTeach','22 教东侧','e',[1760,533],[1784,593],[1769,609]);
  road('eastOuter','东区公寓环路','e',[1880,510],[1918,532],[1947,587],[1972,640],[2005,719],[1997,744],[1946,759],[1910,779]);
  road('eastLane','活动中心步道','e',[1703,797],[1711,774],[1740,752],[1779,763],[1824,762],[1904,743]);
  road('eastWalk','东区教学楼间步道','e',[1670,747],[1682,620],[1757,621],[1769,609],[1832,600],[1846,599]);
  road('eastWalk2','东区楼间支路','e',[1769,609],[1760,644],[1762,658],[1776,700],[1779,763]);
  // 出入口与路网。固定入口优先，其余限本校区就近连接，不允许自动跨河、跨区吸附。
  const waypoints=[],roadEdges=[],index=new Map(),adj=new Map();
  function vertex(p,campus){
    const id='p'+p.join('_');
    if(!index.has(id)){
      const v={id,x:p[0],y:p[1],campus};
      index.set(id,v); waypoints.push(v);adj.set(id,[]);
    }
    return id;
  }
  for(const r of roadPaths){
    const ids=r.points.map(p=>vertex(p,r.campus));
    ids.slice(1).forEach((b,i)=>{
      const a=ids[i],v=index.get(a),w=index.get(b),len=Math.hypot(v.x-w.x,v.y-w.y);
      roadEdges.push([a,b]); adj.get(a).push([b,len]); adj.get(b).push([a,len]);
    });
  }
  const byId=Object.fromEntries(nodes.map(n=>[n.id,n]));
  for(const h of nodes){
    const dist=w=>Math.hypot(h.x-w.x,h.y-w.y);
    const w=h.via?index.get('p'+h.via.join('_')):waypoints.filter(w=>w.campus===h.campus).sort((a,b)=>dist(a)-dist(b))[0];
    if(!w) throw Error('地图缺少入口 '+h.id);
    h.waypoint=w.id;
  }
  const links={link_nw_se:byId.link_nw_se.waypoint,link_se_e:byId.link_se_e.waypoint};
  const trees=new Map();
  function from(start){
    if(trees.has(start))return trees.get(start);
    const prev={},d={[start]:0},q=new Set([start]);
    while(q.size){
      let a;
      for(const v of q)if(!a||d[v]<d[a])a=v;
      q.delete(a);
      for(const [b,len] of adj.get(a)){
        if(d[b]===undefined||d[a]+len<d[b]){
          d[b]=d[a]+len; prev[b]=a; q.add(b);
        }
      }
    }
    trees.set(start,prev);return prev;
  }
  function pixelPath(a,b){
    const u=byId[aliases[a]],v=byId[aliases[b]];
    if(!u||!v)return null;
    if(u===v)return {points:[u.anchor],wpIds:[],length:0,crossCampus:false,viaLinks:[]};
    const prev=from(u.waypoint),wpIds=[v.waypoint];
    while(wpIds[0]!==u.waypoint){
      const p=prev[wpIds[0]];
      if(!p)throw Error('道路不连通 '+a+' → '+b);
      wpIds.unshift(p);
    }
    const points=[u.anchor];let length=0;
    function append(p){
      const q=points[points.length-1],len=Math.hypot(p[0]-q[0],p[1]-q[1]);
      if(len){points.push(p);length+=len;}
    }
    wpIds.forEach(id=>{const w=index.get(id);append([w.x,w.y]);}); append(v.anchor);
    const viaLinks=wpIds.flatMap(id=>Object.keys(links).filter(k=>links[k]===id && k!==u.id && k!==v.id));
    return {points,wpIds,length,viaLinks,crossCampus:!!(u.campus&&v.campus&&u.campus!==v.campus)};
  }
  // 按路网折线长度折算。使用旧版 22# 到 1 教的步行时间确定比例，非实测米数。
  const pixelsPerMinute=54.5;
  const edges=[];
  for(let i=0;i<nodes.length;i++)for(const b of nodes.slice(i+1)){
    const a=nodes[i],link=a.type==='link'?a:b.type==='link'?b:null;
    const other=link===a?b:a;
    if(!link && a.campus!==b.campus)continue;
    if(link && other.campus && !link.id.split('_').slice(1).includes(other.campus))continue;
    const distance=pixelPath(a.id,b.id).length;
    const type=link && other.campus && other.campus!=='se'?'road':'walk';
    edges.push({a:a.id,b:b.id,distance,type,cost:Math.max(1,Math.ceil(distance/pixelsPerMinute))});
  }
  const MAP={version:3,canvas:{width:2048,height:1346,padding:12,speed:pixelsPerMinute},
    costRules:{walkMin:1,walkMax:45,roadMin:1,roadMax:45},
    clock: {
      startMinute: 8 * 60,
      weekdayNames: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'],
      // 阶段3：每个时段从几点开始（周末槽从 09:00 起），以及单个时段最多累计的分钟
      slotStarts: { morning: 8 * 60, afternoon: 14 * 60, evening: 19 * 60, weekend: 9 * 60 },
      slotSpan: 240
    },
    campusBounds, campusRects:campusBounds.map(({id,poly})=>{
      const xs=poly.map(p=>p[0]),ys=poly.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys);
      return {id,x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y};
    }),
    spawn:{defaultNode:'se_gate'},
    nodeTypes: {
      dorm:    { glyph: 'dorm',    label: '宿舍楼',   radius: 15 },
      teach:   { glyph: 'teach',   label: '教学楼',   radius: 17 },
      lib:     { glyph: 'lib',     label: '图书馆',   radius: 19 },
      canteen: { glyph: 'canteen', label: '食堂',     radius: 17 },
      field:   { glyph: 'field',   label: '运动场',   radius: 30 },
      club:    { glyph: 'club',    label: '活动中心', radius: 17 },
      lab:     { glyph: 'lab',     label: '实验中心', radius: 17 },
      service: { glyph: 'service', label: '校园地标', radius: 16 },
      gate:    { glyph: 'gate',    label: '校门',     radius: 16 },
      link:    { glyph: 'link',    label: '校区通道', radius: 13 }
    },
    coreTypes:['dorm','teach','lib','canteen','field'],
    nodes,edges,buildingSpots:nodes,dormSpots:nodes.filter(h=>h.type==='dorm'),
    roadPaths,waypoints,roadEdges,links,aliases,pixelPath,pixelsPerMinute,
    sourceNotes:['按两张校图核对。手绘图的图例编号与楼号分开。校区分界、楼间支路和出入口为示意。','距离使用原图像素，按路网比例折算游戏分钟。']
  };
  NLGG.data.mapData=MAP;
  NLGG.meta.loaded.push('mapData');
})(window);
