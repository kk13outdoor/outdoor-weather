/* 判定が変わっていないことの自動テスト：node tools/test/judge.mjs [比べる js フォルダ…]
   ◎△×・星空指数・新雪・雪崩の気象要因（weather.js）、SKI の A・B・C（ski.js）、SCOPE の星空％（scope.js）、FORECAST の目安◎△×と厳しさ（fcore.js）を、
   決まった予報データ（fix-*.json。2026/12/31 9:40 の実際の予報）と、それに大雨・強風・高温・夏などの変化をつけたデータに通し、
   前に記録した答え（judge-gold.json）と1つずつ比べる。基準の数字・計算式・記号・理由の言葉のどれが変わっても失敗になる。
   --write … いまの答えを記録し直す（判定の基準を、わざと変えたときだけ） */
import fs from 'fs';import path from 'path';import vm from 'vm';import crypto from 'crypto';import {fileURLToPath} from 'url';
process.env.TZ='Asia/Tokyo';
const HERE=path.dirname(fileURLToPath(import.meta.url)),JS=path.join(HERE,'..','..','js'),H=3600e3;
const rd=f=>JSON.parse(fs.readFileSync(path.join(HERE,f),'utf8')),WX=rd('fix-wx.json'),SK=rd('fix-ski.json'),ST=rd('fix-star.json');
const SKL=JSON.parse(fs.readFileSync(path.join(HERE,'..','..','data','ski.json'),'utf8')).list.map(o=>({id:o.id,n:o.n,lat:o.lat,lon:o.lon,el:o.el}));
const cut=(s,a,b,f)=>{const i=a?s.indexOf(a):0,j=s.indexOf(b,i+1);if(i<0||j<0)throw new Error(f+'：目印「'+(i<0?a:b)+'」がない');return s.slice(i,j);};
function world(dir,now){
  class D extends Date{constructor(...a){a.length?super(...a):super(now);}static now(){return now;}}
  const ls={getItem:()=>null,setItem(){},removeItem(){}};
  const w={Date:D,localStorage:ls,document:{querySelector:()=>null},console,URL,navigator:{},setTimeout,clearTimeout,AbortController,fetch(){throw new Error('通信しない');}};w.window=w;vm.createContext(w);
  const src=f=>fs.readFileSync(path.join(dir,f),'utf8'),has=f=>fs.existsSync(path.join(dir,f));
  for(const f of ['fset.js','ridge.js','api.js','store.js'])if(has(f))try{vm.runInContext(src(f),w);}catch(e){if(f!=='store.js'||!w.NatureUtil)throw e;}
  const W=vm.runInContext(cut(src('weather.js'),'','/* ---------- 一覧 ---------- */','weather.js')+'\nreturn {prep};})()',w);
  const S=vm.runInContext(cut(src('ski.js'),'','/* ---------- 期間と料金 ---------- */','ski.js')+'\nreturn {digest,hourly,win,WIN,ev,GR,set(o){if("days" in o)days=o.days;if("day" in o)day=o.day;if("wx" in o)wx=o.wx;if("sn" in o)sn=o.sn;if("am" in o)am=o.am;}};})()',w);
  if(!w.NatureSet)vm.runInContext(fs.readFileSync(path.join(JS,'fset.js'),'utf8'),w);   /* 地点の表がまだ別ファイルでなかった版 */
  const sc=src('scope.js'),line=(a)=>cut(sc,a,'\n','scope.js');
  const C=vm.runInContext(`(()=>{const {SAREA,SMODELS}=window.NatureSet||{};${['const WD=','const pad=','const J=','const ymd='].map(a=>line(a)+';').join('\n')}\n${cut(sc,'  /* その1時間に、雲に','  const CONF=','scope.js')}\nreturn {starPct};})()`,w);
  return {W,S,C};
}
/* 予報データに変化をつける。mon＝日付を何日ずらすか（夏の判定を見るため） */
const CASES=[['そのまま'],['雨雪3倍',{p:3}],['雨雪なし',{p:0}],['小雨',{p:.3,t:6}],['高温+8',{t:8}],['大雨の夏',{p:4,t:25,mon:200}],['夏',{t:22,mon:200}],['夏の強風',{t:22,w:2,mon:200}],['強風2倍',{w:2}],['弱風',{w:.45}],['極寒',{t:-12,w:1.3}],['雷',{code:95}],['晴れ',{p:0,w:.5,cl:.1,code:0}],['霧',{p:0,code:45}],['大雪と昇温',{p:2.2,t:4}]];
const NOW=Date.UTC(2026,11,31,1,0);
function bend(h,c={}){const o={};for(const k in h){const g=/^temperature/.test(k)?v=>v+(c.t||0):/^precipitation(_[a-z]+_seamless|$)/.test(k)&&!/prob/.test(k)?v=>v*(c.p??1):/^wind_(speed|gust)/.test(k)?v=>v*(c.w??1):/^cloud/.test(k)?v=>v*(c.cl??1):/^weather_code/.test(k)&&c.code!=null?(v,i)=>i%5===0||c.code!==95?c.code:v:null;o[k]=g?h[k].map((v,i)=>v==null?null:g(v,i)):h[k];}return o;}
const times=(F,mon)=>Array.from({length:F.n},(_,i)=>new Date(Date.parse(F.t0+':00Z')+i*H+(mon||0)*864e5).toISOString().slice(0,16));
const ACTS=[{act:'mtn'},{act:'camp'},{act:'town'},{act:'kayak',water:'sea'},{act:'kayak',water:'lake'},{act:'kayak',water:'river'}];
/* FORECAST：目安と、危険・警戒の点数。作った値の総当たり */
function runF(dir){
  const m={exports:{}};new Function('module','exports','window',fs.readFileSync(path.join(dir,'fcore.js'),'utf8').replace("if(typeof module!=='undefined'&&module.exports)module.exports=API;",'module.exports={dayLv,hazards};'))(m,m.exports,undefined);
  let a='',z='';for(const d of ['2026-12-31','2026-07-10'])for(let w=0;w<=32;w+=.25)for(const pr of [0,.99,1,9.9,10,25])for(const th of [0,2])for(const fe of [0,-12,-19.6,-30]){const o={rwDay:{med:w},pr:{med:pr},thunder:th,feel:{med:fe},sn:{med:pr*1.5},rain:{med:pr/3},tmax:{med:w/8},rd:300,whiteH:{med:w/6},cloudH:{med:w/4}};a+=m.exports.dayLv(o,d);z+=JSON.stringify(m.exports.hazards(o,d,4));}
  return {'FORECASTの目安':a,'FORECASTの厳しさ':h8(z)};
}
const h8=s=>crypto.createHash('sha1').update(s).digest('hex').slice(0,8);
function run(dir){
  const out={'総当たり':runF(dir)};
  for(const [name,c={}] of CASES){
    const now=NOW+(c.mon||0)*864e5,{W,S,C}=world(dir,now);let a='',why='',star='',pow='',av='',num='';
    for(const [K,p] of Object.entries(WX.pts)){
      const [lat,lon,elev]=K.split(',').map(Number),mt=!!p.h.wind_speed_850hPa,time=times(WX,c.mon),sd=v=>v.map(x=>{const d=new Date(Date.parse(x+':00Z')+(c.mon||0)*864e5);return d.toISOString().slice(0,16);});
      const j={utc_offset_seconds:32400,hourly:{time,...bend(p.h,c)},daily:{time:p.d.time.map(d=>new Date(Date.parse(d)+(c.mon||0)*864e5).toISOString().slice(0,10)),sunrise:sd(p.d.sunrise),sunset:sd(p.d.sunset)}};
      const wave={time,wave_height:time.map((_,i)=>(i%37)/25)};
      for(const t of ACTS){if((t.act==='mtn')!==mt)continue;const r=W.prep(j,{id:'x',name:'x',lat,lon,elev,...t},null,t.water==='sea'?wave:null);
        for(const d of r.days){a+=d.j.lv??'-';why+=d.j.why.map(x=>x.l+x.t+x.k).join()+'|'+(d.wx&&d.wx.t);star+=d.star?d.star.lv+':'+d.star.v+',':'-';pow+=d.pw?d.pw.lv??'-':'-';av+=d.av?d.av.lv:'-';num+=JSON.stringify([d.tmax,d.tmin,d.ridge,d.gwind,d.snow,d.rain,d.pw,d.av]);}}
    }
    const G=[0,1,2,3,4].map(n=>new Date(now+9*H+n*864e5).toISOString().slice(0,10));let g='',det='';const wx={},sn={},am={};
    S.set({days:G});for(const o of SKL){const p=SK.pts[[o.lat.toFixed(4),o.lon.toFixed(4),o.el?Math.round((o.el[0]+o.el[1])/2):200].join()];if(!p)throw new Error('SKI のデータがない '+o.n);const h={time:times(SK,c.mon),...bend(p.h,c)};wx[o.id]=S.digest(o,h);sn[o.id]=S.hourly(h);if(o.id.length%2)am[o.id]={n:'テスト',p12:4,p24:9,p48:30};}
    S.set({wx,sn,am});for(const day of G){S.set({day});for(const o of SKL)for(const w of S.WIN){const e=S.ev(o,w.k);g+=e?S.GR[e.g]+S.GR[e.ns]+S.GR[e.x.wt]:'---';det+=e?JSON.stringify([e.snow,e.nx,e.p,e.x.why,e.x.ic]):'-';}}
    let sp='';{const v={pts:Object.values(ST.pts).map(p=>({h:{time:times(ST,c.mon),...bend(p.h,c)}}))};for(const n of [0,1,2])for(const s of ['all','18','21','24','27'])sp+=C.starPct(v,s,n).res.map(r=>r.p+'/'+r.conf).join()+';';}
    out[name]={'◎△×':a,'理由と天気':h8(why),'星空指数':h8(star),'新雪の記号':pow,'雪崩の要因':av,'日の数字':h8(num),'SKI':g,'SKIの中身':h8(det),'星空％':h8(sp)};
  }
  return out;
}
const GOLD=path.join(HERE,'judge-gold.json'),args=process.argv.slice(2),dirs=args.filter(a=>!a.startsWith('--'));
if(args.includes('--write')){const o=run(dirs[0]||JS);fs.writeFileSync(GOLD,JSON.stringify(o));console.log('答えを記録しました');}
const gold=JSON.parse(fs.readFileSync(GOLD,'utf8'));let bad=0;
for(const d of dirs.length?dirs:[JS]){
  const o=run(d);let n=0,diff=0;const cnt={};
  for(const k in gold)for(const f in gold[k]){const x=gold[k][f],y=o[k][f],step=f==='SKI'?3:1;
    if(x.length===8&&/^[0-9a-f]{8}$/.test(x)){n++;if(x!==y){diff++;console.log(`  × ${k} ${f}`);}}
    else{for(let i=0;i<Math.max(x.length,y.length);i+=step){n++;const v=x.slice(i,i+step);cnt[f]??={};cnt[f][v[0]]=(cnt[f][v[0]]||0)+1;if(v!==y.slice(i,i+step)){diff++;if(diff<6)console.log(`  × ${k} ${f} ${i}番目 ${v}→${y.slice(i,i+step)}`);}}}}
  bad+=diff;console.log(`${path.resolve(d)}\n  ${n}個の答えを比較：違い ${diff}個　内訳 ${JSON.stringify(cnt)}`);
}
process.exit(bad?1:0);
