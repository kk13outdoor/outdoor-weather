/* ゲレンデの詳しい天気：開いたスキー場の「山頂」と「山麓」を、1時間ごとに取って出す。
   地図の天気札（ski.js）と、時刻・日を共有する */
window.NatureSkiWx=(()=>{'use strict';
const U=window.NatureUtil,esc=U.esc,KEY='nature.ski.d.v1.',KEEP=36e5;
const V=['temperature_2m','apparent_temperature','precipitation','precipitation_probability','weather_code','wind_speed_10m','wind_direction_10m','wind_gusts_10m','wind_speed_925hPa','wind_direction_925hPa','wind_speed_850hPa','wind_direction_850hPa','snow_depth','freezing_level_height','visibility'];
const mem={},pend={},subs=new Set();let st={id:null,day:null,hour:9};
const WD='日月火水木金土',jst=()=>new Date(Date.now()+9*36e5).toISOString();
const md=d=>{const [y,m,dd]=d.split('-').map(Number);return `${m}/${dd}(${WD[new Date(Date.UTC(y,m-1,dd)).getUTCDay()]})`;};
const frac=t=>t<=0?1:t>=2?0:1-t/2;
const DIR=['北','北北東','北東','東北東','東','東南東','南東','南南東','南','南南西','南西','西南西','西','西北西','北西','北北西'];
const dir=d=>d==null?'':DIR[Math.round(d/22.5)%16];
const wxKey=(c,sn,rn)=>c>=95?'thunder':rn>=.1&&rn*1.3>=sn?'rain':sn>=.1?'snow':c===45||c===48?'fog':c<=1?'sun':c===2?'partly':c==null?'cloud':c>=71&&c<=86?'snow':c>=51&&c<=67?'rain':'cloud';
const WN={sun:'晴れ',partly:'晴れ時々くもり',cloud:'くもり',fog:'霧',rain:'雨',snow:'雪',thunder:'雷'};
const icon=k=>`<svg class="skic" role="img" aria-label="${WN[k]}"><use href="#i-${k}"/></svg>`;
const r=v=>v==null?'—':String(Math.round(v)+0),r1=v=>v==null?'—':v<.05?'0':v<10?String(Math.round(v*10)/10):r(v);

/* 山頂の高さの風：地上10m・925hPa（約750m）・850hPa（約1450m）から按分 */
function windAt(h,i,el){
  const g=k=>h[k]?h[k][i]:null,P=[];
  if(g('wind_speed_10m')!=null)P.push([Math.min(el,740),g('wind_speed_10m'),g('wind_direction_10m')]);
  if(el>750&&g('wind_speed_925hPa')!=null)P.push([750,g('wind_speed_925hPa'),g('wind_direction_925hPa')]);
  if(el>750&&g('wind_speed_850hPa')!=null)P.push([1450,g('wind_speed_850hPa'),g('wind_direction_850hPa')]);
  if(!P.length)return [null,null];
  if(el<=P[0][0]||P.length<2)return [P[0][1],P[0][2]];
  for(let k=1;k<P.length;k++)if(el<=P[k][0]){const a=P[k-1],b=P[k],t=(el-a[0])/(b[0]-a[0]||1);return [a[1]+(b[1]-a[1])*t,t<.5?a[2]:b[2]];}
  const z=P.at(-1);return [z[1],z[2]];
}
function side(h,el,n){
  const o={el,T:[],A:[],sn:[],rn:[],PP:[],C:[],W:[],D:[],G:[],SD:[],FL:[],VIS:[]},g=(k,i)=>h[k]&&h[k][i]!=null?h[k][i]:null,f1=v=>v==null?null:Math.round(v*10)/10;
  for(let i=0;i<n;i++){
    const t=g('temperature_2m',i),p=g('precipitation',i),[w,d]=windAt(h,i,el),sd=g('snow_depth',i);
    o.T.push(f1(t));o.A.push(f1(g('apparent_temperature',i)));
    o.sn.push(t==null||p==null?null:Math.round(p*frac(t)*U.snowRate(t)*100)/100);o.rn.push(t==null||p==null?null:Math.round(p*(1-frac(t))*100)/100);
    o.PP.push(g('precipitation_probability',i));o.C.push(g('weather_code',i));o.W.push(f1(w));o.D.push(d);o.G.push(f1(g('wind_gusts_10m',i)));
    o.SD.push(sd==null?null:Math.round(sd*100));o.FL.push(g('freezing_level_height',i));o.VIS.push(g('visibility',i));
  }
  return o;
}
function load(o){
  const id=o.id,c=mem[id];if(c&&Date.now()-c.at<KEEP)return Promise.resolve(c);
  try{const s=JSON.parse(localStorage.getItem(KEY+id));if(s&&Date.now()-s.at<KEEP&&s.t[0].slice(0,10)===jst().slice(0,10))return Promise.resolve(mem[id]=s);}catch(e){}
  if(pend[id])return pend[id];
  const base=o.el?o.el[0]:200,top=o.el?o.el[1]:base+200;
  const q=new URLSearchParams({latitude:`${o.lat},${o.lat}`,longitude:`${o.lon},${o.lon}`,elevation:`${Math.round(top)},${Math.round(base)}`,hourly:V.join(),daily:'sunrise,sunset',wind_speed_unit:'ms',timezone:'Asia/Tokyo',forecast_days:7});
  return pend[id]=(async()=>{
    const ac=new AbortController(),t=setTimeout(()=>ac.abort(),30000);
    try{
      const res=await fetch('https://api.open-meteo.com/v1/forecast?'+q,{signal:ac.signal});if(!res.ok)throw new Error(res.status===429?'予報サービスが混み合っています':'HTTP '+res.status);
      const j=await res.json(),a=Array.isArray(j)?j:[j,j],h=a[0].hourly,n=h.time.length,sun={};
      (a[0].daily?.time||[]).forEach((d,i)=>{sun[d]=[a[0].daily.sunrise[i].slice(11,16),a[0].daily.sunset[i].slice(11,16)];});
      const d={at:Date.now(),t:h.time,top:side(h,Math.round(top),n),base:side(a[1].hourly,Math.round(base),n),sun};
      mem[id]=d;try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k&&k.startsWith(KEY)&&k!==KEY+id)localStorage.removeItem(k);}localStorage.setItem(KEY+id,JSON.stringify(d));}catch(e){}
      return d;
    }finally{clearTimeout(t);delete pend[id];}
  })();
}
/* ---------- 日と時刻を、地図と共有する ---------- */
const days=d=>[...new Set(d.t.map(x=>x.slice(0,10)))];
const nowHour=()=>+jst().slice(11,13);
function start(id,want){st={id,day:null,hour:9,want};subs.clear();}
function set(p){
  Object.assign(st,p);if(p.day&&p.hour==null)st.hour=st.day===jst().slice(0,10)?nowHour():9;
  for(const f of subs)f(st);
}
const on=f=>{subs.add(f);return ()=>subs.delete(f);};
const at=(d,day,hour)=>d.t.indexOf(`${day}T${String(hour).padStart(2,'0')}:00`);
function point(d,side,i){const s=d[side];return i<0||s.T[i]==null?null:{el:s.el,T:s.T[i],A:s.A[i],sn:s.sn[i],rn:s.rn[i],W:s.W[i],D:s.D[i],G:s.G[i],k:wxKey(s.C[i],s.sn[i],s.rn[i])};}

