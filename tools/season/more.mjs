/* Nature SEASON の「ほかの便り」（data/season-more.json）を作る
   使い方: node more.mjs <作業フォルダ（raw：fetch.mjs の d_*.html）> <ten.json> <phen.json> <天気フォルダ>
   ・初の氷点下などは、気象庁の毎日の最高・最低気温と最深積雪から数える。例年値は気象台22か所だけで、2016〜2025年の10年平均
   ・花・虫・鳥は、気象庁の生物季節観測 累年表の平年値（1991〜2020年）。2020年で観測が終わったものは平年の日だけ
   ・sky（十五夜・流星群）と open（山開きなど）は、このファイルの下に出典つきで書く */
import fs from 'node:fs';import path from 'node:path';
const [,,W,TEN,PHEN,ROOT]=process.argv,rd=f=>fs.readFileSync(path.join(W,f),'utf8'),has=f=>fs.existsSync(path.join(W,f));
const cl=c=>c.replace(/<[^>]+>/g,'').trim(),num=s=>{if(s==null)return null;if(s==='--')return 0;if(/\]|×|\/\/\/|#/.test(s)||s==='')return null;const m=s.match(/^-?\d+(\.\d+)?/);return m?+m[0]:null;};
const st=JSON.parse(rd('stations.json')),ten=JSON.parse(fs.readFileSync(TEN)),phen=JSON.parse(fs.readFileSync(PHEN)),D=864e5,S0=JSON.parse(fs.readFileSync(path.join(ROOT,'data/season.json')));
const LAST=Date.parse(S0.built),md=d=>{const x=new Date(d);return [x.getUTCMonth()+1,x.getUTCDate()];};
/* 1日の [最高, 最低, 最深積雪] を日付の数で引けるようにする */
function days(s){const o=new Map(),put=(y,m,v)=>v.forEach((q,i)=>{const t=Date.UTC(y,m-1,i+1);if(q&&new Date(t).getUTCMonth()===m-1&&t<=LAST)o.set(t,q);});
  for(let y=2015;y<=2024;y++)for(let m=1;m<=12;m++){const v=ten[`${s.k}_${y}_${m}`];if(v)put(y,m,v);}
  for(const y of [2025,2026])for(let m=1;m<=12;m++){const f=`d_${s.k}_${y}_${m}.html`;if(!has(f))continue;const v=[];for(const r of rd(f).matchAll(/<tr[^>]*>([^]*?)<\/tr>/g)){const c=[...r[1].matchAll(/<t[dh][^>]*>([^]*?)<\/t[dh]>/g)].map(x=>cl(x[1]));if(!/^\d+$/.test(c[0]||'')||c.length<(s.s?21:18))continue;const a=s.s?7:5,z=x=>c[x]==='--'?null:num(c[x]);v[+c[0]-1]=[z(a),z(a+1),num(c[s.s?18:17])];}put(y,m,v);}
  return o;}
/* 種類：[番号, 探し始め, 終わり, 条件, 最初か最後か] 。月は1〜12 */
const EV=[['t10',[1,1],[6,30],q=>q[0]>=10,0],['frE',[1,1],[7,20],q=>q[1]<0,1],['natsu',[3,1],[9,30],q=>q[0]>=25,0],['manatsu',[4,1],[9,30],q=>q[0]>=30,0],['natsuE',[7,20],[11,30],q=>q[0]>=25,1],['hyo',[8,1],[12,31],q=>q[1]<0,0],['mafu',[9,1],[12,31],q=>q[0]<0,0]];
const out={asof:S0.built,w:{},p:{}};let miss=[];
for(const s of st){const o=days(s),R={},Y=s.s?[2016,2017,2018,2019,2020,2021,2022,2023,2024,2025,2026]:[2025,2026];
  const find=(y,[k,a,b,f,last],i)=>{const A=Date.UTC(y,a[0]-1,a[1]),B=Math.min(LAST,Date.UTC(y,b[0]-1,b[1]));let hit=null,gap=0;for(let t=last?B:A;last?t>=A:t<=B;t+=last?-D:D){const q=o.get(t),v=q&&(i==null?(k==='t10'||k==='natsu'||k==='manatsu'||k==='natsuE'||k==='mafu'?q[0]:q[1]):null);if(v==null){gap++;continue;}if(f(q)){hit=t;break;}}
    /* 見つかる前の欠測が多いときは、その年は使わない。まだ終わっていない期間の「最後の日」は出さない */
    if(hit!=null&&gap>5)return {bad:1};if(last&&LAST<Date.UTC(y,b[0]-1,b[1]))return {bad:1};return {t:hit};};
  for(const e of EV){const H=Y.map(y=>[y,find(y,e)]),T=H.filter(x=>x[1].t),r={};for(const [y,h] of H)if(h.t&&y>=2025)r[y]=md(h.t);
    if(s.s){const q=T.filter(x=>x[0]<=2025),ok=H.filter(x=>x[0]<=2025&&!x[1].bad).length;if(q.length>=7&&ok>=8){const m=q.reduce((a,[y,h])=>a+(h.t-Date.UTC(y,0,1))/D-((y%4===0&&h.t>=Date.UTC(y,2,1))?1:0),0)/q.length;r.n=md(Date.UTC(2023,0,1)+Math.round(m)*D);}else if(ok>=8)r.c=[q.length,ok];}
    if(Object.keys(r).length)R[e[0]]=r;}
  /* 年の最高・最低気温（日付つき） */
  for(const [k,i,g] of [['hi',0,1],['lo',1,-1]]){const r={},V=[];for(const y of Y){let b=null,n=0;for(let t=Date.UTC(y,0,1);t<=Math.min(LAST,Date.UTC(y,11,31));t+=D){const q=o.get(t);if(!q||q[i]==null)continue;n++;if(!b||q[i]*g>b[0]*g)b=[q[i],t];}if(!b||n<(y===2026?330:350))continue;if(y>=2025)r[y]=[...md(b[1]),b[0]];if(y<=2025)V.push(b[0]);}if(s.s&&V.length>=8)r.a=Math.round(V.reduce((a,b)=>a+b,0)/V.length*10)/10;if(Object.keys(r).length)R[k]=r;}
  /* 最深積雪：冬（前の年の10月〜6月）ごと。キーは、冬が終わる年 */
  {const r={},V=[],P=[];for(const y of Y){let b=null,n=0;for(let t=Date.UTC(y-1,9,1);t<=Date.UTC(y,5,30);t+=D){const q=o.get(t);if(!q||q[2]==null)continue;n++;if(!b||q[2]>b[0])b=[q[2],t];}if(!b||b[0]<3||n<(y===2025&&!s.s?170:255))continue;
      if(y>=2025)r[y]=[...md(b[1]),b[0]];if(y<=2025){V.push(b[0]);P.push((b[1]-Date.UTC(y,0,1))/D);}}
    if(s.s&&V.length>=8){r.a=Math.round(V.reduce((a,b)=>a+b,0)/V.length);r.n=md(Date.UTC(2023,0,1)+Math.round(P.reduce((a,b)=>a+b,0)/P.length)*D);}if(Object.keys(r).length)R.deep=r;}
  if(Object.keys(R).length)out.w[s.k]=R;else miss.push(s.n);}
/* 花・虫・鳥。[番号, 累年表の名前]。いまも観測しているものは phn_*.html（去年と今年）も足す */
const P=[['tan','たんぽぽ開花'],['ume','うめ開花'],['tsu','やまつつじ開花'],['lil','ライラック開花'],['aji','あじさい開花'],['sus','すすき開花'],['icL','いちょう落葉'],['kaL','かえで落葉'],['hib','ひばり初鳴'],['ugu','うぐいす初鳴'],['mon','もんしろちょう初見'],['semi','あぶらぜみ初鳴'],['tsb','つばめ初見']];
const m2=v=>[Math.floor(+v/100),+v%100],LIVE={ume:'000',aji:'008',sus:'010',icL:'013',kaL:'015'};
for(const [k,n] of P){const q=phen[n];if(!q)continue;out.p[k]={};for(const s in q){const y={};if(LIVE[k])for(const a in q[s].y)if(+a>=2024)y[a]=m2(q[s].y[a]);out.p[k][s]={nor:m2(q[s].nor),y};}}
for(const k in LIVE){const t=await (await fetch(`https://www.data.jma.go.jp/sakura/data/phn_${LIVE[k]}.html`,{headers:{'User-Agent':'season-check/1.0'}})).text(),yr=t.match(/<h1>[^<]*?\((\d{4})年-(\d{4})年/).slice(1).map(Number);
  for(const r of t.matchAll(/<tr[^>]*>([^]*?)<\/tr>/gi)){const c=[...r[1].matchAll(/<t[hd][^>]*>([^]*?)<\/t[hd]>/gi)].map(x=>cl(x[1])),o=out.p[k][c[0]];if(!o)continue;const g=s=>{const m=s&&s.match(/(\d+)\s*月\s*(\d+)\s*日/);return m?[+m[1],+m[2]]:null;};[[1,0],[4,1]].forEach(([i,j])=>{const v=g(c[i]);if(v)o.y[yr[j]]=v;});}}
/* 山開き・峠の開通：発表で確かめたものだけ。y＝年ごとの日、src＝出典 */
out.open=[
  {n:'知床横断道路 開通',lat:44.056,lon:145.105,y:{2026:[4,28]},src:['北海道開発局','https://www.hkd.mlit.go.jp/ab/release/s27mdu000000142l-att/s27mdu0000001836.pdf']},
  {n:'旭岳 山開き',lat:43.6636,lon:142.8541,y:{2026:[6,20]},src:['ひがしかわ観光協会','https://www.welcome-higashikawa.jp/event-mountinfes2026/']},
  {n:'羊蹄山 山開き（真狩）',lat:42.8268,lon:140.8114,y:{2026:[6,21]},src:['ぐうたび北海道','https://www.gutabi.jp/event/detail/2631']}];
fs.writeFileSync(path.join(ROOT,'data/season-more.json'),JSON.stringify(out));
const z=out.w['14_47412'];console.log('地点',Object.keys(out.w).length,'なし',miss.join(),'KB',Math.round(fs.statSync(path.join(ROOT,'data/season-more.json')).size/1024));for(const k in z)console.log(k,JSON.stringify(z[k]));
for(const n of ['稚内','帯広','根室'])console.log(n,JSON.stringify(out.w[st.find(s=>s.n===n).k]));console.log(JSON.stringify(out.p.aji),JSON.stringify(out.p.kaL.旭川),JSON.stringify(out.p.semi));
