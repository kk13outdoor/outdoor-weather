/* 予報の答え合わせ：道内アメダスの実測と、4モデル＋おまかせの「N日前に出した予報」を、1日ごとに比べて保存する。
     node tools/verify.mjs                      まだない日（直近9日まで）を足して、集計を作り直す（GitHub Actions が毎日動かす）
     node tools/verify.mjs --backfill 作業フォルダ --days 35   さかのぼって作る（観測は、気象庁「過去の気象データ」のページから。取ったページは作業フォルダに残す）
     node tools/verify.mjs --index              集計だけ作り直す
   書き出すもの：data/verify/d/日付.json（1日分の記録）、data/verify/index.json（直近60日の集計。サイトが読む）
   観測＝気象庁アメダス（ふもと）。山の上の答え合わせではない。予報＝Open-Meteo Previous Runs API */
import fs from 'node:fs';import path from 'node:path';import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url)),ROOT=path.join(HERE,'..'),OUT=path.join(ROOT,'data','verify'),DD=path.join(OUT,'d');
const F=createRequire(import.meta.url)(path.join(ROOT,'js','fcore.js'));   /* 雪の換算（1mm＝何cm）は、サイトと同じ式を使う */
export const ST=JSON.parse(fs.readFileSync(path.join(HERE,'verify-stations.json'),'utf8')).map(([id,n,lat,lon,alt,e])=>({id,n,lat,lon,alt,e}));
export const MODELS=['best_match','jma_seamless','ecmwf_ifs025','gfs_seamless','icon_seamless'],LEADS=[1,2,3,5,7];
const V=['temperature_2m','precipitation','wind_speed_10m'],LIMIT=3000,PERMIN=450,H=36e5,UA={headers:{'User-Agent':'forecast-verify/1.0'}};
const arg=k=>{const i=process.argv.indexOf(k);return i<0?null:process.argv[i+1]||'';};
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),r1=v=>v==null||!isFinite(v)?null:Math.round(v*10)/10,add=(d,n)=>new Date(Date.parse(d)+n*864e5).toISOString().slice(0,10);
const jst=()=>new Date(Date.now()+9*H).toISOString(),mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const frac=t=>t<=0?1:t>=2?0:(2-t)/2;   /* 気温から、雪で降る割合（サイトと同じ） */
async function pool(L,n,f){let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<L.length)await f(L[i++]);}));}

/* ---------- 観測：1時〜24時の [気温, 湿度, 降水, 風, 降雪(前1時間cm), 24時間降雪] ---------- */
/* いまの観測の地図データ（約10日分だけ残っている） */
async function obsMap(d){
  const R=Object.fromEntries(ST.map(s=>[s.id,Array(24).fill(null)])),hs=Array.from({length:24},(_,i)=>i+1);let ng=0;
  await pool(hs,4,async h=>{const t=new Date(Date.parse(d)+h*H).toISOString().slice(0,13).replace(/[-T]/g,'')+'0000';
    for(let k=0;k<3;k++){try{const r=await fetch(`https://www.jma.go.jp/bosai/amedas/data/map/${t}.json`,UA);if(r.status===404)break;if(!r.ok)throw 0;const j=await r.json(),ok=v=>v&&v[0]!=null&&v[1]===0?v[0]:null;
      for(const s of ST){const q=j[s.id];if(q)R[s.id][h-1]=[ok(q.temp),ok(q.humidity),ok(q.precipitation1h),ok(q.wind),ok(q.snow1h),ok(q.snow24h)];}await sleep(100);return;}catch(e){await sleep(1500);}}ng++;});
  if(ng>1)throw new Error(`${d} の観測が${ng}時間分取れない`);return R;
}
/* 過去の気象データ（1日1地点1ページ） */
const cell=c=>{const t=c.replace(/<[^>]+>/g,'').trim();if(t==='--')return 0;const m=/^(-?\d+(\.\d+)?)( \))?$/.exec(t);return m?+m[1]:null;};   /* 「]」（資料不足）「×」「///」は使わない。--＝現象なし */
export async function etrnDay(dir,s,d){
  const f=path.join(dir,`h_${s.e}_${d}.html`),[p,b]=s.e.slice(1).split('_'),man=s.e[0]==='s';
  if(!fs.existsSync(f)){const [y,m,dd]=d.split('-').map(Number);let ok=false;
    for(let k=0;k<3&&!ok;k++){try{const r=await fetch(`https://www.data.jma.go.jp/stats/etrn/view/hourly_${man?'s':'a'}1.php?prec_no=${p}&block_no=${b}&year=${y}&month=${m}&day=${dd}&view=`,UA);if(!r.ok)throw 0;const t=await r.text();fs.writeFileSync(f,(t.match(/<tr class="mtx"[^]*?<\/tr>/g)||[]).join('\n'));ok=true;await sleep(80);}catch(e){await sleep(2000);}}
    if(!ok)return null;}
  const out=Array(24).fill(null);
  for(const tr of fs.readFileSync(f,'utf8').split('\n<tr').map(x=>x)){const c=[...tr.matchAll(/<td[^>]*>([^]*?)<\/td>/g)].map(x=>x[1]);const h=+((c[0]||'').replace(/<[^>]+>/g,''));if(!(h>=1&&h<=24)||c.length<9)continue;
    out[h-1]=man?[cell(c[4]),cell(c[7]),cell(c[3]),cell(c[8]),cell(c[12]),null]:[cell(c[2]),cell(c[5]),cell(c[1]),cell(c[6]),cell(c[9]),null];}
  return out;
}
/* 1日の値：[最高, 最低, 平均気温, 降水mm, 最大風速（毎正時）, 24時間降雪cm] と、降っていた時間の記録 [時, 気温, 湿度, 降水, 降雪] */
export function obsDay(h){
  const col=i=>h.map(x=>x&&x[i]).filter(v=>v!=null),all=(i,f)=>{const v=col(i);return v.length>=23?f(v):null;},mx=v=>Math.max(...v),mn=v=>Math.min(...v),sm=v=>v.reduce((x,y)=>x+y,0);
  const s24=h[23]&&h[23][5]!=null?h[23][5]:all(4,sm);
  return {o:[all(0,mx),all(0,mn),all(0,mean),all(2,sm),all(3,mx),s24].map(r1),h:h.map((x,i)=>x&&x[2]>=.5&&x[0]!=null?[i+1,x[0],x[1],x[2],x[4]]:null).filter(Boolean)};
}

