/* シェル: ☰メニューと、ページの切り替え。
   ページを増やすときは PAGES に1行足す。
   - 作ってあるページ: js に書いたファイルを、初めて開いたときに読み込む
     （そのファイルは window.NaturePages['ページid']={mount(el){…}} を登録する）
   - needs: そのページが先に必要とするページ。pre: 先に読み込むファイル
   - 準備中のページ: soon:true にして plan に予定を書く */
(()=>{'use strict';
const $=s=>document.querySelector(s);
const V=window.NV?'?v='+window.NV:'';
const PAGES=[
  {id:'weather',name:'Nature WEATHER',desc:'7日間の天気'},
  {id:'forecast',name:'Nature FORECAST',desc:'山域の気象レポート',js:'js/forecast.js'},
  {id:'mtdata',name:'Nature Mt.DATA',desc:'山を選ぶ',js:'js/mtdata.js'},
  {id:'scope',name:'Nature SCOPE',desc:'いまの北海道',js:'js/scope.js'},
  {id:'ski',name:'Nature SKI RESORT',desc:'スキー場',js:'js/ski.js'},
  {id:'season',name:'Nature SEASON',desc:'季節の進みと例年比',js:'js/season.js',pre:'js/seasonfx.js'},
];
const byId=id=>PAGES.find(p=>p.id===id)||PAGES[0];
const url=id=>location.pathname+(id==='weather'?'':'?p='+id);
const cur=()=>byId(new URLSearchParams(location.search).get('p')).id;
const secs={},ready={};

function section(id){
  if(secs[id])return secs[id];
  if(id==='weather')return secs[id]=$('#pg-weather');
  const s=document.createElement('section');s.className='pg';s.id='pg-'+id;s.hidden=true;
  $('#pages').append(s);return secs[id]=s;
}
function loadScript(src){
  return new Promise((ok,ng)=>{const s=document.createElement('script');s.src=src+V;s.onload=ok;s.onerror=()=>ng(new Error(src));document.head.append(s);});
}
function placeholder(p,el){
  el.innerHTML='<div class="band ph"><div class="wrap"><h1></h1><p class="lead"></p>'
    +'<h3>このページで、できるようにする予定のこと</h3><ul></ul>'
    +'<p class="note">いま作っているところです。できあがるまで、☰メニューから他のページをお使いください。</p>'
    +'<p style="margin-top:18px"><a class="btn primary" href="'+url('weather')+'" data-p="weather">Nature WEATHER を開く</a></p></div></div>';
  el.querySelector('h1').textContent=p.name;
  el.querySelector('.lead').textContent=p.desc;
  const ul=el.querySelector('ul');for(const t of p.plan||[]){const li=document.createElement('li');li.textContent=t;ul.append(li);}
}
function ensure(p){
  if(ready[p.id])return ready[p.id];
  if(p.id==='weather')return ready[p.id]=loadScript('js/weather.js');
  if(p.soon){placeholder(p,section(p.id));return ready[p.id]=Promise.resolve();}
  return ready[p.id]=(p.needs?ensure(byId(p.needs)):Promise.resolve())
    .then(()=>p.pre&&loadScript(p.pre)).then(()=>loadScript(p.js))
    .then(()=>{const m=(window.NaturePages||{})[p.id];if(m&&m.mount)m.mount(section(p.id));});
}
/* 「戻る」の扱い。窓（dialog）や全画面を開いているときに「戻る」を押したら、サイトの外へ出ずに、それだけを閉じる。
   開くと履歴に1つ足し（state.nw＝開いている窓の数）、×やEscで閉じたら、足した分を戻す。
   dialog は showModal を包んで自動で扱う。全画面の地図などは NatureBack.open(名前,閉じる関数)／done(名前) を呼ぶ */
const back=window.NatureBack=(()=>{
  const st=[];let t=0,going=0;
  const lv=()=>(history.state&&history.state.nw)||0;
  const sync=()=>{clearTimeout(t);t=setTimeout(()=>{if(going&&Date.now()-going<600)return sync();const n=lv()-st.length;if(n>0){going=Date.now();history.go(-n);}},0);};
  /* 開いたまま再読み込みしたときの残り */
  if(lv())history.replaceState(null,'');
  const D=window.HTMLDialogElement&&HTMLDialogElement.prototype,sm=D&&D.showModal,o={
    open(key,close){if(st.some(x=>x.key===key))return;history.scrollRestoration='manual';st.push({key,close});history.pushState({nw:st.length},'');},
    done(key){const i=st.findIndex(x=>x.key===key);if(i<0)return;st.splice(i,1);sync();},
    /* 「戻る」「進む」のとき。true＝窓の片づけだけで済んだ */
    pop(){going=0;const n=lv();let c=false;
      while(st.length>n){c=true;const x=st.pop();try{x.close();}catch(e){}}
      if(n>st.length){going=Date.now();history.back();c=true;}   /* 窓のない記録に来たら、もう1つ戻る */
      return c;}
  };
  const seen=new WeakSet();
  if(sm)D.showModal=function(){const was=this.open;sm.call(this);if(was)return;o.open(this,()=>this.close());
    if(!seen.has(this)){seen.add(this);this.addEventListener('close',()=>{if(!this.open)o.done(this);});}};
  return o;
})();
/* ページごとの、読んでいた高さ。「戻る」で前のページに来たら、そこから続きを読めるようにする */
const pos={};let shown=null;
async function show(id,push){
  const p=byId(id);
  if(shown)pos[shown]=scrollY;
  shown=p.id;
  for(const q of PAGES)section(q.id).hidden=q.id!==p.id;
  document.title=p.name;$('#navCur').textContent=p.name;
  document.querySelectorAll('.nitem,#navTabs a').forEach(a=>{if(a.dataset.p===p.id)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
  closeNav(false);
  const keep=!push&&p.id in pos?pos[p.id]:null;
  if(push){history.scrollRestoration='manual';history.pushState(null,'',url(p.id));window.scrollTo({top:0,behavior:'instant'});}
  try{await ensure(p);}catch(e){ready[p.id]=null;const s=section(p.id);if(!s.textContent.trim())s.innerHTML='<div class="band"><div class="wrap"><p class="err">このページを読み込めませんでした。通信を確かめて、再読み込みしてください。</p></div></div>';return;}
  if(p.id==='weather')window.dispatchEvent(new Event('resize'));/* 地図の大きさを合わせ直す */
  if(window.NatureBand)window.NatureBand.draw(p.id);/* 頭の絵を、いまの画面の幅で描き直す */
  const m=(window.NaturePages||{})[p.id];if(m&&m.show)m.show();
  if(keep!=null&&shown===p.id)window.scrollTo({top:keep,behavior:'instant'});
}

/* ☰メニュー */
let lastBtn=null;
function openNav(btn){
  lastBtn=btn||$('#navBtn');
  $('#navScrim').hidden=false;$('#navDrawer').hidden=false;
  $('#navBtn').setAttribute('aria-expanded','true');
  const a=$('.nitem[aria-current="page"]')||$('.nitem');if(a)a.focus();
  back.open('nav',()=>closeNav(true));
}
function closeNav(focus){
  if($('#navDrawer').hidden)return;
  $('#navScrim').hidden=true;$('#navDrawer').hidden=true;
  $('#navBtn').setAttribute('aria-expanded','false');
  back.done('nav');
  if(focus&&lastBtn)lastBtn.focus();
}
function build(){
  const ul=$('#navList'),tabs=$('#navTabs');
  for(const p of PAGES){
    /* 広い画面で上の帯に並べる、短い名前の入口 */
    if(tabs&&!p.soon){const t=document.createElement('a');t.href=url(p.id);t.dataset.p=p.id;t.textContent=p.name.replace('Nature ','');tabs.append(t);}
    const li=document.createElement('li'),a=document.createElement('a');
    a.className='nitem';a.href=url(p.id);a.dataset.p=p.id;
    const b=document.createElement('b');b.textContent=p.name;
    if(p.soon){const t=document.createElement('i');t.className='soon';t.style.fontStyle='normal';t.textContent='準備中';b.append(t);}
    const d=document.createElement('span');d.textContent=p.desc;
    a.append(b,d);li.append(a);ul.append(li);
  }
}
build();
$('#navBtn').onclick=()=>openNav($('#navBtn'));
$('#navFab').onclick=()=>openNav($('#navFab'));
$('#navClose').onclick=()=>closeNav(true);
$('#navScrim').onclick=()=>closeNav(true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#navDrawer').hidden)closeNav(true);});
/* ページ内のリンク（data-p）は、再読み込みせずに切り替える */
document.addEventListener('click',e=>{
  const a=e.target.closest('a[data-p]');
  if(!a||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();show(a.dataset.p,true);
});
window.addEventListener('popstate',()=>{
  back.pop();
  /* 共有リンク（?r=スキー場）で開いた窓を閉じたあと、住所に残った分を消す */
  if(!(history.state&&history.state.nw)){const u=new URL(location.href);if(u.searchParams.has('r')){u.searchParams.delete('r');history.replaceState(history.state,'',u);}}
  if(cur()!==shown)show(cur(),false);
});
addEventListener('pagehide',()=>{history.scrollRestoration='auto';});
/* 上の帯が見えなくなったら、左下に☰ボタンを出す */
if('IntersectionObserver' in window){new IntersectionObserver(es=>{for(const e of es)$('#navFab').hidden=e.isIntersecting;}).observe($('#nbar'));}
else $('#navFab').hidden=false;

/* 他のページから使う窓口：ready=そのページの準備ができるまで待つ、go=そのページへ切り替える */
window.NatureNav={ready:id=>ensure(byId(id)),go:id=>show(id,true)};

show(cur(),false);
})();
