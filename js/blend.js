/* 前もって Blender（3Dソフト）で作った絵を見せる画面。絵の作り方は tools/ski3d/（日当たり）と tools/view3d/（展望台からの山）
   ・NatureBlend.sun(o)      … SKI：スキー場の日当たりと影。日と時刻を選ぶ（data/ski-sun/）
   ・NatureBlend.pano(box)   … SCOPE「絶景」：展望台から見える山と名前（data/view/） */
window.NatureBlend=(()=>{
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const ver=u=>u+(window.NV?'?v='+window.NV:'');
  const get=async u=>{const r=await fetch(ver(u));if(!r.ok)throw new Error('データを読み込めませんでした');return r.json();};
  /* 出典の書き方は、国土地理院コンテンツ利用規約の「加工して利用する場合の記載例」に合わせる */
  const GSI=x=>`<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>（${x}）を加工して作成`;
  const near=(L,f)=>L.reduce((a,b)=>f(b)<f(a)?b:a);

  /* ---------- スキー場の日当たり ---------- */
  const HAS=new Set(['u3']);   /* 絵を作ったスキー場 */
  const C=['#173f86','#ffe48f','#ff9416'],T=['日かげ','弱い日ざし','日なた'];
  let dlg=null,seq=0;
  async function sun(o){
    if(!dlg){dlg=document.createElement('dialog');dlg.className='mdlg skartd bsund';dlg.setAttribute('aria-labelledby','bsT');document.body.append(dlg);dlg.addEventListener('click',e=>{if(e.target===dlg||e.target.closest('.dlgx'))dlg.close();});}
    const my=++seq;
    dlg.innerHTML=`<div class="mdlgh"><div><h2 id="bsT">${esc(o.n)}の日当たり${window.NatureQ('<p>太陽の位置と、国土地理院の標高（1m・5m間隔）から計算した、晴れた日の日なたと日かげです。割合は、コースの線の長さで数えています。</p><p>「弱い日ざし」は、雪面にすれすれ（10度未満）で当たる所です。</p><p><b>山の形がつくる影だけ</b>です。木・建物・雲の影は入っていません。</p>')}</h2></div><button type="button" class="dlgx" aria-label="閉じる">×</button></div><div class="mdlgb"><p class="wait">読み込み中…</p></div>`;
    if(!dlg.open)dlg.showModal();
    const b=dlg.querySelector('.mdlgb');let J;
    try{J=await get(`data/ski-sun/${o.id}.json`);}catch(e){if(my===seq)b.innerHTML=`<p class="err">${esc(window.NatureApi.msg(e))}。</p>`;return;}
    if(my!==seq)return;
    /* 初めは、今日にいちばん近い日の昼 */
    const doy=d=>{const x=new Date(d);return (x-Date.UTC(x.getUTCFullYear(),0,1))/864e5;},n=doy(Date.now()+9*36e5),gap=d=>{const a=Math.abs(doy(d.date)-n);return Math.min(a,365-a);};
    let day=near(J.days,gap),h=12,on='';
    /* 同じコースの線はまとめる */
    const M=new Map();for(const r of J.runs)if(r.c){const m=M.get(r.c)||{c:r.c,n:r.n,L:[]};m.L.push(r);M.set(r.c,m);}
    const pct=(m,k)=>{const t=m.L.reduce((a,r)=>a+r.len,0);return [0,1,2].map(i=>m.L.reduce((a,r)=>a+r.r[k][i]*r.len,0)/t);};
    b.innerHTML=`<div class="bsun"><div class="bsuc"><div class="seg" id="bsD" role="group" aria-label="日">${J.days.map(d=>`<button type="button" data-k="${d.k}">${esc(d.n)}</button>`).join('')}</div><div class="seg" id="bsH" role="group" aria-label="時刻">${J.days[0].h.map(x=>`<button type="button" data-h="${x[0]}">${x[0]}時</button>`).join('')}</div>
<p class="bslg">${[2,1,0].map(i=>`<span><i style="background:${C[i]}"></i>${T[i]}</span>`).join('')}</p><ul class="bsl" id="bsL"></ul></div>
<div class="bsm"><img id="bsI" width="${J.w}" height="${J.h}" alt=""><svg viewBox="0 0 ${J.w} ${J.h}" aria-hidden="true"></svg></div>
<p class="bsn">${GSI('標高タイル（基盤地図情報数値標高モデル）、写真')}（高さ1.3倍）。コース：© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a></p></div>`;
    const $=s=>b.querySelector(s),svg=$('svg'),im=$('#bsI');
    const path=p=>'M'+p.map(q=>q.join(' ')).join('L');
    const paint=()=>{
      const k=`${day.k}-${String(h).padStart(2,'0')}`,s=day.h.find(x=>x[0]===h);
      b.querySelectorAll('#bsD button').forEach(x=>x.setAttribute('aria-pressed',x.dataset.k===day.k));b.querySelectorAll('#bsH button').forEach(x=>x.setAttribute('aria-pressed',+x.dataset.h===h));
      im.src=ver(`data/ski-sun/${o.id}-${k}.webp`);im.alt=`${o.n}の、${day.n} ${h}時の日当たり`;
      let g='',t='';
      for(const r of J.runs){const dim=on&&r.c!==on?' opacity=".22"':'';g+=`<g${dim}><path d="${path(r.p)}" stroke="#fff" stroke-width="${r.c?11:7}"/>`;
        const v=r.s[k];let i=0;while(i<v.length-1||i===0){let j=i+1;while(j<v.length&&v[j]===v[i])j++;const seg=r.p.slice(i,Math.min(j+1,r.p.length));if(seg.length>1)g+=`<path d="${path(seg)}" stroke="${C[+v[i]]}" stroke-width="${r.c?7:4}"/>`;i=j;if(j>=v.length)break;}
        g+='</g>';}
      const q=innerWidth<=760?1.75:1;   /* スマホでは、図の中の文字を大きくする */
      const used=[];for(const m of M.values()){const r=near(m.L,x=>-x.len);let best=null;for(const f of [.5,.35,.65,.22,.78]){const v=r.p[Math.floor(f*(r.p.length-1))];for(const [dx,dy] of [[44,0],[-44,0],[0,-22],[0,22],[58,-20],[-58,-20]]){const x=v[0]+dx*q,y=v[1]+dy*q;if(x<36*q||x>J.w-36*q)continue;const c=used.reduce((a,u)=>a+(Math.abs(u[0]-x)<62*q&&Math.abs(u[1]-y)<27*q?100:0),0)+J.runs.reduce((a,w)=>a+w.p.filter(z=>Math.abs(z[0]-x)<32*q&&Math.abs(z[1]-y)<13*q).length,0)+Math.abs(dy)*.02;if(!best||c<best[0])best=[c,x,y];}}
        used.push([best[1],best[2]]);t+=`<g${on&&m.c!==on?' opacity=".3"':''}><g transform="translate(${best[1]},${best[2]}) scale(${q})"><rect x="-29" y="-12" width="58" height="24" fill="#fff"/><text y="6.5">${esc(m.c)}</text></g></g>`;}
      if(J.peak){const [x,y]=J.peak.p;t+=`<path d="M${x-9} ${y+4}L${x} ${y-12}L${x+9} ${y+4}Z" fill="#0f2740" stroke="#fff" stroke-width="2"/><text class="pk" x="${x+16}" y="${y-6}">${esc(J.peak.n)}</text>`;}
      /* 方位と、日のさす向き（上から見た向き） */
      const N=360-J.view,R=(a,r)=>[Math.sin(a*Math.PI/180)*r,-Math.cos(a*Math.PI/180)*r],nt=R(N,25);
      t+=`<g transform="translate(${J.w-20-50*q},${20+50*q}) scale(${q})"><circle r="50" fill="#fff"/><g transform="rotate(${N})"><path d="M0 -48L8 -36H-8Z" fill="#0f2740"/></g><text class="nn" x="${nt[0].toFixed(1)}" y="${(nt[1]+5).toFixed(1)}">北</text><g transform="rotate(${N+s[1]})"><circle cy="-38" r="8" fill="#ff9416"/><path d="M0 -26V6M-6 -1L0 7L6 -1" stroke="#ff9416" stroke-width="4" fill="none"/></g></g>`;
      svg.innerHTML=`<g fill="none" stroke-linecap="round" stroke-linejoin="round">${g}</g>${t}`;
      const L=[...M.values()].map(m=>({m,p:pct(m,k)})).sort((x,y)=>y.p[0]-x.p[0]||x.p[2]-y.p[2]);
      $('#bsL').innerHTML=L.map(({m,p})=>`<li><button type="button" data-c="${esc(m.c)}" aria-pressed="${on===m.c}"><span><small>${esc(m.c)}</small>${esc(m.n)}</span><b>${Math.round(p[0])}<small>%</small></b><i aria-hidden="true">${[0,1,2].map(i=>`<u style="width:${p[i].toFixed(1)}%;background:${C[2-i]}"></u>`).join('')}</i></button></li>`).join('');
    };
    b.onclick=e=>{const x=e.target.closest('[data-k],[data-h],[data-c]');if(!x)return;if(x.dataset.k)day=J.days.find(d=>d.k===x.dataset.k);else if(x.dataset.h)h=+x.dataset.h;else on=on===x.dataset.c?'':x.dataset.c;
      const c=x.dataset.c;paint();if(c)b.querySelector(`[data-c="${CSS.escape(c)}"]`).focus();};
    paint();
  }

  /* ---------- 展望台から見える山 ---------- */
  let PJ=null,lit='day';
  async function pano(box){
    try{PJ=PJ||await get('data/view/hokusei.json');}catch(e){box.innerHTML=`<p class="err">${esc(window.NatureApi.msg(e))}。</p>`;return;}
    if(!box.isConnected)return;
    const J=PJ,TOP=96,H=J.h+TOP,X=a=>(a-J.a0)*J.ppd,Y=e=>TOP+(J.e1-e)*J.ppd;
    const LB=150;   /* 名前の下の高さ */
    /* 名前の場所：高い山から順に置く。入らない山は、名前を出さない */
    const used=[],put=[];
    for(const p of J.peaks.slice().sort((a,b)=>b.w-a.w)){const x=X(p.az);let at=null;for(const d of [0,9,-9,18,-18,27,-27,36,-36])if(x+d>10&&x+d<J.w-10&&!used.some(u=>Math.abs(u-x-d)<18)){at=x+d;break;}if(at==null)continue;used.push(at);put.push({...p,x,at});}
    box.innerHTML=`<h3 class="sch3">展望台から見える山${window.NatureQ(`<p>${esc(J.ct)}「${esc(J.n)}」から見た山並みを、国土地理院の標高（10m間隔）で作った立体の絵です。写真ではありません。</p><p>縦の強調はしていません。雪と森の色は、標高でつけた目安です。木や建物は入っていないので、実際は手前が隠れることがあります。</p><p>「夕方」は、1月20日の日の入り（${J.sset}）の12分前の光です。日の出の印は、その日に太陽が山から顔を出す場所と時刻です。</p>`)}</h3>
<div class="bpc"><b>${esc(J.ct)}・${esc(J.n)}</b><div class="seg" role="group" aria-label="光">${J.light.map(l=>`<button type="button" data-l="${l.id}">${esc(l.name)}</button>`).join('')}</div></div>
<div class="bpw" tabindex="0" aria-label="${esc(J.n)}から見える山並み。左右に動かせます"><div class="bps" style="--ar:${J.w}/${H}"><img alt="" style="top:${TOP/H*100}%"><svg viewBox="0 0 ${J.w} ${H}">${J.rise.map(r=>`<g class="rs"><circle cx="${X(r.az)}" cy="${Y(r.el)}" r="9"/><text x="${X(r.az)}" y="${Y(r.el)+34}">日の出 ${esc(r.n)}</text><text x="${X(r.az)}" y="${Y(r.el)+53}">${r.t.replace(/^0/,'')}</text></g>`).join('')}${put.map(p=>`<g class="pk" data-p="${esc(p.name)}" role="button" tabindex="-1"><rect x="${p.at-9}" y="0" width="18" height="${LB}" fill="transparent"/><path d="M${p.at} ${LB+3}V${LB+12}L${p.x} ${Math.max(LB+14,Y(p.el)-4)}"/><text x="${p.at}" y="${LB}">${esc(p.short)}</text></g>`).join('')}</svg></div></div>
<div class="bpo" aria-hidden="true"><img alt=""><i></i></div><p class="bpi" role="status"></p><p class="bsn">${GSI('標高タイル（基盤地図情報数値標高モデル）')}。展望台の位置：© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a></p>`;
    const w=box.querySelector('.bpw'),ov=box.querySelector('.bpo'),kn=ov.querySelector('i'),info=box.querySelector('.bpi');
    const light=()=>{box.querySelectorAll('[data-l]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.l===lit));box.querySelector('.bps').dataset.light=ov.dataset.light=lit;for(const i of box.querySelectorAll('img'))i.src=ver(`data/view/hokusei-${lit}.webp`);};
    const knob=()=>{kn.style.left=w.scrollLeft/w.scrollWidth*100+'%';kn.style.width=w.clientWidth/w.scrollWidth*100+'%';};
    const say=n=>{const p=J.peaks.find(q=>q.name===n);if(!p)return;box.querySelectorAll('.pk').forEach(g=>g.classList.toggle('on',g.dataset.p===n));info.innerHTML=`<b>${esc(p.name)}</b> ${p.elev.toLocaleString('ja-JP')}m・${Math.round(p.km)}km先`;};
    w.addEventListener('scroll',knob,{passive:true});new ResizeObserver(knob).observe(w);
    const jump=e=>{const r=ov.getBoundingClientRect();w.scrollLeft=(e.clientX-r.left)/r.width*w.scrollWidth-w.clientWidth/2;};
    ov.onpointerdown=e=>{ov.setPointerCapture(e.pointerId);jump(e);};ov.onpointermove=e=>{if(e.buttons)jump(e);};
    /* パソコンでは、つかんで動かす */
    let g=null;w.onpointerdown=e=>{if(e.pointerType==='mouse')g=[e.clientX,w.scrollLeft];};w.onpointermove=e=>{if(g&&e.buttons)w.scrollLeft=g[1]-(e.clientX-g[0]);else g=null;};
    box.onclick=e=>{const l=e.target.closest('[data-l]');if(l){lit=l.dataset.l;light();return;}const p=e.target.closest('[data-p]');if(p)say(p.dataset.p);};
    light();const st=X(J.start)/J.w;requestAnimationFrame(()=>{w.scrollLeft=st*w.scrollWidth-w.clientWidth/2;knob();});say(J.first);
  }
  return {sun,pano,has:id=>HAS.has(id)};
})();
