/* 稜線（山頂の高さ）の風。WEATHER と SKI RESORT が、同じこの計算を使う（FORECAST の fcore.js にも同じ式がある。直すときは両方を直す）。
   925・850・700・600hPa の風を、その時刻の実際の高さ（ジオポテンシャル高度）で並べ、山頂の標高に合わせて按分する。
   いちばん低い気圧面より低い山は、地上10mの風。いちばん高い気圧面より高い山は、その面の風 */
(function(root){'use strict';
/* p＝[[高さm, 風速, 風向], …]（低い順）、e＝標高、w10＝地上10mの風 */
function at(p,e,w10){if(!p.length)return null;if(e<=p[0][0])return w10!=null?w10:p[0][1];
  for(let k=1;k<p.length;k++){if(e<=p[k][0]){const [z0,w0]=p[k-1],[z1,w1]=p[k];return w0+(w1-w0)*(e-z0)/((z1-z0)||1);}}return p[p.length-1][1];}
/* 風向き：標高にいちばん近い高さの風向き。いちばん低い気圧面より低い山は、地上の風向き */
function dir(p,e,d10){if(!p.length)return null;if(e<p[0][0])return d10;let b=p[0];for(const q of p)if(Math.abs(q[0]-e)<Math.abs(b[0]-e))b=q;return b[2];}
/* 1時間ごとの予報 h の i 番目から、[風速, 風向き] */
const LV=[925,850,700];
function wind(h,i,e){
  const g=k=>{const v=h[k]&&h[k][i];return v==null?null:v;},p=LV.map(q=>[g(`geopotential_height_${q}hPa`),g(`wind_speed_${q}hPa`),g(`wind_direction_${q}hPa`)]).filter(q=>q[0]!=null&&q[1]!=null).sort((a,b)=>a[0]-b[0]);
  return [at(p,e,g('wind_speed_10m')),dir(p,e,g('wind_direction_10m'))];
}
const API={at,dir,wind};if(typeof module!=='undefined'&&module.exports)module.exports=API;root.NatureRidge=API;
})(typeof window!=='undefined'?window:globalThis);
