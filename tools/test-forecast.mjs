/* Nature FORECAST のテスト：node tools/test-forecast.mjs [エリアid…]
   実際の予報データを取って、すべての期間・テーマ・表の地点でレポートを作り、
   「undefined・NaN・null が文章に混ざっていないか」「期間の日数」「必要な見出し」を確かめる。
   先に node tools/build-forecast.mjs で data/forecast/ を作っておく（12時間以内のものを使う）。 */
import {createRequire} from 'module';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
const require=createRequire(import.meta.url);
const F=require('../js/fcore.js');
const dir=path.join(path.dirname(fileURLToPath(import.meta.url)),'..','data','forecast');
const fresh=f=>{try{const j=JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'));return Date.now()-j.at<12*3600e3?j:null;}catch(e){return null;}};
const ids=process.argv.slice(2).length?process.argv.slice(2):F.AREAS.map(a=>a.id);
const S=fresh('syn.json');if(!S){console.log('data/forecast/ が古いか、ありません。先に node tools/build-forecast.mjs を動かしてください');process.exit(1);}
let fail=0,n=0;
const bad=(m)=>{fail++;console.log('  ✗',m);};
/* 天気図の解析 */
const st=F.synSteps(S.grid);
console.log('天気図の時刻',st.length,'件・気圧配置',[...new Set(st.filter(Boolean).map(s=>s.pat))].join(','));
for(const s of st){const t=F.stepText(s);if(/undefined|NaN|null/.test(t))bad('天気図の解説 '+s.ts+'：'+t);}
for(const id of ids){
  const A=fresh(`a-${id}.json`);if(!A){bad(`a-${id}.json がない`);continue;}
  const area=F.AREA_BY[id];console.log('■',area.name);
  const peaks=area.pts.map((p,i)=>p.base?-1:i).filter(i=>i>=0);
  for(const per of Object.keys(F.PERIODS))for(const th of Object.keys(F.THEMES))for(const pt of peaks){
    n++;
    const r=F.report(S,A,{period:per,theme:th,pt});
    if(!r.ok){bad(`${per}/${th}/${pt} レポートが作れない ${r.warn}`);continue;}
    const html=r.sum.join('')+r.secs.map(x=>x.html).join('')+r.warn.join('');
    const m=html.match(/.{0,40}(undefined|NaN|null|\[object|Infinity).{0,40}/);
    if(m)bad(`${per}/${th}/${pt} 文章に「${m[1]}」：…${m[0]}…`);
    if(r.secs.length!==(area.all?8:7))bad(`${per}/${th} 見出しが${r.secs.length}個`);
    if(r.nd>F.PERIODS[per].n)bad(`${per} 日数が多すぎる ${r.nd}`);
    if(r.nd<F.PERIODS[per].n&&!r.warn.some(w=>w.includes('予報データがあるのは')))bad(`${per} 日数が足りないのに注意書きがない`);
  }
  const r=F.report(S,A,{period:'d3',theme:'all'});
  console.log('  要点：'+r.sum.join(' ').replace(/<[^>]+>/g,''));
}
console.log(`\n${n}通りのレポートを確認。問題 ${fail}件`);
process.exit(fail?1:0);