/* ---------- 予報：N日前に出したもの ---------- */
let used=0,minute=[];
async function api(q,cost){
  if(used+cost>LIMIT)throw new Error(`1回の上限（${LIMIT}回分）を超える`);
  for(;;){const n=Date.now();minute=minute.filter(x=>n-x[0]<61e3);if(minute.reduce((a,x)=>a+x[1],0)+cost<=PERMIN||!minute.length)break;await sleep(3000);}
  minute.push([Date.now(),cost]);used+=cost;
  /* 応答しないことがあるので、70秒で打ち切って、間をあけてやり直す */
  for(let k=0;;k++){const r=await fetch('https://previous-runs-api.open-meteo.com/v1/forecast?'+q,{...UA,signal:AbortSignal.timeout(70e3)}).catch(()=>null),j=r&&await r.json().catch(()=>null);
    if(r&&r.ok&&j)return Array.isArray(j)?j:[j];const why=j&&j.reason||'過去の予報の窓口が応答しない';if(/Daily/.test(why)||k>=3)throw new Error(why);await sleep(/Minutely/.test(why)?61e3:15e3*(k+1));}
}
/* a日〜b日の分。{日付:{観測所:{モデル:{N:[最高,最低,平均,降水,最大風,降雪]}}}} */
async function fcst(a,b,keep){
  const R={},vars=V.flatMap(v=>LEADS.map(n=>`${v}_previous_day${n}`)),days=(Date.parse(b)-Date.parse(a))/864e5+2;
  /* 期間が長いほど重いので、1回にまとめる地点を減らす。さかのぼるときは、取れた分を作業フォルダに残し、やり直しても取り直さない */
  const size=days>10?2:8,G=[];for(let i=0;i<ST.length;i+=size)G.push(ST.slice(i,i+size));
  await pool(G,1,async L=>{const q=new URLSearchParams({latitude:L.map(s=>s.lat).join(),longitude:L.map(s=>s.lon).join(),elevation:L.map(s=>s.alt).join(),hourly:vars.join(),models:MODELS.join(),start_date:a,end_date:add(b,1),timezone:'Asia/Tokyo',wind_speed_unit:'ms'});
    const f=keep&&path.join(keep,`p_${L[0].id}_${L.length}_${a}_${b}.json`),j=f&&fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):await api(q,L.length*Math.max(1,vars.length*MODELS.length/10)*Math.max(1,days/7));
    if(f&&!fs.existsSync(f))fs.writeFileSync(f,JSON.stringify(j));
    L.forEach((s,k)=>{const h=j[k].hourly,ix=new Map(h.time.map((t,n)=>[t,n]));
      for(let d=a;d<=b;d=add(d,1)){const at=Array.from({length:24},(_,n)=>ix.get(new Date(Date.parse(d)+(n+1)*H).toISOString().slice(0,16)));   /* 観測と同じ、1時〜24時 */
        for(const m of MODELS)for(const n of LEADS){const g=v=>{const x=h[`${v}_previous_day${n}_${m}`];return x?at.map(i=>i==null?null:x[i]):[];},T=g(V[0]),P=g(V[1]),W=g(V[2]);
          const ok=x=>x.length===24&&x.every(v=>v!=null);if(!ok(T))continue;
          ((((R[d]??={})[s.id]??={})[m]??={})[n]=[Math.max(...T),Math.min(...T),mean(T),ok(P)?P.reduce((x,y)=>x+y,0):null,ok(W)?Math.max(...W):null,ok(P)?P.reduce((x,p,i)=>x+p*frac(T[i])*F.snowRate(T[i]),0):null].map(r1));}}});});
  return R;
}

