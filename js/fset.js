/* 予報の「頼み方」の一覧（地点・項目・モデル・日数）。
   ページ（ブラウザ）と、予報を事前に作る tools/build-forecast.mjs（Node）が、同じこのファイルを使う。
   ここが食い違うと、事前に作ったデータがページで使えなくなるので、項目や日数はここだけで変える。
   通信はしない（通信は js/api.js） */
(function(root){'use strict';
const H=3600e3;
const MODELS=['best_match','jma_seamless','ecmwf_ifs025','gfs_seamless','icon_seamless'];
const PL=[925,850,700,600];
const PLV=PL.flatMap(p=>[`wind_speed_${p}hPa`,`wind_direction_${p}hPa`,`geopotential_height_${p}hPa`]);
const BASEV=['temperature_2m','precipitation','weather_code','wind_speed_10m','wind_direction_10m','wind_gusts_10m','precipitation_probability'];
const AUTO={timezone:'auto',wind_speed_unit:'ms'},JST={timezone:'Asia/Tokyo',wind_speed_unit:'ms'};
const pt=s=>({lat:s.lat,lon:s.lon,elev:s.elev});

/* ---------- WEATHER の標準の場所 ---------- */
const PRESETS=[
  /* 並び順＝最初に開いたときの一覧の順（ユーザー指定：札幌→藻岩山→手稲山→漁岳→ニセコアンヌプリ→羊蹄山→十勝岳→旭岳） */
  /* 街 */
  {id:'d15',name:'札幌',act:'town',lat:43.0621,lon:141.3544,elev:21},
  /* 登山 */
  {id:'d7',name:'藻岩山',act:'mtn',lat:43.0222,lon:141.3221,elev:531},
  {id:'d8',name:'手稲山',act:'mtn',lat:43.0767,lon:141.1926,elev:1023},
  {id:'d9',name:'漁岳',act:'mtn',lat:42.8211,lon:141.2355,elev:1318},
  {id:'d10',name:'ニセコアンヌプリ',act:'mtn',lat:42.875,lon:140.6589,elev:1308},
  {id:'d1',name:'羊蹄山',act:'mtn',lat:42.8267,lon:140.8114,elev:1898},
  {id:'d4',name:'十勝岳',act:'mtn',lat:43.4178,lon:142.6863,elev:2077},
  {id:'d3',name:'旭岳',act:'mtn',lat:43.6635,lon:142.8541,elev:2291},
  {id:'d2',name:'余市岳',act:'mtn',lat:43.0327,lon:141.0198,elev:1488},
  {id:'d5',name:'積丹岳',act:'mtn',lat:43.2706,lon:140.4804,elev:1255},
  {id:'d6',name:'暑寒別岳',act:'mtn',lat:43.7159,lon:141.5229,elev:1492},
  {id:'d11',name:'中山峠',act:'mtn',lat:42.8571,lon:141.0978,elev:834},
  {id:'d17',name:'白老岳',act:'mtn',lat:42.6835,lon:141.183,elev:968},
  /* 水辺 */
  {id:'d12',name:'美国漁港海岸緑地広場',act:'kayak',water:'sea',lat:43.2995,lon:140.604,elev:0},
  {id:'d13',name:'雷電岬',act:'kayak',water:'sea',lat:42.9226,lon:140.3915,elev:0},
  {id:'d14',name:'雄冬岬',act:'kayak',water:'sea',lat:43.7185,lon:141.328,elev:0},
  {id:'d16',name:'支笏湖温泉',act:'kayak',water:'lake',lat:42.7793,lon:141.385,elev:248},
  {id:'d18',name:'かなやま湖',act:'kayak',water:'lake',lat:43.1479,lon:142.4881,elev:335},
];
/* 標準の山の登山口（代表的な1か所）。位置は国土地理院・OpenStreetMap、標高は国土地理院で確認 */
const PRESET_TH={
  d1:{n:'真狩コース登山口',lat:42.7937,lon:140.7855,elev:351},
  d2:{n:'キロロリゾート（山麓）',lat:43.0674,lon:140.9904,elev:566},
  d3:{n:'旭岳温泉',lat:43.6528,lon:142.7962,elev:1119},
  d4:{n:'望岳台',lat:43.4459,lon:142.6501,elev:950},
  d6:{n:'暑寒荘',lat:43.771,lon:141.5087,elev:316},
  d7:{n:'旭山記念公園',lat:43.039,lon:141.3122,elev:116},
  d8:{n:'平和の滝',lat:43.0535,lon:141.222,elev:226},
  d10:{n:'五色温泉',lat:42.8738,lon:140.6375,elev:741},
};

/* ---------- SCOPE の地点 ---------- */
/* 星空の％を出す地域。[名前, 印の緯度, 印の経度, 代表地点[緯度,経度]...] */
const SAREA=[
  ['宗谷',45.15,142.05,[45.42,141.67],[44.94,142.58]],
  ['留萌',44.35,141.55,[43.94,141.64],[44.88,141.74]],
  ['上川北部',44.45,142.40,[44.35,142.46],[44.48,142.35]],
  ['オホーツク',44.00,143.55,[44.02,144.27],[44.36,143.35],[43.80,143.89]],
  ['上川',43.68,142.66,[43.77,142.37],[43.90,142.57]],
  ['空知',43.72,141.78,[43.20,141.76],[43.72,142.04]],
  ['石狩',43.20,141.38,[43.06,141.35],[43.40,141.43]],
  ['後志',42.88,140.62,[42.90,140.76],[43.19,141.00]],
  ['胆振',42.45,141.32,[42.63,141.60],[42.55,140.84]],
  ['日高',42.45,142.45,[42.35,142.37],[42.88,142.44]],
  ['十勝',42.95,143.20,[42.92,143.20],[43.00,142.85]],
  ['釧路',43.07,144.42,[42.98,144.38],[43.49,144.46]],
  ['根室',43.40,145.20,[43.33,145.58],[43.55,144.97]],
  ['檜山',42.05,140.02,[41.87,140.13],[42.43,140.01]],
  ['渡島',41.76,140.80,[41.77,140.73],[42.25,140.27]],
  /* 星を見る名所（街明かりが少ないところ） */
  ['利尻礼文',45.22,141.00,[45.18,141.24],[45.38,141.03]],
  ['知床',44.15,145.05,[44.07,144.99],[44.02,145.19]],
  ['摩周',43.65,144.28,[43.57,144.53],[43.62,144.33]],
  ['陸別',43.45,143.55,[43.47,143.74]],
  ['富良野',43.12,142.35,[43.34,142.38],[43.59,142.47]],
  ['積丹',43.42,140.35,[43.34,140.47]],
  ['襟裳',41.90,143.25,[41.98,143.14]],
  ['奥尻',42.45,139.35,[42.17,139.51]],
];
/* 絶景チャンスの場所 */
const VSP=[
  {n:'トマム（雲海テラス）',lat:43.067,lon:142.633,k:['unkai']},
  {n:'屈斜路湖・津別峠',lat:43.62,lon:144.3,k:['unkai']},
  {n:'層雲峡・黒岳',lat:43.72,lon:142.95,k:['unkai','muhyo']},
  {n:'摩周湖',lat:43.57,lon:144.53,k:['unkai','star']},
  {n:'旭川',lat:43.77,lon:142.37,k:['dd','muhyo']},
  {n:'名寄',lat:44.35,lon:142.46,k:['dd','muhyo']},
  {n:'陸別',lat:43.47,lon:143.74,k:['dd','star']},
  {n:'美瑛の丘',lat:43.59,lon:142.47,k:['asa','yuu','star','muhyo']},
  {n:'札幌（藻岩山）',lat:43.02,lon:141.32,k:['yuu','asa']},
  {n:'小樽（日本海）',lat:43.19,lon:141.0,k:['yuu']},
  {n:'知床ウトロ',lat:44.07,lon:144.99,k:['yuu']},
  {n:'根室・納沙布岬',lat:43.385,lon:145.81,k:['asa']},
  {n:'函館山',lat:41.76,lon:140.70,k:['yuu']},
  {n:'襟裳岬',lat:41.93,lon:143.25,k:['asa','star']},
];
const SMODELS=['jma_seamless','ecmwf_ifs025','gfs_seamless'];

/* ---------- 頼み方。keep＝使い回す時間、pre＝事前に作ったファイルの名前 ---------- */
const isM=s=>s.act==='mtn';
const Q={
  /* 週間一覧。上空の風は山だけ（山と、それ以外は、別々に頼む） */
  ov:(l,nd)=>({pts:l.map(pt),hourly:[...BASEV,'cloud_cover','relative_humidity_2m',...(isM(l[0])?PLV:[])],daily:'sunrise,sunset',q:{...AUTO,past_days:2,forecast_days:nd===14?15:8},keep:H,pre:nd===14?null:'wx-ov',partial:true}),
  /* 週間一覧の、4つのモデルの一致度 */
  rel:l=>({pts:l.map(pt),hourly:['temperature_2m','precipitation','wind_speed_10m',...(isM(l[0])?PL.flatMap(p=>[`wind_speed_${p}hPa`,`geopotential_height_${p}hPa`]):[])],models:MODELS.slice(1),q:{...AUTO,forecast_days:8},keep:3*H,pre:'wx-rel',partial:true}),
  /* 詳しい予報 */
  detail:s=>({pts:[pt(s)],hourly:[...BASEV,'freezing_level_height','snow_depth',...(isM(s)?PLV:[])],daily:'sunrise,sunset',models:MODELS,q:{...AUTO,past_days:2,forecast_days:8},keep:H,pre:/^d\d+$/.test(s.id||'')?'wx-'+s.id:null}),
  /* 登山口 */
  th:(t,id)=>({pts:[pt(t)],hourly:['temperature_2m','precipitation','weather_code','wind_speed_10m','wind_direction_10m'],daily:'sunrise,sunset',models:MODELS,q:{...AUTO,past_days:2,forecast_days:8},keep:H,pre:/^d\d+$/.test(id||'')?'wx-'+id:null}),
  /* 地図で押した地点 */
  point:s=>({pts:[pt(s)],hourly:[...BASEV,...PLV],daily:'sunrise,sunset',q:{...AUTO,past_days:2,forecast_days:8},keep:H}),
  /* SCOPE で地点を押したときの、時間ごとの予報 */
  spot:s=>({pts:[pt(s)],hourly:['temperature_2m','precipitation','snowfall','weather_code','wind_speed_10m','wind_direction_10m','wind_gusts_10m'],q:{...JST,past_days:1,forecast_days:4},keep:H}),
  /* FORECAST の「まちの天気」 */
  town:t=>({pts:[t.e==null?{lat:t.lat,lon:t.lon}:{lat:t.lat,lon:t.lon,elev:t.e}],hourly:['temperature_2m','precipitation','weather_code','cloud_cover','wind_speed_10m','wind_direction_10m','wind_gusts_10m','precipitation_probability'],daily:'sunrise,sunset',models:MODELS,q:{...JST,past_days:1,forecast_days:8},keep:H}),
  /* 海の波 */
  sea:(l,fd)=>({base:'sea',pts:l.map(s=>({lat:s.lat,lon:s.lon})),hourly:['wave_height'],q:{timezone:'auto',past_days:2,forecast_days:fd||8},keep:H,pre:(fd||8)>8?null:'wx-sea',partial:true}),
  /* SKI RESORT の一覧（山の中腹の標高）と、山頂・山麓の詳しい予報 */
  ski:l=>({pts:l.map(o=>({lat:o.lat,lon:o.lon,elev:o.el?Math.round((o.el[0]+o.el[1])/2):200})),hourly:['temperature_2m','precipitation','wind_speed_10m','wind_speed_925hPa','wind_speed_850hPa','wind_speed_700hPa','geopotential_height_925hPa','geopotential_height_850hPa','geopotential_height_700hPa','cloud_cover','weather_code'],q:{...JST,past_days:2,forecast_days:6},keep:2*H,pre:'ski',partial:true}),
  skid:o=>{const b=o.el?o.el[0]:200,t=o.el?o.el[1]:b+200;return {pts:[t,b].map(e=>({lat:o.lat,lon:o.lon,elev:Math.round(e)})),hourly:['temperature_2m','apparent_temperature','precipitation','precipitation_probability','weather_code','wind_speed_10m','wind_direction_10m','wind_gusts_10m','wind_speed_925hPa','wind_direction_925hPa','wind_speed_850hPa','wind_direction_850hPa','wind_speed_700hPa','wind_direction_700hPa','geopotential_height_925hPa','geopotential_height_850hPa','geopotential_height_700hPa','snow_depth','freezing_level_height','visibility'],daily:'sunrise,sunset',q:{...JST,forecast_days:7},keep:H};},
  /* SCOPE の星空（3モデル・3夜先まで）と絶景 */
  star:()=>({pts:SAREA.flatMap(a=>a.slice(3)).map(p=>({lat:p[0],lon:p[1]})),hourly:['cloud_cover_low','cloud_cover_mid','cloud_cover_high'],models:SMODELS,q:{timezone:'Asia/Tokyo',past_days:1,forecast_days:5},keep:3*H,pre:'scope-star'}),
  view:()=>({pts:VSP.map(s=>({lat:s.lat,lon:s.lon})),hourly:['temperature_2m','relative_humidity_2m','cloud_cover','cloud_cover_low','cloud_cover_mid','cloud_cover_high','wind_speed_10m','visibility'],daily:'sunrise,sunset',q:{...JST,forecast_days:4},keep:3*H,pre:'scope-view'}),
};
/* 消費量（何回分と数えられるか）＝地点数×max(1, 項目数×モデル数÷10)×max(1, 日数÷7) */
function cost(r){
  const q=r.q||{},v=(r.hourly?r.hourly.length:0)+(r.dailyN||0),m=r.models?r.models.length:1;
  const days=q.start_date?(Date.parse(q.end_date)-Date.parse(q.start_date))/864e5+1:(q.past_days||0)+(q.forecast_days??7);
  return r.pts.length*Math.max(1,v*m/10)*Math.max(1,days/7);
}
/* 山とそれ以外に分ける（頼む項目が違うため） */
const groups=l=>[l.filter(isM),l.filter(s=>!isM(s))].filter(a=>a.length);
const API={H,MODELS,PL,PLV,BASEV,PRESETS,PRESET_TH,SAREA,VSP,SMODELS,Q,cost,groups};
if(typeof module!=='undefined'&&module.exports)module.exports=API;
root.NatureSet=API;
})(typeof window!=='undefined'?window:globalThis);
