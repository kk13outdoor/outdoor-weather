/* Nature SEASON の元データ集め（気象庁の公開ページ・国土地理院の標高タイル）。
   使い方: node fetch.mjs <作業フォルダ>   取ったものは作業フォルダに残り、次は足りない分だけ取る */
import fs from 'node:fs';import path from 'node:path';
const W=process.argv[2];if(!W)throw new Error('作業フォルダを指定');fs.mkdirSync(W,{recursive:true});
const B='https://www.data.jma.go.jp/stats/etrn/',H={headers:{'User-Agent':'season-map-build/1.0'}};
export const WANT='名寄 朱鞠内 上川 富良野 占冠 千歳 滝川 夕張 黒松内 喜茂別 遠軽 北見 羅臼 中標津 弟子屈 陸別 上士幌 新得 静内 八雲 今金'.split(' ');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function get(u,f,bin){const p=path.join(W,f);if(fs.existsSync(p)&&fs.statSync(p).size)return;
  for(let i=0;i<3;i++){try{const r=await fetch(u,H);if(r.status===404&&bin){fs.writeFileSync(p,'404');return;}if(!r.ok)throw new Error(r.status);fs.writeFileSync(p,Buffer.from(await r.arrayBuffer()));await sleep(80);return;}catch(e){await sleep(1500*(i+1));}}
  console.log('取れない',f);}
const jobs=[];const st=[];
for(let p=11;p<=24;p++)await get(`${B}select/prefecture.php?prec_no=${p}&block_no=&year=&month=&day=&view=`,`pref${p}.html`);
const seen=new Set();
for(let p=11;p<=24;p++){const t=fs.readFileSync(path.join(W,`pref${p}.html`),'utf8');
  for(const m of t.matchAll(/viewPoint\(([^)]*)\)/g)){const a=m[1].split(',').map(x=>x.trim().replace(/^'|'$/g,''));const k=p+'_'+a[1];
    if(seen.has(k)||a[1]==='bk_no')continue;seen.add(k);
    /* 気温を今も観測している地点を全部。m＝地図にいつも出す主な地点 */
    if(a[11]==='1'&&a[15]==='9999')st.push({k,p,b:a[1],s:a[0]==='s',m:a[0]==='s'||WANT.includes(a[2]),n:a[2],y:a[3],lat:+(+a[4]+a[5]/60).toFixed(4),lon:+(+a[6]+a[7]/60).toFixed(4),alt:+a[8]});}}
fs.writeFileSync(path.join(W,'stations.json'),JSON.stringify(st,null,1));console.log('地点',st.length,st.map(s=>s.n).join(' '));
const T=new Date(Date.now()+9*36e5),Y=T.getUTCFullYear();
for(const s of st){const v=s.s?'s':'a',q=`prec_no=${s.p}&block_no=${s.b}`;
  for(let m=1;m<=12;m++)jobs.push([`${B}view/nml_${s.s?'sfc':'amd'}_d.php?${q}&year=&month=${m}&day=&view=`,`n_${s.k}_${m}.html`]);
  for(const y of [Y-1,Y])for(let m=1;m<=12;m++)if(y<Y||m<=T.getUTCMonth()+1)jobs.push([`${B}view/daily_${v}1.php?${q}&year=${y}&month=${m}&day=&view=`,`d_${s.k}_${y}_${m}.html`]);
  if(s.s)jobs.push([`${B}view/nml_sfc_season.php?${q}&year=&month=&day=&view=`,`s_${s.k}.html`]);}
for(const n of ['sakura003_07','sakura004_07','phn_012','phn_014','sakura_kaika'])jobs.push([`https://www.data.jma.go.jp/sakura/data/${n}.html`,n+'.html']);
/* 標高タイル（z8、北海道の範囲） */
const tx=l=>Math.floor((l+180)/360*256),ty=a=>{const r=a*Math.PI/180;return Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*256);};
for(let x=tx(139.2);x<=tx(146.2);x++)for(let y=ty(45.7);y<=ty(41.2);y++)jobs.push([`https://cyberjapandata.gsi.go.jp/xyz/dem_png/8/${x}/${y}.png`,`dem_${x}_${y}.png`,1]);
console.log('件数',jobs.length);let i=0,d=0;
await Promise.all(Array.from({length:5},async()=>{while(i<jobs.length){const j=jobs[i++];await get(...j);if(++d%200===0)console.log(d);}}));console.log('完了');