/* ---------- 集計（直近60日） ---------- */
/* 1つの組（観測所×モデル×N日前）の成績。[日数, 最高のずれ, 最低のずれ, 最高の誤差, 最低の誤差, 風の日数, 風のずれ, 風の誤差, 降水の日数, 当たり, 降った日, 見逃し, 降らない日, 空振り, 雪の日数, 雪のずれ, 雪の誤差]
   ずれ＝予報−実測の平均（＋は高すぎ）。誤差＝ずれの大きさの平均。降水は1mm以上を「降った」とする。雪は、予報か実測が1cm以上の日だけ */
export function score(L){
  const S=(i,on)=>L.filter(([o,f])=>o[i]!=null&&f[i]!=null&&(!on||on(o[i],f[i]))).map(([o,f])=>f[i]-o[i]),ab=v=>r2(mean(v.map(Math.abs))),r2=v=>v==null?null:Math.round(v*100)/100;
  const x=S(0),n=S(1),w=S(4),s=S(5,(a,b)=>a>=1||b>=1),P=L.filter(([o,f])=>o[3]!=null&&f[3]!=null).map(([o,f])=>[o[3]>=1,f[3]>=1]),c=(a,b)=>P.filter(p=>p[0]===a&&p[1]===b).length;
  return [x.length,r2(mean(x)),r2(mean(n)),ab(x),ab(n),w.length,r2(mean(w)),ab(w),P.length,c(true,true)+c(false,false),c(true,true)+c(true,false),c(true,false),c(false,false)+c(false,true),c(false,true),s.length,r2(mean(s)),ab(s)];
}
export const readDays=()=>fs.existsSync(DD)?fs.readdirSync(DD).filter(f=>/^\d{4}-\d\d-\d\d\.json$/.test(f)).sort().map(f=>JSON.parse(fs.readFileSync(path.join(DD,f),'utf8'))):[];
export function summary(all){
  const D=all.slice(-60);if(!D.length)return null;
  const pair=(id,m,n)=>D.map(d=>{const s=d.st[id],f=s&&s.f&&s.f[m]&&s.f[m][n];return f?[s.o,f]:null;}).filter(Boolean),of=ids=>Object.fromEntries(MODELS.map(m=>[m,Object.fromEntries(LEADS.map(n=>[n,score(ids.flatMap(id=>pair(id,m,n)))]))]));
  return {at:Date.now(),from:D[0].d,to:D.at(-1).d,days:D.length,models:MODELS,leads:LEADS,all:of(ST.map(s=>s.id)),st:ST.map(s=>({id:s.id,n:s.n,lat:s.lat,lon:s.lon,alt:s.alt,m:of([s.id])}))};
}
function index(){const D=readDays(),s=summary(D);if(!s)return;fs.writeFileSync(path.join(OUT,'index.json'),JSON.stringify(s));console.log(`集計：${s.from}〜${s.to} の${s.days}日分、${s.st.length}観測所`);}

/* ---------- 実行 ---------- */
async function main(){
  fs.mkdirSync(DD,{recursive:true});if(process.argv.includes('--index'))return index();
  const back=arg('--backfill'),N=+(arg('--days')||9),y=add(jst().slice(0,10),-1),need=[];
  /* きのうの分は、24時の観測が出そろってから（1時以降） */
  for(let i=N-1;i>=0;i--){const d=add(y,-i);if(!fs.existsSync(path.join(DD,d+'.json')))need.push(d);}
  if(jst().slice(11,13)==='00'&&need.at(-1)===y)need.pop();
  if(!need.length){console.log('足りない日はありません');return index();}
  console.log('足りない日',need.length,need[0],'〜',need.at(-1));
  const O={},bad=[];
  if(back){fs.mkdirSync(back,{recursive:true});await pool(need.flatMap(d=>ST.map(s=>[d,s])),4,async([d,s])=>{const h=await etrnDay(back,s,d);if(h)(O[d]??={})[s.id]=h;});}
  else for(const d of need)try{O[d]=await obsMap(d);}catch(e){bad.push(e.message);}
  const got=need.filter(d=>O[d]);let R={};if(got.length)R=await fcst(got[0],got.at(-1),back);let w=0;
  for(const d of got){const st={};for(const s of ST){if(!O[d][s.id])continue;const x=obsDay(O[d][s.id]);if(x.o[0]==null)continue;st[s.id]={o:x.o,...(x.h.length?{h:x.h}:{}),f:(R[d]||{})[s.id]||{}};}
    if(Object.keys(st).length<ST.length*.6){bad.push(`${d} は観測所が足りない（${Object.keys(st).length}）`);continue;}
    fs.writeFileSync(path.join(DD,d+'.json'),JSON.stringify({d,src:back?'etrn':'amedas',st}));w++;}
  console.log(`書き出し ${w}日・消費 約${Math.round(used)}回分${bad.length?'・取れなかったもの：'+bad.join('、'):''}`);index();
  if(!w)process.exitCode=1;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error('失敗：'+e.message);process.exitCode=1;});