/* ---------- 画面 ---------- */
function dayStat(d,side,day){
  const s=d[side],ix=d.t.map((t,i)=>t.startsWith(day)?i:-1).filter(i=>i>=0),v=k=>ix.map(i=>s[k][i]).filter(x=>x!=null),mx=k=>v(k).length?Math.max(...v(k)):null,mn=k=>v(k).length?Math.min(...v(k)):null,sum=k=>v(k).length?v(k).reduce((a,b)=>a+b,0):null;
  const day9=ix.filter(i=>{const h=+d.t[i].slice(11,13);return h>=9&&h<=16;}),cnt={};for(const i of day9){const k=wxKey(s.C[i],s.sn[i],s.rn[i]);cnt[k]=(cnt[k]||0)+1;}
  const sn9=day9.reduce((a,i)=>a+(s.sn[i]||0),0),rn9=day9.reduce((a,i)=>a+(s.rn[i]||0),0);
  const k=cnt.thunder?'thunder':rn9>=.5&&rn9*1.3>=sn9?'rain':sn9>=1?'snow':Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a])[0]||'cloud';
  return {k,hi:mx('T'),lo:mn('T'),feel:mn('A'),sn:sum('sn'),rn:sum('rn'),w:mx('W'),g:mx('G'),sd:s.SD[ix[Math.min(9,ix.length-1)]],fl0:mn('FL'),fl1:mx('FL')};
}
function card(t,x){
  return `<div class="skpt"><h4>${t}</h4><p class="skpw">${icon(x.k)}<b>${r(x.hi)}<small>／</small>${r(x.lo)}<small>℃</small></b></p><dl>
<div><dt>降雪</dt><dd><b>${r(x.sn)}</b>cm</dd></div><div><dt>雨</dt><dd><b>${r1(x.rn)}</b>mm</dd></div>
<div><dt>風</dt><dd class="${x.w>=20?'bad':x.w>=12?'warn':''}"><b>${r(x.w)}</b>m/s</dd></div><div><dt>突風</dt><dd><b>${r(x.g)}</b>m/s</dd></div>
<div><dt>体感</dt><dd><b>${r(x.feel)}</b>℃</dd></div><div><dt>積雪</dt><dd><b>${r(x.sd)}</b>cm</dd></div></dl></div>`;
}
function chart(d,day){
  const ix=d.t.map((t,i)=>t.startsWith(day)?i:-1).filter(i=>i>=0),W=720,L=44,R=8,cw=(W-L-R)/24;
  const T=ix.flatMap(i=>[d.top.T[i],d.base.T[i]]).filter(x=>x!=null);if(!T.length)return '';
  const t0=Math.floor(Math.min(...T,0)-1),t1=Math.ceil(Math.max(...T,0)+1),Y=v=>96-(v-t0)/(t1-t0||1)*82;
  const mx=Math.max(1,...ix.flatMap(i=>[(d.top.sn[i]||0)+(d.top.rn[i]||0),(d.base.sn[i]||0)+(d.base.rn[i]||0)]));
  let o=`<text x="0" y="12" class="sky">気温℃</text><line x1="${L}" x2="${W-R}" y1="${Y(0)}" y2="${Y(0)}" class="sk0"/><text x="${L-6}" y="${Y(0)+4}" text-anchor="end" class="sky">0</text>`;
  for(const [s,c] of [['base','skt2'],['top','skt1']]){let p='';ix.forEach(i=>{const v=d[s].T[i],h=+d.t[i].slice(11,13);if(v!=null)p+=(p?'L':'M')+(L+cw*(h+.5)).toFixed(1)+' '+Y(v).toFixed(1);});o+=`<path d="${p}" class="${c}"/>`;}
  [['top','山頂',140],['base','山麓',184]].forEach(([s,n,base])=>{o+=`<text x="0" y="${base-6}" class="sky">${n}</text><line x1="${L}" x2="${W-R}" y1="${base}" y2="${base}" class="skax"/>`;
    ix.forEach(i=>{const h=+d.t[i].slice(11,13),sn=d[s].sn[i]||0,rn=d[s].rn[i]||0;if(sn+rn<.05)return;const v=sn>=rn?sn:rn,H=Math.max(1.5,v/mx*32);o+=`<rect x="${(L+cw*h+2).toFixed(1)}" y="${(base-H).toFixed(1)}" width="${(cw-4).toFixed(1)}" height="${H.toFixed(1)}" class="${sn>=rn?'sksn':'skrn'}"/>`;});});
  for(let h=0;h<24;h+=3)o+=`<text x="${(L+cw*(h+.5)).toFixed(1)}" y="200" text-anchor="middle" class="sky">${h}時</text>`;
  return `<svg class="skch" viewBox="0 0 ${W} 204" role="img" aria-label="時間ごとの気温と降雪のグラフ"><rect class="skcur" x="${(L+cw*st.hour).toFixed(1)}" y="4" width="${cw.toFixed(1)}" height="182"/>${o}</svg>
<p class="skchl"><span><i class="l1"></i>気温・山頂</span><span><i class="l2"></i>気温・山麓</span><span><i class="b1"></i>雪（cm）</span><span><i class="b2"></i>雨（mm）</span><span>棒の最大 ${r1(mx)}</span></p>`;
}
function table(d,day){
  const ix=d.t.map((t,i)=>t.startsWith(day)?i:-1).filter(i=>i>=0),today=day===jst().slice(0,10),now=nowHour();
  const row=(h,f,cls)=>`<tr><th scope="row">${h}</th>${ix.map(i=>{const hr=+d.t[i].slice(11,13);return `<td class="${hr===st.hour?'sel':''}${today&&hr<now?' past':''} ${cls?cls(i):''}">${f(i)}</td>`;}).join('')}</tr>`;
  const amt=s=>i=>{const a=d[s].sn[i],b=d[s].rn[i];return a==null?'—':a>=.1?r1(a)+'<small>cm</small>':b>=.1?'雨'+r1(b)+'<small>mm</small>':'<small>0</small>';};
  const wc=v=>v>=20?'bad':v>=12?'warn':'';
  return `<div class="scroll skhx"><table class="sktab skhr"><thead><tr><th scope="col">時刻</th>${ix.map(i=>{const hr=+d.t[i].slice(11,13);return `<th scope="col" class="${hr===st.hour?'sel':''}"><button type="button" data-h="${hr}">${hr}時</button></th>`;}).join('')}</tr></thead><tbody>
<tr class="skgr"><th colspan="${ix.length+1}"><span>山頂（${U.fmtE(d.top.el)}m）</span></th></tr>
${row('天気',i=>icon(wxKey(d.top.C[i],d.top.sn[i],d.top.rn[i])))}${row('雪・雨',amt('top'))}${row('気温',i=>r(d.top.T[i])+'℃')}${row('体感',i=>r(d.top.A[i])+'℃')}
${row('風',i=>d.top.W[i]==null?'—':`${r(d.top.W[i])}<small>m/s</small><small class="skdir">${dir(d.top.D[i])}</small>`,i=>wc(d.top.W[i]))}${row('突風',i=>d.top.G[i]==null?'—':r(d.top.G[i])+'<small>m/s</small>',i=>wc(d.top.G[i]-5))}
<tr class="skgr"><th colspan="${ix.length+1}"><span>山麓（${U.fmtE(d.base.el)}m）</span></th></tr>
${row('天気',i=>icon(wxKey(d.base.C[i],d.base.sn[i],d.base.rn[i])))}${row('雪・雨',amt('base'))}${row('気温',i=>r(d.base.T[i])+'℃')}${row('風',i=>d.base.W[i]==null?'—':`${r(d.base.W[i])}<small>m/s</small><small class="skdir">${dir(d.base.D[i])}</small>`)}
<tr class="skgr"><th colspan="${ix.length+1}"><span>全体</span></th></tr>
${row('降水確率',i=>d.top.PP[i]==null?'—':d.top.PP[i]+'%')}${row('0℃の高さ',i=>d.top.FL[i]==null?'—':U.fmtE(Math.round(d.top.FL[i]/50)*50)+'<small>m</small>')}${row('見通し',i=>{const v=d.top.VIS[i];return v==null?'—':v<1000?r(v/100)*100+'<small>m</small>':r(v/1000)+'<small>km</small>';},i=>d.top.VIS[i]!=null&&d.top.VIS[i]<500?'warn':'')}
</tbody></table></div>`;
}
function week(d){
  return `<div class="scroll"><table class="sktab skwt"><thead><tr><th scope="col">日</th><th scope="col">天気</th><th scope="col">気温</th><th scope="col">雪</th><th scope="col">雪・山麓</th><th scope="col">風</th></tr></thead><tbody>
${days(d).map(day=>{const a=dayStat(d,'top',day),b=dayStat(d,'base',day);return `<tr class="${day===st.day?'sel':''}"><th scope="row"><button type="button" data-day="${day}">${md(day)}</button></th><td>${icon(a.k)}</td><td>${r(a.hi)}／${r(a.lo)}℃</td><td><b>${r(a.sn)}</b>cm</td><td>${r(b.sn)}cm</td><td class="${a.w>=20?'bad':a.w>=12?'warn':''}">${r(a.w)}m/s</td></tr>`;}).join('')}</tbody></table></div>`;
}
function render(box,d){
  if(!d.t.some(t=>t.startsWith(st.day))){box.innerHTML='<p class="muted">この日の詳しい予報はありません。</p>';return;}
  const a=dayStat(d,'top',st.day),b=dayStat(d,'base',st.day),sun=d.sun[st.day];
  const sc=box.querySelector('[data-k=tb][open] .skhx')?.scrollLeft;
  box.innerHTML=`<h4 class="skh4">${md(st.day)}${window.NatureQ(`Open-Meteo の予報（${new Date(d.at+9*36e5).toISOString().slice(11,16)} 取得）。風・突風はその日の最大、体感は最低です。標高に合わせた目安で、地形で強まる風は含みません。雪の量は降水量からの換算です。評価（A・B・C）は山の中腹の値で出しているため、数字が少し違うことがあります。`)}</h4><div class="skpts">${card(`山頂 <small>${U.fmtE(d.top.el)}m</small>`,a)}${card(`山麓 <small>${U.fmtE(d.base.el)}m</small>`,b)}</div>
<p class="skm">${sun?`日の出${sun[0]}・日の入り${sun[1]}　`:''}${a.fl0!=null?`0℃の高さ ${U.fmtE(Math.round(a.fl0/50)*50)}〜${U.fmtE(Math.round(a.fl1/50)*50)}m`:''}</p>
<h4 class="skh4">時間ごと</h4>${chart(d,st.day)}
<details class="skper2" data-k="tb"${st.tb?' open':''}><summary>1時間ごとの表</summary>${table(d,st.day)}</details>
<h4 class="skh4">7日間<small>山頂</small></h4>${week(d)}`;
  const tb=box.querySelector('[data-k=tb]');if(tb)tb.ontoggle=()=>{if(tb.open===!!st.tb)return;st.tb=tb.open;const c=tb.querySelector('thead th.sel');if(tb.open&&c)tb.querySelector('.skhx').scrollLeft=Math.max(0,c.offsetLeft-140);};
  const x=st.tb&&box.querySelector('.skhx');if(x){if(sc!=null)x.scrollLeft=sc;else{const c=x.querySelector('thead th.sel');if(c)x.scrollLeft=Math.max(0,c.offsetLeft-140);}}
}
/* 詳細画面の枠に、取得して描く */
function mount(box,o){
  box.innerHTML='<p class="wait">山頂と山麓の詳しい予報を取得中…</p>';
  return load(o).then(d=>{
    if(!box.isConnected||st.id!==o.id)return;
    {const ds=days(d),keep=ds.includes(st.day);set({day:keep?st.day:ds.includes(st.want)?st.want:ds[0],hour:keep?st.hour:null});}
    const paint=()=>{if(box.isConnected)render(box,d);};paint();on(paint);
    box.onclick=e=>{const h=e.target.closest('[data-h]');if(h)return set({hour:+h.dataset.h});const k=e.target.closest('[data-day]');if(k)set({day:k.dataset.day});};
    return d;
  }).catch(e=>{if(!box.isConnected||st.id!==o.id)return;box.innerHTML=`<p class="err">山頂と山麓の詳しい予報を取得できませんでした（${esc(e.name==='AbortError'?'時間切れ':e.message)}）。古い数字は出しません。</p><p><button type="button" class="btn">もう一度</button></p>`;box.querySelector('button').onclick=()=>mount(box,o);});
}
return {load,mount,start,set,on,at,point,icon,md,dir,days,get state(){return st;}};
})();
