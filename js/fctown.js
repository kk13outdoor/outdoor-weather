/* Nature FORECAST の「まちの天気」：市区町村（札幌は区ごと）の、ふだんの天気予報。
   数字は4つの予報モデル（気象庁・ECMWF・GFS・ICON）の中央値、降水確率・雷・霧だけは Open-Meteo の「おまかせ」。
   文章は、その数字から決まった規則で作る（AIは使わない）。データにないことは書かない。
   市区町村の一覧は data/towns.json（作り方は tools/town/build.mjs）。頼み方は js/fset.js の Q.town、取得と使い回しは js/api.js */
window.NatureTown=(()=>{'use strict';
const U=window.NatureUtil,Api=window.NatureApi,NS=window.NatureSet,esc=U.esc,M4=NS.MODELS.slice(1),LSK='nature.town.v1';
const LS={get(){try{return JSON.parse(localStorage.getItem(LSK));}catch(e){return null;}},set(v){try{localStorage.setItem(LSK,JSON.stringify(v));}catch(e){}}};
const CITY=['旭川市','函館市','小樽市','苫小牧市','帯広市','釧路市','北見市','江別市','千歳市','室蘭市','岩見沢市','網走市','稚内市'];
/* 1日の区切りと呼び方は、気象庁の天気予報の用語と同じ */
const BL=['未明','明け方','朝','昼前','昼過ぎ','夕方','夜のはじめ頃','夜遅く'],WD='日月火水木金土',D16=['北','北北東','北東','東北東','東','東南東','南東','南南東','南','南南西','南西','西南西','西','西北西','北西','北北西'];
const WN={sun:'晴れ',partly:'晴れたり曇ったり',cloud:'曇り',fog:'霧',rain:'雨',snow:'雪',mix:'みぞれ',thunder:'雷雨'};
const ic=k=>`<svg class="skic" role="img" aria-label="${WN[k]}"><use href="#i-${k==='mix'?'rain':k}"/></svg>`;
const jst=ms=>new Date(ms+9*36e5).toISOString(),r0=v=>v==null?'—':String(Math.round(v)+0).replace('-','−'),r1=v=>v<10?String(Math.round(v*10)/10):String(Math.round(v));
const md=d=>{const [y,m,q]=d.split('-').map(Number);return `${m}/${q}(${WD[new Date(Date.UTC(y,m-1,q)).getUTCDay()]})`;};
const med=a=>{const v=a.filter(x=>x!=null).sort((x,y)=>x-y),n=v.length;return n?n%2?v[n>>1]:(v[n/2-1]+v[n/2])/2:null;};
const frac=t=>t<=0?1:t>=2?0:1-t/2;
const cm=v=>v<.5?'1cm未満':`約${Math.round(v)}cm`,mm=v=>v<.95?'1mm未満':`約${r1(v)}mm`;

/* ---------- 計算 ---------- */
function build(j,now=Date.now()){
  const h=j.hourly,n=h.time.length,g=(k,i,m)=>{const a=h[k+'_'+m];return a&&a[i]!=null?a[i]:null;},MD=(k,i)=>med(M4.map(m=>g(k,i,m)))??g(k,i,'best_match');
  const H=h.time.map((ts,i)=>{const T=MD('temperature_2m',i),P=MD('precipitation',i),f=T==null?0:frac(T);
    /* 風向き：おまかせの値（向きは平均や中央値にできないため） */
    return {ts,d:ts.slice(0,10),h:+ts.slice(11,13),T,P,rn:P==null?null:P*(1-f),sw:P==null?null:P*f,sn:P==null||T==null?null:P*f*U.snowRate(T),C:MD('cloud_cover',i),W:MD('wind_speed_10m',i),G:MD('wind_gusts_10m',i),D:g('wind_direction_10m',i,'best_match'),k:g('weather_code',i,'best_match'),PP:g('precipitation_probability',i,'best_match')};});
  const ix={};H.forEach((x,i)=>ix[x.ts.slice(0,13)]=i);const today=jst(now).slice(0,10),hour=+jst(now).slice(11,13),at=(d,q)=>ix[new Date(Date.parse(d+'T00:00:00Z')+q*36e5).toISOString().slice(0,13)];
  /* a時〜b時。雨や雪の量は「その時刻までの1時間」なので、a+1時〜b時を足す */
  const span=(d,a,b)=>{const p=[],s=[];for(let q=a;q<=b;q++){const i=at(d,q);if(i==null)continue;if(q>a)p.push(H[i]);if(q<b)s.push(H[i]);}return {p,s};};
  const sum=(L,k)=>{const v=L.filter(x=>x[k]!=null);return L.length&&v.length>=L.length*.8?v.reduce((a,x)=>a+x[k],0):null;},ext=(L,k,f)=>{const v=L.map(x=>x[k]).filter(x=>x!=null);return v.length?Math[f](...v):null;};
  const block=(d,b)=>{const {p,s}=span(d,b*3,b*3+3);if(p.length<3||p.every(x=>x.P==null))return null;const rn=sum(p,'rn')||0,sw=sum(p,'sw')||0,sn=sum(p,'sn')||0,w=rn+sw,c=ext(s,'C','max')==null?100:s.reduce((a,x)=>a+(x.C??0),0)/s.length;
    const k=w>=.3?(p.some(x=>x.k>=95)?'thunder':sw>=w*.7?'snow':sw>=w*.3?'mix':'rain'):s.filter(x=>x.k===45||x.k===48).length>1?'fog':c<25?'sun':c<70?'partly':'cloud',t=s[0]&&s[0].T;
    return {b,k,weak:w<.6,rn,sn,T:t,PP:ext(p,'PP','max'),W:ext(s,'W','max'),G:ext(s,'G','max'),D:s[1]&&s[1].D};};
  const days=[];for(let q=0;q<8;q++){const d=new Date(Date.parse(today+'T00:00:00Z')+q*864e5).toISOString().slice(0,10),{p,s}=span(d,0,24);if(p.length<24||s.length<24||s.some(x=>x.T==null)||p.some(x=>x.P==null))continue;
    const bl=BL.map((_,b)=>block(d,b)),dy=bl.slice(2,6).filter(Boolean),rn=sum(p,'rn'),sn=sum(p,'sn'),wet=dy.filter(x=>['rain','snow','mix','thunder'].includes(x.k)),cnt={};for(const x of dy)cnt[x.k]=(cnt[x.k]||0)+1;
    const mx=ext(s,'T','max'),mn=ext(s,'T','min'),gm=ext(s,'G','max');
    /* モデルごとの最高気温と降水量の差 → 一致度（FORECAST の「モデルの一致度」と同じ境目） */
    const i0=at(d,0),per=M4.map(m=>{let a=-99,P=0,c=0,e=0;for(let i=i0;i<i0+24;i++){const t=g('temperature_2m',i,m),z=g('precipitation',i+1,m);if(t!=null){a=Math.max(a,t);c++;}if(z!=null){P+=z;e++;}}return c>=20&&e>=20?[a,P]:null;}).filter(Boolean),rg=z=>per.length>1?Math.max(...per.map(x=>x[z]))-Math.min(...per.map(x=>x[z])):null,dT=rg(0),dP=rg(1);
    days.push({d,bl,k:wet.length>1||wet.length&&dy.length<3?wet.sort((a,b)=>(b.rn+b.sn)-(a.rn+a.sn))[0].k:Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a])[0]||'cloud',mx,mn,mxh:s.find(x=>x.T===mx).h,rn,sn,PP:ext(p,'PP','max'),G:gm,Gh:gm==null?null:s.find(x=>x.G===gm).h,W:ext(s,'W','max'),D:(s.reduce((a,x)=>x.W!=null&&(!a||x.W>a.W)?x:a,null)||{}).D,per:per.length,dT,dP,ag:dT==null?null:dP>=10||dT>=5?2:dP>=3||dT>=2.5?1:0});}
  /* 前の日の最高気温（比べるため） */
  const y=new Date(Date.parse(today+'T00:00:00Z')-864e5).toISOString().slice(0,10),ys=span(y,0,24).s,yM=ys.length>=24?ext(ys,'T','max'):null;
  /* これから次の朝7時まで */
  const to=hour<7?7:31,nx=span(today,hour,to),night={h:to,sn:sum(nx.p,'sn'),rn:sum(nx.p,'rn'),mn:ext(nx.s,'T','min')};
  /* 0℃を超えたあとの、いちばん低い気温（道が凍るかを見る） */
  {const i=nx.s.findIndex(x=>x.T!=null&&x.T>=.5);night.re=i<0?null:ext(nx.s.slice(i),'T','min');}
  return {days,today,hour,yM,night,sun:(d=>d&&d.time?{time:d.time,sunrise:d.sunrise||d.sunrise_best_match||[],sunset:d.sunset||d.sunset_best_match||[]}:null)(j.daily)};
}
/* 天気の流れを1文に。f＝この区切りから後 */
const base=k=>k==='mix'?'mix':k;
function flow(D,f=0){
  const L=D.bl.slice(f).filter(Boolean);if(!L.length)return '';const R=[];for(const x of L){const l=R.at(-1);if(l&&base(l.k)===base(x.k)){l.e=x.b;l.weak=l.weak&&x.weak;}else R.push({k:x.k,a:x.b,e:x.b,weak:x.weak});}
  const w=x=>(x.weak&&(x.k==='snow'||x.k==='rain')?'弱い':'')+WN[x.k];
  if(R.length===1)return f>=6?`${BL[f]}からは${w(R[0])}`:f>0?`このあとはずっと${w(R[0])}`:`一日を通して${w(R[0])}`;
  return R.map((x,i)=>x.a===x.e?`${BL[x.a]}は${w(x)}`:i===R.length-1?`${BL[x.a]}からは${w(x)}`:i===0?`${BL[x.e]}まで${w(x)}`:`${BL[x.a]}から${BL[x.e]}にかけて${w(x)}`).join('、');
}
const cold=D=>D.mx<0?'一日じゅう氷点下の<b>真冬日</b>です。':D.mx>=35?'35℃以上の<b>猛暑日</b>です。':D.mx>=30?'30℃以上の<b>真夏日</b>です。':D.mx>=25?'25℃以上の<b>夏日</b>です。':'';
function dayText(D,pm,f,nw){
  const o=[`${flow(D,f)}。`],df=pm==null?null:Math.round(D.mx)-Math.round(pm);
  o.push(`最高気温は<b>${r0(D.mx)}℃</b>（${D.mxh}時ごろ）${df==null?'':df===0?'で、前の日と同じくらい':`で、前の日より${Math.abs(df)}℃${df>0?'高く':'低く'}`}${df?'なります':'です'}。最低気温は<b>${r0(D.mn)}℃</b>です。${cold(D)}`);
  const top=k=>D.bl.filter(Boolean).slice().sort((a,b)=>b[k]-a[k])[0],q=[];
  if(D.sn>=.5){const t=top('sn');q.push(`雪は${nw?'今日1日の合計で':'合わせて'}<b>${cm(D.sn)}</b>${D.sn>=3?`。いちばん降るのは${BL[t.b]}（3時間で${cm(t.sn)}）です`:'です'}。`);}
  if(D.rn>=.5){const t=top('rn');q.push(`雨は合わせて<b>${mm(D.rn)}</b>${D.rn>=5?`。いちばん降るのは${BL[t.b]}（3時間で${mm(t.rn)}）です`:'です'}。`);}
  if(!q.length)q.push('雨や雪は、ほとんど降らない見込みです。');
  if(D.PP!=null)q.push(`降水確率は、高いときで${D.PP}%です。`);o.push(q.join(''));
  if(D.W!=null)o.push(`風は、強いときで${D.D==null?'':D16[Math.round(D.D/22.5)%16]+'の風'}${r0(D.W)}m/s${D.G==null?'':`、瞬間的には<b>${r0(D.G)}m/s</b>（${BL[D.Gh/3|0]}）`}です。${D.G>=15&&D.sn>=1?'雪と強い風が重なる時間は、見通しが急に悪くなることがあります。':''}`);
  return o.map(t=>`<p>${t}</p>`).join('');
}
function life(B){
  const o=[],[a,b]=B.days,N=B.night,m=+B.today.slice(5,7),nt=N.h===7?'今朝7時まで':'明日の朝7時まで';
  if(N.sn>=3)o.push(`<b>雪かき</b>：これから${nt}に${cm(N.sn)}の雪が降る見込みです。朝は時間に余裕を見ておくと安心です。`);
  for(const [D,n] of [[a,'今日'],[b,'明日']]){if(!D||n==='今日'&&B.hour>=18)continue;if(D.rn>=1){const w=D.bl.filter(x=>x&&x.rn>=.3).map(x=>BL[x.b]);if(w.length)o.push(`<b>傘</b>：${n}は${w.length>4?'長い時間':w.join('・')}に雨の見込みです。`);}}
  if((m>=11||m<=4)&&N.re!=null&&N.re<=-1)o.push(`<b>足もと</b>：0℃を超えたあと、${nt}に${r0(N.re)}℃まで下がります。溶けた雪や雨が凍って、滑りやすくなるおそれがあります。`);
  if(N.mn!=null&&N.mn<=-4)o.push(`<b>水道</b>：これから${nt}は、いちばん低くて${r0(N.mn)}℃です。−4℃以下は、水道の凍結に注意が必要とされる気温です（<a href="https://www.city.sapporo.jp/suido/riyosya/faq/toketu_01.html" target="_blank" rel="noopener">札幌市水道局</a>）。`);
  for(const [D,n] of [[a,'今日'],[b,'明日']])if(D&&D.mx>=30)o.push(`<b>暑さ</b>：${n}は${r0(D.mx)}℃まで上がります。<a href="https://www.wbgt.env.go.jp/" target="_blank" rel="noopener">環境省の熱中症予防情報</a>も確かめてください。`);
  return o.length?`<ul>${o.map(t=>`<li>${t}</li>`).join('')}</ul>`:'<p>予報の数字からは、とくに大きな注意点は見当たりません。</p>';
}
function hours(B){
  const L=[];B.days.slice(0,3).forEach((D,q)=>D.bl.forEach(x=>{if(x&&(q||x.b*3+3>B.hour)&&L.length<16)L.push({...x,d:D.d});}));if(!L.length)return '';
  const gr=[];for(const x of L){const l=gr.at(-1);if(l&&l[0]===x.d)l[1]++;else gr.push([x.d,1]);}
  const row=(n,f,c)=>`<tr><th scope="row">${n}</th>${L.map(x=>`<td${c&&c(x)?` class="${c(x)}"`:''}>${f(x)}</td>`).join('')}</tr>`;
  return `<div class="scroll"><table class="frt frblk ftt"><thead><tr><th></th>${gr.map(([d,n])=>`<th colspan="${n}" class="ftd">${md(d)}</th>`).join('')}</tr><tr><th scope="col">時刻</th>${L.map(x=>`<th scope="col">${x.b*3}時</th>`).join('')}</tr></thead><tbody>
${row('天気',x=>ic(x.k))}${row('気温 ℃',x=>`<b>${r0(x.T)}</b>`)}${row('雪・雨',x=>x.sn>=.1&&x.sn>=x.rn?`${r1(x.sn)}<small>cm</small>`:x.rn>=.1?`${r1(x.rn)}<small>mm</small>`:'0',x=>x.sn>=.1&&x.sn>=x.rn?'ftsn':x.rn>=.1?'ftrn':'')}${row('降水 %',x=>x.PP==null?'—':x.PP)}${row('風 m/s',x=>`${r0(x.W)}<small>${x.D==null?'':D16[Math.round(x.D/45)%8*2]}</small>`)}${row('突風',x=>r0(x.G),x=>x.G>=15?'ftw':'')}
</tbody></table></div><p class="frn">その時刻から3時間の、量は合計、降水確率と風は最大です。</p>`;
}
const AG=['高い','ふつう','低い'];
function week(B){
  const W=B.days,q=W.slice(1),o=[];if(q.length>2){const lo=q.slice().sort((a,b)=>a.mn-b.mn)[0],hi=q.slice().sort((a,b)=>b.mx-a.mx)[0],s=q.filter(x=>x.sn>=5).sort((a,b)=>b.sn-a.sn),r=q.filter(x=>x.rn>=5).sort((a,b)=>b.rn-a.rn),f=q.filter(x=>x.k==='sun'||x.k==='partly');
    o.push(`気温がいちばん下がるのは${md(lo.d)}の${r0(lo.mn)}℃、いちばん上がるのは${md(hi.d)}の${r0(hi.mx)}℃です。`);if(s.length)o.push(`雪がまとまって降りそうなのは${s.slice(0,3).sort((a,b)=>a.d<b.d?-1:1).map(x=>`${md(x.d)}（${cm(x.sn)}）`).join('・')}です。`);if(r.length)o.push(`雨が多そうなのは${r.slice(0,3).sort((a,b)=>a.d<b.d?-1:1).map(x=>`${md(x.d)}（${mm(x.rn)}）`).join('・')}です。`);o.push(f.length?`晴れ間がありそうなのは${f.map(x=>md(x.d)).join('・')}です。`:'はっきり晴れそうな日は、いまのところありません。');}
  return `<p>${o.join('')}</p><div class="scroll"><table class="frt ftw7"><thead><tr><th scope="col">日</th><th scope="col">天気</th><th scope="col">最高／最低</th><th scope="col">雪・雨</th><th scope="col">降水</th><th scope="col">突風</th><th scope="col">一致度</th></tr></thead><tbody>${W.map(x=>`<tr><th scope="row">${md(x.d)}</th><td class="ftk">${ic(x.k)}${WN[x.k]}</td><td><b class="hot">${r0(x.mx)}</b>／<b class="cold">${r0(x.mn)}</b>℃</td><td>${x.sn>=.5?`雪${cm(x.sn).replace('約','')}`:''}${x.sn>=.5&&x.rn>=.5?'・':''}${x.rn>=.5?`雨${mm(x.rn).replace('約','')}`:''}${x.sn<.5&&x.rn<.5?'—':''}</td><td>${x.PP==null?'—':x.PP+'%'}</td><td>${r0(x.G)}m/s</td><td>${x.ag==null?'—':AG[x.ag]}</td></tr>`).join('')}</tbody></table></div>`;
}
function sure(B){
  const t=B.days.slice(0,2).map((D,i)=>D.ag==null?'':`${i?'明日':'今日'}は<b>${AG[D.ag]}</b>（最高気温の差${r1(D.dT)}℃・降水量の差${r1(D.dP)}mm）`).filter(Boolean),l=B.days.filter(x=>x.ag===2).map(x=>md(x.d));
  return `<p>4つの予報モデルの一致度は、${t.join('、')}です。${l.length?`${l.join('・')}はモデルの差が大きいので、新しい予報で確かめてください。`:''}</p>`;
}
/* ---------- 画面 ---------- */
let box,ctl,T=null,S=null,seq=0,cur=null;
const nm=t=>t.n.replace(/^札幌市(.+区)$/,'$1');
function chips(q=''){
  const v=q.trim().replace(/^北海道/,'').normalize('NFKC'),kana=v.replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)),b=(t,n)=>`<button type="button" data-c="${t.c}" aria-pressed="${!!S&&S.c===t.c}">${esc(n||t.n)}</button>`,o=ctl.querySelector('.ftc');
  if(!v){o.innerHTML=`<h4>札幌市</h4><div class="ftl">${T.filter(t=>/^札幌市/.test(t.n)).map(t=>b(t,nm(t))).join('')}</div><h4>ほかの市</h4><div class="ftl">${CITY.map(n=>b(T.find(t=>t.n===n))).join('')}</div>`;return;}
  const L=T.filter(t=>t.n.includes(v)||t.y.includes(kana)).slice(0,24);o.innerHTML=L.length?`<div class="ftl">${L.map(t=>b(t)).join('')}</div>`:'<p class="frn">一覧にありません。「住所で探す」を押すと、国土地理院の住所検索で探します。</p>';
}
async function addr(q){
  const o=ctl.querySelector('.ftc'),v=q.trim();if(v.length<2)return;o.innerHTML='<p class="frn">探しています…</p>';
  try{const r=(await (await fetch('https://msearch.gsi.go.jp/address-search/AddressSearch?q='+encodeURIComponent(v))).json()).filter(x=>/^北海道/.test(x.properties.title)).slice(0,12);
    o.innerHTML=r.length?`<div class="ftl">${r.map((x,i)=>`<button type="button" data-i="${i}">${esc(x.properties.title.replace('北海道',''))}</button>`).join('')}</div>`:'<p class="frn">北海道の中では見つかりませんでした。</p>';
    o.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{const x=r[+b.dataset.i],[lon,lat]=x.geometry.coordinates;pick({c:'x',n:x.properties.title.replace('北海道',''),lat:+lat.toFixed(4),lon:+lon.toFixed(4),e:null});});
  }catch(e){o.innerHTML='<p class="err">住所を調べられませんでした。</p>';}
}
function pick(t){S=t;LS.set(t);ctl.querySelector('input').value='';chips();run(false);if(innerWidth<900)box.closest('.frout').scrollIntoView({block:'start'});}
async function run(force){
  const my=++seq,t=S;box.innerHTML=`<div class="frload"><span class="frspin" aria-hidden="true"></span>${esc(t.n)}の予報を取得しています…</div>`;
  let R;try{R=await Api.get({...NS.Q.town(t),force:!!force});}catch(e){if(my===seq)box.innerHTML=`<div class="frerr"><b>予報データを取得できませんでした</b>。<br>${esc(window.NatureApi.msg(e))}。</div>`;return;}
  if(my!==seq)return;const B=build(R.list[0]);cur={t,B,R};
  if(!B.days.length||B.days[0].d!==B.today){box.innerHTML='<div class="frerr"><b>今日の予報データが足りません</b>。時間をおいて「更新」を押してください。</div>';return;}
  const [a,b]=B.days,f=Math.floor(B.hour/3),late=B.hour>=18,N=B.night,sun=B.sun?B.sun.time.findIndex((x,i)=>x===a.d&&B.sun.sunrise[i]&&B.sun.sunset[i]):-1,sp=[];
  sp.push(`<b>${late?'今夜':'今日'}</b>：${flow(a,f)}。最高${r0(a.mx)}℃・最低${r0(a.mn)}℃。`);if(b)sp.push(`<b>明日</b>：${flow(b)}。最高${r0(b.mx)}℃・最低${r0(b.mn)}℃。`);
  if(N.sn>=1)sp.push(`<b>雪</b>：これから${N.h===7?'今朝':'明日の朝'}7時までに${cm(N.sn)}。`);else if(N.rn>=1)sp.push(`<b>雨</b>：これから${N.h===7?'今朝':'明日の朝'}7時までに${mm(N.rn)}。`);
  const card=(D,n)=>D?`<div class="ftcd"><h3>${n}<small>${md(D.d)}</small></h3><p>${ic(D.k)}<b class="hot">${r0(D.mx)}</b><i>／</i><b class="cold">${r0(D.mn)}</b><small>℃</small></p><small>${D.sn>=.5?`雪 ${cm(D.sn)}　`:D.rn>=.5?`雨 ${mm(D.rn)}　`:''}${D.PP==null?'':`降水 ${D.PP}%`}</small></div>`:'';
  const sec=(t,h)=>`<section class="frs"><h3>${t}</h3><div class="frb">${h}</div></section>`;
  box.innerHTML=`<div class="frhead"><h2><span>${esc(t.n)}</span></h2><p class="upd">${R.stale?'':`<b>${Api.stamp(R.at)}</b> 取得・4モデルの中央値`}</p></div>${Api.note(R)}
<div class="ftcds">${card(a,'今日')}${card(b,'明日')}</div><div class="frsum"><h3>要点</h3><ul>${sp.map(x=>`<li>${x}</li>`).join('')}</ul></div>
${sec(late?'今日と今夜':'今日',dayText(a,B.yM,f,f>0)+(sun<0?'':`<p>日の出は${B.sun.sunrise[sun].slice(11).replace(/^0/,'')}、日の入りは${B.sun.sunset[sun].slice(11)}です。</p>`))}${b?sec('明日',dayText(b,a.mx,0)):''}${sec('時間ごと',hours(B))}${sec('暮らしのメモ',life(B))}${sec('1週間',week(B))}${sec('予報の確かさ',sure(B))}
<p class="frofc">警報・注意報は、このページでは扱っていません。<a href="https://www.jma.go.jp/bosai/warning/" target="_blank" rel="noopener">気象庁の警報・注意報</a>を確かめてください。</p>`;
  if(force&&!R.net&&!R.stale){const p=document.createElement('p');p.className='frn';p.textContent=Api.recent(R.at);box.querySelector('.frhead').after(p);}
}
/* c＝選ぶ欄、b＝予報を出す所 */
async function mount(c,b){
  ctl=c;box=b;ctl.innerHTML=`<form class="ftq" role="search"><input type="search" aria-label="市区町村か住所" placeholder="市区町村・住所" autocomplete="off"><button class="btn">住所で探す</button></form><div class="ftc"></div>`;
  T=(await window.NatureData.load('towns')).list;const s=LS.get();S=s&&(T.find(t=>t.c===s.c)||(isFinite(s.lat)&&isFinite(s.lon)&&s.n?s:null))||T.find(t=>t.n==='札幌市白石区');
  const i=ctl.querySelector('input');i.oninput=()=>chips(i.value);ctl.querySelector('form').onsubmit=e=>{e.preventDefault();addr(i.value);};
  ctl.querySelector('.ftc').onclick=e=>{const q=e.target.closest('[data-c]');if(q)pick(T.find(t=>t.c===q.dataset.c));};
  chips();await run(false);
}
return {mount,run,build,flow,dayText,life,week,get cur(){return cur;}};
})();
