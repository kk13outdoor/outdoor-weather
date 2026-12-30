/* 動きの仕上げ（css/motion.css と対）。ほかのJSは変えず、画面の変化を見て動きを足すだけ */
(()=>{'use strict';
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE='cubic-bezier(.22,1,.36,1)',root=document.documentElement;
const $$=(s,r=document)=>r.querySelectorAll(s);

/* 1) 上の帯の高さと、スクロールしたかどうか */
const bar=document.querySelector('.nbar');
const nbh=()=>root.style.setProperty('--nbh',bar.offsetHeight+'px');
const scr=()=>document.body.classList.toggle('mv-scrolled',scrollY>8);
addEventListener('scroll',scr,{passive:true});addEventListener('resize',nbh);nbh();scr();

/* 2) 切り替えの下線 */
function ink(box){
  const on=box.querySelector(':scope > [aria-pressed="true"], :scope > [aria-current="page"]');
  let i=box.querySelector(':scope > .mv-ink');
  if(!on||!on.offsetWidth){if(i)i.style.width='0';return;}
  if(!i){i=document.createElement('i');i.className='mv-ink';i.setAttribute('aria-hidden','true');i.style.transition='none';box.classList.add('mv-has');box.append(i);requestAnimationFrame(()=>requestAnimationFrame(()=>i.style.transition=''));}
  i.style.width=on.offsetWidth+'px';
  i.style.transform=`translate(${on.offsetLeft}px,${on.offsetTop+on.offsetHeight-(box.classList.contains('seg')?9:3)}px)`;
}
const inks=()=>$$('.seg,.ntabs').forEach(ink);
addEventListener('resize',inks);

/* 3) 下へ進むと、ふわっと現れる（はじめから見えている部分は動かさない） */
const seen=new WeakSet();
const io=new IntersectionObserver(es=>{let k=0;for(const e of es){if(!e.isIntersecting)continue;const el=e.target;io.unobserve(el);el.style.opacity='';
  el.animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],{duration:700,delay:Math.min(k++,5)*55,easing:EASE,fill:'backwards'});}},{rootMargin:'0px 0px -6% 0px'});
function watch(){
  if(calm)return;
  for(const el of $$('main .band > .wrap > *, .sklist > li, .sctimeline > li, .frs, #pages > .pg > .band > .wrap > *, #pg-weather .band > .wrap > *')){
    if(seen.has(el))continue;seen.add(el);
    if(el.getBoundingClientRect().top>innerHeight){el.style.opacity='0';io.observe(el);}
  }
}

/* 4) 見出しの絵：そのページで最初に描かれたときだけ */
const played=new WeakSet();
function intro(){
  if(calm)return;
  for(const b of $$('.ridge')){
    if(played.has(b)||!b.clientWidth||b.querySelectorAll('svg > *').length<3)continue;
    played.add(b);$$('.edge',b).forEach(p=>p.setAttribute('pathLength','1'));
    b.classList.add('mv-intro');setTimeout(()=>b.classList.remove('mv-intro'),1900);
  }
}

/* 5) ページを移ったとき */
let shown=null;
function page(){
  const p=[...$$('#pg-weather, .pg')].find(s=>!s.hidden&&s.offsetHeight);if(!p||p===shown)return;
  if(shown&&!calm)p.animate([{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'none'}],{duration:520,easing:EASE});
  shown=p;
}

/* 6) 数字がくるっと回る（NumberFlow・MITライセンス）。読み込めなければ、そのままの数字 */
const flow=import('https://cdn.jsdelivr.net/npm/number-flow@0.6.2/+esm').then(()=>customElements.whenDefined('number-flow')).then(()=>true).catch(()=>false);
function spin(host,from,to){
  const n=document.createElement('number-flow');host.textContent='';host.append(n);
  n.update(from);requestAnimationFrame(()=>requestAnimationFrame(()=>n.update(to)));
}
let pkOld=null;const snowOld=new Map();
flow.then(ok=>{if(!ok)return;numbers();});
let flowOK=false;flow.then(ok=>{flowOK=ok;});
function numbers(){
  const pk=document.getElementById('pkN');
  if(pk){const t=pk.textContent.trim(),v=+t;
    if(/^\d+$/.test(t)&&v!==pkOld){
      let n=pk.nextElementSibling;if(n&&!n.classList.contains('mv-nf'))n=null;
      if(flowOK&&pkOld!=null&&!calm){
        if(!n){n=document.createElement('b');n.className='mv-nf';pk.after(n);spin(n,pkOld,v);}else n.firstChild.update(v);
        pk.style.display='none';}
      else{pk.style.display='';if(n)n.remove();}
      pkOld=v;}
  }
  for(const li of $$('#skL > li')){
    const btn=li.querySelector('.skrow'),b=li.querySelector('.c2 b');if(!btn||!b||b.dataset.mv)continue;b.dataset.mv='1';
    const t=b.firstChild&&b.firstChild.nodeValue,v=parseInt(t,10);if(!isFinite(v))continue;
    const id=btn.dataset.id,old=snowOld.get(id);snowOld.set(id,v);
    if(!flowOK||calm||old==null||old===v)continue;
    const r=li.getBoundingClientRect();if(r.top>innerHeight||r.bottom<0)continue;
    const span=document.createElement('span');b.firstChild.replaceWith(span);spin(span,old,v);
  }
}

/* まとめて見張る */
let raf=0;
const tick=()=>{raf=0;page();intro();inks();watch();numbers();};
new MutationObserver(()=>{if(!raf)raf=requestAnimationFrame(tick);}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','aria-pressed','aria-current']});
tick();
})();
