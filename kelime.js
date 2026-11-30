/* ================= Kelime ve kalıp çalışması (kelime.js) =================
   Veri: vocab.js (VOCAB = yaklaşık 400 çekirdek kelime (İspanyolca, Latin Amerika), PHRASES = günlük kalıplar). Ek kelimeler Claude paketiyle S.vpacks içine gelir.
   Durum S içinde: vcards, vhist, vflags, vpacks, vpace, vfrom, vdone, vsess, vknow, vlisten.
   Bu dosya index.html içindeki S, today, shuffle, esc, save, render, INTERVALS, TOPICS gibi öğeleri çağrı anında kullanır. */
"use strict";
const VPACE_OPTS=[3,5,8,12], VREV_MAX=14, VBAND=100, VCORE=VOCAB.length;
const VT_W={1:["mc","card"],2:["mc","rev","listen"],3:["rev","fill","card"],4:["fill","listen","rev"],5:["fill","card","listen"]};
const VT_P={1:["mc","card"],2:["mc","rev"],3:["rev","card","listen"],4:["rev","listen"],5:["listen","card","rev"]};
const VPOS={noun:"isim",verb:"fiil",adjective:"sıfat",adverb:"zarf",preposition:"edat",pronoun:"zamir",conjunction:"bağlaç",determiner:"belirteç",interjection:"ünlem",number:"sayı",modal:"yardımcı fiil"};
const VCAT={0:"Kalıp",1:"Selamlaşma ve tanışma",2:"Teşekkür ve rica",3:"Anlamadım, yardım",4:"Yemek ve alışveriş",5:"Yol ve seyahat",6:"Duygu ve durum",7:"Fikir, plan, zaman",8:"İş ve gün içi",9:"Aile ve sohbet"};
let _V=null,_VM=null,VQ=null,VPK_TXT="",VMSG={pack:""};

/* ---------- Veri erişimi ---------- */
function vdirty(){_V=null;_VM=null;}
function vall(){
  if(!_V){
    _V=[];_VM={};
    VOCAB.forEach(x=>_V.push(Object.assign({k:"w"},x)));
    PHRASES.forEach(x=>_V.push(Object.assign({k:"p"},x)));
    S.vpacks.forEach(x=>_V.push(x));
    _V.forEach(x=>{_VM[x.id]=x;});
  }
  return _V;
}
function vById(id){vall();return _VM[id];}
function vlabel(x){return x.k==="w"?x.w:x.p;}
function vusable(x){return !!x&&!S.vflags[x.id];}
function vtag(x){return x.k==="w"?"KELİME · "+(VPOS[x.pos]||x.pos):"KALIP · "+(VCAT[x.cat]||"Kalıp");}

/* ---------- Ses (iPhone'un kendi sesi, internet gerekmez) ---------- */
function vSpeechOK(){return S.vlisten!==false&&!!(window.speechSynthesis&&typeof SpeechSynthesisUtterance!=="undefined");}
function vSpeak(text){
  try{
    const s=window.speechSynthesis;if(!s||typeof SpeechSynthesisUtterance==="undefined")return false;
    s.cancel();const u=new SpeechSynthesisUtterance(text);u.lang="es-MX";u.rate=0.9;
    const vs=s.getVoices?s.getVoices():[];
    const v=vs.find(z=>/^es[-_](MX|US|419)/i.test(z.lang))||vs.find(z=>/^es/i.test(z.lang));
    if(v)u.voice=v;
    s.speak(u);return true;
  }catch(e){return false;}
}

/* ---------- Seçim mantığı ---------- */
function vStartFrom(){
  if(S.vfrom==null){S.vfrom=1;}
  return S.vfrom;
}
function vToks(x){return new Set(((x.tr||"")+" "+(x.more||"")).toLowerCase().split(/[^a-zçğıöşüâîû]+/).filter(s=>s.length>=3));}
function vOverlap(a,b){const A=vToks(a),B=vToks(b);for(const t of A){if(B.has(t))return true;}return false;}
function vDistract(x,n){
  let c=shuffle(vall().filter(y=>y.id!==x.id&&y.k===x.k&&vusable(y)));
  if(x.k==="w")c=c.filter(y=>y.pos===x.pos).concat(c.filter(y=>y.pos!==x.pos));
  else c=c.filter(y=>y.cat!==x.cat||!y.cat).concat(c.filter(y=>y.cat===x.cat&&y.cat));
  const out=[],norm=s=>s.trim().toLowerCase();
  for(const y of c){
    if(out.length>=n)break;
    if(norm(vlabel(y))===norm(vlabel(x))||norm(y.tr)===norm(x.tr))continue;
    if(x.k==="w"){if(vOverlap(x,y)||out.some(z=>vOverlap(z,y)))continue;}
    else if(out.some(z=>norm(z.tr)===norm(y.tr)))continue;
    out.push(y);
  }
  return out;
}
function vPickNew(n,exclude){
  const from=vStartFrom(),ex=exclude||new Set();
  const unseen=vall().filter(x=>!S.vcards[x.id]&&vusable(x)&&!ex.has(x.id));
  const words=unseen.filter(x=>x.k==="w").sort((a,b)=>a.r-b.r);
  const wq=words.filter(x=>x.r>=from).concat(words.filter(x=>x.r<from));
  const e=S.est||2,maxL=e<=2.5?2:3;
  const ph=unseen.filter(x=>x.k==="p"&&(x.lvl||1)<=maxL).sort((a,b)=>(a.lvl||1)-(b.lvl||1)||(a.id<b.id?-1:1));
  const nP=Math.min(ph.length,Math.floor(n/4)),nW=Math.min(wq.length,n-nP);
  let res=wq.slice(0,nW).concat(ph.slice(0,nP));
  if(res.length<n)res=res.concat(wq.slice(nW).concat(ph.slice(nP)).slice(0,n-res.length));
  return res;
}
function vTypeFor(x,box){
  const b=Math.max(1,Math.min(5,box||1));
  const lst=(x.k==="w"?VT_W:VT_P)[b].filter(t=>{
    if(t==="listen"&&!vSpeechOK())return false;
    if(t==="fill"&&!(x.k==="w"&&x.f&&x.ex&&x.d&&x.d.length===3))return false;
    return true;
  });
  const l=lst.length?lst:["mc"];
  return l[Math.floor(Math.random()*l.length)];
}
function vDueIds(){
  const t=today();
  return Object.keys(S.vcards).filter(id=>S.vcards[id].due<=t&&vusable(vById(id))).sort((a,b)=>S.vcards[a].due-S.vcards[b].due||S.vcards[a].b-S.vcards[b].b);
}
function vPickMatch(ids){
  const out=[];
  for(const x of shuffle(ids.map(vById))){if(out.length===5)break;if(out.some(z=>vOverlap(x,z)))continue;out.push(x);}
  return out.length===5?out.map(x=>x.id):[];
}
function vBuildDaily(){
  const rev=vDueIds().slice(0,VREV_MAX);
  const wr=rev.filter(id=>vById(id).k==="w");
  const matchIds=wr.length>=7?vPickMatch(wr):[];
  let list=shuffle(rev.filter(id=>!matchIds.includes(id)).map(id=>({t:vTypeFor(vById(id),S.vcards[id].b),id,phase:"review"})));
  if(matchIds.length===5)list.splice(Math.min(2,list.length),0,{t:"match",ids:matchIds,phase:"review"});
  const fr=vPickNew(S.vpace||5);
  fr.forEach(x=>list.push({t:"intro",id:x.id,phase:"intro",check:true}));
  return{items:list,nRev:rev.length,nNew:fr.length,nPhr:fr.filter(x=>x.k==="p").length};
}
function vNextFree(){
  const recent=new Set(VQ.log.slice(-6).map(l=>l.id));
  if(Math.random()<0.25){const f=vPickNew(1);if(f.length)return{t:"intro",id:f[0].id,phase:"free-intro"};}
  const seen=Object.keys(S.vcards).map(vById).filter(x=>vusable(x)&&!recent.has(x.id));
  if(!seen.length){const f=vPickNew(1);return f.length?{t:"intro",id:f[0].id,phase:"free-intro"}:null;}
  const w=seen.map(x=>{const c=S.vcards[x.id];return(1/c.b)*(1+Math.min(2,(c.m||0)*0.3));});
  const wseen=seen.filter(x=>x.k==="w");
  if(wseen.length>=10&&Math.random()<0.12){
    const ww=wseen.map(x=>1/S.vcards[x.id].b),pool=wseen.slice(),pick=[];
    while(pick.length<8&&pool.length){let r=Math.random()*ww.reduce((a,b)=>a+b,0),i=0;for(;i<pool.length-1;i++){r-=ww[i];if(r<=0)break;}pick.push(pool[i]);pool.splice(i,1);ww.splice(i,1);}
    const ids=vPickMatch(pick.map(x=>x.id));if(ids.length===5)return{t:"match",ids,phase:"free"};
  }
  let r=Math.random()*w.reduce((a,b)=>a+b,0),i=0;for(;i<seen.length-1;i++){r-=w[i];if(r<=0)break;}
  const x=seen[i];return{t:vTypeFor(x,S.vcards[x.id].b),id:x.id,phase:"free"};
}

/* ---------- Kayıt (aralıklı tekrar) ---------- */
function vApply(id,ok,mode){
  const t=today();
  if(mode==="known"){S.vcards[id]={b:3,due:t+INTERVALS[2],n:0,m:0};return;}
  if(mode==="intro"){S.vcards[id]={b:1,due:t+1,n:0,m:0};return;}
  const h=S.vhist[t]=S.vhist[t]||{n:0,c:0};h.n++;if(ok)h.c++;
  for(const k of Object.keys(S.vhist)){if(+k<t-120)delete S.vhist[k];}
  const k=S.vcards[id]||(S.vcards[id]={b:1,due:t+1,n:0,m:0});
  k.n=(k.n||0)+1;if(!ok)k.m=(k.m||0)+1;
  if(mode==="check"){if(ok){k.b=2;k.due=t+INTERVALS[1];}else{k.b=1;k.due=t+1;}}
  else if(mode==="free"){if(!ok){k.b=1;k.due=t+1;}}
  else if(ok){k.b=Math.min(5,k.b+1);k.due=t+INTERVALS[k.b-1];}
  else{k.b=1;k.due=t+1;}
}
function vLog(spec,id,ok){
  const mode=spec.phase==="check"?"check":spec.phase==="free"?"free":"review";
  vApply(id,ok,mode);VQ.log.push({id,ok,t:spec.t});save();
}

/* ---------- Soru üretimi ---------- */
function vBlank(x){
  const re=new RegExp("(^|[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ'])"+x.f.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(?![A-Za-zÁÉÍÓÚÜÑáéíóúüñ'])","i");
  return x.ex.replace(re,"$1___");
}
function vFillOpts(x){
  const up=/^[A-Z]/.test(x.f);
  const ds=x.d.map(s=>up?s.charAt(0).toUpperCase()+s.slice(1):s.charAt(0).toLowerCase()+s.slice(1));
  return shuffle([x.f].concat(ds));
}
function vMakeCur(spec){
  if(spec.t==="match"){
    const ws=spec.ids.map(vById);
    return{spec,m:{ws,left:null,done:[],bad:{},lastBad:null,right:shuffle(spec.ids.slice())},picked:null,tr:false};
  }
  const x=vById(spec.id);let q=null;
  if(spec.t==="mc"||spec.t==="listen"){
    const ds=vDistract(x,3);
    if(ds.length===3){const o=shuffle([x].concat(ds));q={opts:o.map(z=>z.tr),a:o.indexOf(x)};}
  }else if(spec.t==="rev"){
    const ds=vDistract(x,3);
    if(ds.length===3){const o=shuffle([x].concat(ds));q={opts:o.map(vlabel),a:o.indexOf(x)};}
  }else if(spec.t==="fill"){
    const o=vFillOpts(x);q={opts:o,a:o.indexOf(x.f),text:vBlank(x)};
  }
  if(!q&&spec.t!=="intro"&&spec.t!=="card")spec={t:"card",id:spec.id,phase:spec.phase};
  return{spec,x,q,picked:null,tr:false,rev:false};
}
function vLoad(){VQ.cur=vMakeCur(VQ.items[VQ.i]);}
function vAuto(){const c=VQ&&VQ.cur;if(c&&!VQ.done&&c.spec.t==="listen"&&c.x)vSpeak(vlabel(c.x));}

/* ---------- Oturum akışı ---------- */
function vStartDaily(){
  const p=vBuildDaily();if(!p.items.length)return;
  VQ={kind:"daily",items:p.items,i:0,log:[],learned:0,known:0,pending:[],done:false,note:""};
  vLoad();render();vAuto();
}
function vStartFree(){
  VQ={kind:"free",items:[],i:0,log:[],learned:0,known:0,pending:[],done:false,note:""};
  const s=vNextFree();if(!s){VQ=null;return;}
  VQ.items.push(s);vLoad();render();vAuto();
}
function vAdvance(){
  if(!VQ)return;
  if(VQ.kind==="free"){
    const s=vNextFree();if(!s){VQ.done=true;save();render();return;}
    VQ.items.push(s);VQ.i=VQ.items.length-1;vLoad();render();vAuto();return;
  }
  VQ.i++;
  if(VQ.i>=VQ.items.length&&VQ.pending.length){
    shuffle(VQ.pending).forEach(id=>VQ.items.push({t:Math.random()<0.5?"mc":"rev",id,phase:"check"}));VQ.pending=[];
  }
  if(VQ.i>=VQ.items.length){S.vsess++;S.vdone=today();save();VQ.done=true;render();return;}
  vLoad();render();vAuto();
}
function vPick(pos){
  const c=VQ&&VQ.cur;if(!c||!c.q||c.picked!==null)return;
  c.picked=pos;vLog(c.spec,c.spec.id,pos===c.q.a);render(true);
}
function vSelf(ok){
  const c=VQ&&VQ.cur;if(!c||c.picked!==null)return;
  c.picked=ok?1:0;c.self=ok;vLog(c.spec,c.spec.id,ok);render(true);
}
function vIntroDone(known){
  const c=VQ.cur,id=c.spec.id;
  if(known){vApply(id,true,"known");VQ.known++;S.vknow.push(true);}
  else{vApply(id,true,"intro");VQ.learned++;S.vknow.push(false);if(c.spec.check&&VQ.kind==="daily")VQ.pending.push(id);}
  S.vknow=S.vknow.slice(-5);
  if(S.vknow.length>=5&&S.vknow.filter(Boolean).length>=4){
    S.vfrom=vStartFrom()+100;S.vknow=[];
    VQ.note="Çok kelime biliyorsun. Yeni kelimeleri 100 sıra ileriden vermeye başladım. İstersen Kelime sekmesinden başlangıç noktasını değiştirebilirsin.";
  }
  save();vAdvance();
}
function vMatchClick(side,id){
  const c=VQ&&VQ.cur;if(!c||!c.m||c.picked!==null)return;const m=c.m;
  if(m.done.includes(id))return;
  if(side==="l"){m.left=id;m.lastBad=null;}
  else{
    if(!m.left)return;
    if(m.left===id){m.done.push(id);m.left=null;m.lastBad=null;}
    else{m.bad[m.left]=true;m.lastBad={l:m.left,r:id};m.left=null;}
  }
  if(m.done.length===5){c.picked=1;m.ws.forEach(w=>vLog(c.spec,w.id,!m.bad[w.id]));}
  render(true);
}
function vToggleFlag(){
  const c=VQ&&VQ.cur;if(!c||!c.x)return;const id=c.x.id;
  if(S.vflags[id])delete S.vflags[id];else S.vflags[id]={d:today()};
  save();render(true);
}

/* ---------- Görünümler ---------- */
function vHead(){
  const tag=VQ.kind==="free"?"KELİME PRATİĞİ":"KELİME SETİ";
  if(VQ.done)return '<div class="qtop"><button class="btn small ghost" data-act="v:done">Kapat</button><span class="tag">'+tag+'</span></div>';
  if(VQ.kind==="free")return '<div class="qtop"><button class="btn small ghost" data-act="v:finish">Bitir</button><span class="tag">'+tag+' · '+VQ.log.length+' cevap</span></div>';
  const n=VQ.items.length+VQ.pending.length;
  return '<div class="qtop"><button class="btn small ghost" data-act="v:done">Çık</button><span class="tag">'+tag+' · '+(VQ.i+1)+'/'+n+'</span></div>'
    +'<div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="'+n+'" aria-valuenow="'+VQ.i+'"><i style="width:'+Math.round(VQ.i/n*100)+'%"></i></div>';
}
function vSpeakBtn(t,big){return vSpeechOK()?'<button class="btn '+(big?'':'small ')+'" data-act="v:speak" data-text="'+esc(t)+'">Dinle</button>':'';}
function vInfo(x,withTr){
  return '<div class="why"><b>'+esc(vlabel(x))+' = '+esc(x.tr)+'</b>'+(x.more?'<div class="muted">Diğer anlamlar: '+esc(x.more)+'</div>':'')
    +'<div style="margin-top:6px">'+esc(x.ex)+'</div>'+(withTr?'<div class="trline"><b>Türkçesi</b>'+esc(x.extr)+'</div>':'')
    +(x.g?'<div class="trline"><b>Gramer notu</b>'+esc(x.g)+'</div>':'')+'</div>';
}
function vFlagBtn(x){return '<button class="flag'+(S.vflags[x.id]?' on':'')+'" data-act="v:flag">'+(S.vflags[x.id]?'Hatalı olarak işaretlendi (geri almak için dokun)':'Bu kart hatalı')+'</button>';}
function vOpts(c){
  const q=c.q,ans=c.picked!==null;
  return '<div class="opts">'+q.opts.map((o,i)=>{
    let cls="opt";if(ans){if(i===q.a)cls+=" ok";else if(i===c.picked)cls+=" no";}
    return '<button class="'+cls+'" data-act="v:pick" data-i="'+i+'"'+(ans?' disabled':'')+'>'+esc(o)+'</button>';
  }).join("")+'</div>';
}
function vNextBtn(){
  const last=VQ.kind==="daily"&&VQ.i+1>=VQ.items.length&&!VQ.pending.length;
  return '<button class="btn primary" data-act="v:next">'+(last?'Bitir':'Sonraki')+'</button>';
}
function vMatchView(c){
  const m=c.m,ans=c.picked!==null;
  const L=m.ws.map(w=>{
    let cls="mt";if(m.done.includes(w.id))cls+=" ok";else if(m.lastBad&&m.lastBad.l===w.id)cls+=" no";else if(m.left===w.id)cls+=" sel";
    return '<button class="'+cls+'" data-act="v:mleft" data-id="'+esc(w.id)+'"'+(m.done.includes(w.id)?' disabled':'')+'>'+esc(w.w)+'</button>';
  }).join("");
  const R=m.right.map(id=>{
    const w=vById(id);let cls="mt";if(m.done.includes(id))cls+=" ok";else if(m.lastBad&&m.lastBad.r===id)cls+=" no";
    return '<button class="'+cls+'" data-act="v:mright" data-id="'+esc(id)+'"'+(m.done.includes(id)?' disabled':'')+'>'+esc(w.tr)+'</button>';
  }).join("");
  let h='<section class="card"><div class="tag">EŞLEŞTİRME</div><div class="qtext">Kelimeleri anlamlarıyla eşleştir</div><p class="muted">Önce soldan bir kelime, sonra sağdan anlamını seç.</p><div class="mgrid"><div class="mcol">'+L+'</div><div class="mcol">'+R+'</div></div>';
  if(ans){
    const nb=Object.keys(m.bad).length;
    h+='<div class="why"><b>'+(5-nb)+'/5 ilk seferde</b>'+m.ws.map(w=>esc(w.w)+' = '+esc(w.tr)).join('<br>')+'</div><div class="row">'+vNextBtn()+'</div>';
  }
  return h+'</section>';
}
function vQuizView(){
  if(VQ.done)return vResult();
  const c=VQ.cur;if(c.m)return vMatchView(c);
  const x=c.x,t=c.spec.t,ans=c.picked!==null;
  let h='<section class="card"><div class="tag">'+esc(vtag(x))+(c.spec.t==="intro"?' · YENİ':'')+'</div>';
  if(t==="intro"){
    h+='<div class="qtext">'+esc(vlabel(x))+'</div><div class="row">'+vSpeakBtn(vlabel(x))+'</div>'+vInfo(x,true)
      +'<div class="row"><button class="btn primary" data-act="v:learn">Öğrendim</button><button class="btn" data-act="v:known">Zaten biliyorum</button></div>'+vFlagBtn(x);
    return h+'</section>';
  }
  if(t==="mc"){h+='<div class="qtext">'+esc(vlabel(x))+'</div><div class="row">'+vSpeakBtn(vlabel(x))+'</div><p class="muted">Türkçesi hangisi?</p>'+vOpts(c);}
  else if(t==="rev"){h+='<div class="qtext">'+esc(x.tr)+'</div><p class="muted">İspanyolcası hangisi?</p>'+vOpts(c);}
  else if(t==="listen"){h+='<div class="row">'+vSpeakBtn(vlabel(x),true)+'</div><p class="muted">Duyduğunun Türkçesi hangisi? Ses gelmiyorsa telefonun sessiz modunu ve ses seviyesini kontrol et.</p>'+vOpts(c);}
  else if(t==="fill"){h+='<div class="qtext">'+blankify(c.q.text)+'</div><p class="muted">Boşluğa hangisi gelir?</p>'+vOpts(c);}
  else if(t==="card"){
    h+='<div class="qtext">'+esc(vlabel(x))+'</div><div class="row">'+vSpeakBtn(vlabel(x))+'</div>';
    if(!c.rev)h+='<div class="row"><button class="btn primary" data-act="v:show">Cevabı göster</button></div>';
    else{
      h+=vInfo(x,c.tr);
      if(!ans)h+='<div class="row"><button class="btn" data-act="v:tr">'+(c.tr?'Türkçeyi gizle':'Cümlenin Türkçesi')+'</button></div><div class="row"><button class="btn primary" data-act="v:self" data-ok="1">Bildim</button><button class="btn" data-act="v:self" data-ok="0">Bilemedim</button></div>';
    }
  }
  if(ans&&t!=="card"){
    const ok=c.picked===c.q.a;
    h+='<div class="why"><b>'+(ok?'Doğru':'Doğrusu: '+esc(t==="fill"?x.f:t==="rev"?vlabel(x):x.tr))+'</b>'+esc(vlabel(x))+' = '+esc(x.tr)+(x.more?'<div class="muted">Diğer anlamlar: '+esc(x.more)+'</div>':'')
      +'<div style="margin-top:6px">'+esc(x.ex)+'</div>'+(c.tr?'<div class="trline"><b>Türkçesi</b>'+esc(x.extr)+'</div>':'')+(x.g?'<div class="trline"><b>Gramer notu</b>'+esc(x.g)+'</div>':'')+'</div>'
      +'<div class="row"><button class="btn" data-act="v:tr">'+(c.tr?'Türkçeyi gizle':'Cümlenin Türkçesi')+'</button>'+vNextBtn()+'</div>';
  }
  if(ans&&t==="card")h+='<div class="row">'+vNextBtn()+'</div>';
  if(ans||(t==="card"&&c.rev))h+=vFlagBtn(x);
  return h+'</section>';
}
function vResult(){
  const n=VQ.log.length,ok=VQ.log.filter(l=>l.ok).length,miss=VQ.log.filter(l=>!l.ok);
  const t=today(),tomorrow=Object.keys(S.vcards).filter(id=>S.vcards[id].due<=t+1).length;
  let sub=[];
  if(VQ.learned)sub.push(VQ.learned+' yeni öğrendin');
  if(VQ.known)sub.push(VQ.known+' tanesini zaten biliyordun');
  if(VQ.kind==="daily")sub.push(tomorrow?'Yarın '+tomorrow+' kart tekrar sırasında olacak.':'Yarın bekleyen tekrar yok.');
  let h='<section class="card hero"><h2>'+(n?ok+'/'+n+' doğru':(VQ.learned||VQ.known?'Yeni kartlar eklendi':'Bu sefer soru çözmedin'))+'</h2><p class="muted">'+esc(sub.join(' · '))+'</p></section>';
  if(VQ.note)h+='<section class="card note"><p>'+esc(VQ.note)+'</p></section>';
  if(miss.length){
    const seen=new Set();
    h+='<section class="card"><h2>Yanlışların</h2><p class="muted">Yarın tekrar sırasına geldi.</p>'+miss.filter(l=>!seen.has(l.id)&&seen.add(l.id)).map(l=>{const x=vById(l.id);return x?'<div class="miss"><div><b>'+esc(vlabel(x))+'</b> = '+esc(x.tr)+'</div><div class="muted">'+esc(x.ex)+'</div></div>':'';}).join("")+'</section>';
  }
  return h+'<div class="row"><button class="btn primary" data-act="v:done">Tamam</button></div>';
}

/* ---------- Kelime sekmesi ---------- */
function vStats(){
  const all=vall(),words=all.filter(x=>x.k==="w"),phr=all.filter(x=>x.k==="p");
  const seenW=words.filter(x=>S.vcards[x.id]).length,seenP=phr.filter(x=>S.vcards[x.id]).length;
  const settled=Object.keys(S.vcards).filter(id=>S.vcards[id].b>=3&&vById(id)).length;
  return{words,phr,seenW,seenP,settled};
}
function vAcc(from,to){
  const t=today();let n=0,c=0;
  for(const k in S.vhist){const a=t-(+k);if(a>=from&&a<=to){n+=S.vhist[k].n;c+=S.vhist[k].c;}}
  return{n,c};
}
function vHomeCard(){
  const due=vDueIds().length,fr=vPickNew(S.vpace||5).length;
  if(S.vdone===today())return '<section class="card"><h3>Bugünkü kelime seti tamam</h3><p class="muted">Kelime sekmesinden serbest kelime pratiği yapabilirsin.</p></section>';
  if(!due&&!fr)return "";
  return '<section class="card"><div class="label">Kelime seti</div><h3>'+Math.min(due,VREV_MAX)+' tekrar · '+fr+' yeni</h3><div class="row"><button class="btn primary" data-act="v:start">Kelime setini başlat</button></div></section>';
}
function vHomeView(){
  const st=vStats(),t=today(),due=vDueIds().length,from=vStartFrom();
  const fr=vPickNew(S.vpace||5),nPhr=fr.filter(x=>x.k==="p").length;
  const acc=vAcc(0,13);
  let h='<section class="card"><h2>Kelime ve kalıplar</h2><div class="boxes" style="grid-template-columns:repeat(3,minmax(0,1fr))">'
    +'<div class="bx"><b>'+st.seenW+'</b><span>kelime gördün<br>/ '+st.words.length+'</span></div>'
    +'<div class="bx"><b>'+st.seenP+'</b><span>kalıp gördün<br>/ '+st.phr.length+'</span></div>'
    +'<div class="bx"><b>'+st.settled+'</b><span>oturdu<br>(3. kutu ve üstü)</span></div></div>'
    +'<p class="muted">Son 14 gün: '+(acc.n?'%'+Math.round(acc.c/acc.n*100)+' doğru ('+acc.n+' cevap)':'henüz cevap yok')+'. Tekrar sırası gelen: <b>'+due+'</b>.</p></section>';
  if(S.vdone===t){
    h+='<section class="card"><h3>Bugünkü kelime seti tamam</h3><p class="muted">Yarınki tekrarlar zamanı gelince açılır. İstersen şimdi serbest pratik yapabilirsin.</p></section>';
  }else if(due||fr.length){
    h+='<section class="card hero"><div class="label">Bugünkü kelime seti</div><h2>'+Math.min(due,VREV_MAX)+' tekrar · '+fr.length+' yeni'+(nPhr?' ('+nPhr+' kalıp dahil)':'')+'</h2><p class="muted">Yeni kartlar sonda kısa bir soruyla pekiştirilir. Tahmini süre: '+Math.max(4,Math.round((Math.min(due,VREV_MAX)+fr.length*2)*0.35))+' dakika.</p><div class="row"><button class="btn primary" data-act="v:start">Başla</button></div></section>';
  }
  h+='<section class="card'+(S.vdone===t?' hero':'')+'"><h3>Serbest kelime pratiği</h3><p class="muted">İstediğin kadar. Çoğunlukla gördüklerini pekiştirirsin, ara sıra yeni kart ve eşleştirme çıkar. Doğru bilmek tekrar aralığını uzatmaz, yanlış yapmak yarına tekrar ekler.</p><div class="row"><button class="btn primary" data-act="v:free">Pratik yap</button></div></section>';
  const bands=[];for(let b=0;b<10;b++){
    const ws=st.words.filter(x=>x.r>b*VBAND&&x.r<=(b+1)*VBAND);if(!ws.length)continue;
    const s=ws.filter(x=>S.vcards[x.id]).length,o=ws.filter(x=>S.vcards[x.id]&&S.vcards[x.id].b>=3).length;
    bands.push('<div class="trow"><div>'+(b*VBAND+1)+'–'+((b+1)*VBAND)+'. sık</div><div class="bar"><i style="width:'+Math.round(s/ws.length*100)+'%"></i></div><div class="num">'+s+' gördün · '+o+' oturdu</div></div>');
  }
  const pk=st.words.length?vall().filter(x=>x.k==="w"&&x.r>VCORE):[];
  h+='<section class="card"><h2>Kelime haritan</h2><p class="muted">'+VCORE+' çekirdek kelime, günlük hayatta en işe yarayanlardan başlayarak sıralıdır. Çubuk gördüğün kısmı gösterir.</p>'+bands.join("")
    +(pk.length?'<p class="muted">Claude paketiyle eklenen kelime: '+pk.length+'.</p>':'')+'</section>';
  const seg=(act,v,label,cur)=>'<button class="btn small" data-act="v:'+act+'" data-v="'+v+'" aria-pressed="'+(String(cur)===String(v))+'">'+label+'</button>';
  const pace=S.vpace||5;
  h+='<section class="card"><h2>Ayarlar</h2>'
    +'<div><div class="label" style="margin-bottom:6px">Günlük yeni kart sayısı</div><div class="seg">'+VPACE_OPTS.map(n=>seg("pace",n,n,pace)).join("")+'</div></div>'
    +'<div><div class="label" style="margin-bottom:6px">Yeni kelimeler şu sıradan başlar</div><div class="seg">'+seg("from",1,"Baştan",from===1?1:-1)+seg("from",130,"Orta (130)",from===130?130:-1)+seg("from",270,"İleri (270)",from===270?270:-1)+'</div><p class="muted" style="margin-top:6px">Şu an: '+from+'. sıradaki kelimeden. Yeni kartlarda "Zaten biliyorum" dersen çoğunu bildiğini anlayıp kendiliğinden ileri atlarım.</p></div>'
    +'<div><div class="label" style="margin-bottom:6px">Dinleme egzersizleri</div><div class="seg">'+seg("listen","1","Açık",S.vlisten!==false?1:0)+seg("listen","0","Kapalı",S.vlisten!==false?1:0)+'<button class="btn small" data-act="v:speak" data-text="¡Hola! Esta es una prueba de sonido.">Sesi dene</button></div></div></section>';
  return h;
}

/* ---------- Claude ile kelime ekleme ---------- */
function vocabSummary(){
  const st=vStats(),acc=vAcc(0,13),from=vStartFrom();
  const hard=Object.keys(S.vcards).map(id=>({x:vById(id),c:S.vcards[id]})).filter(o=>o.x&&o.c.m>0).sort((a,b)=>b.c.m-a.c.m||a.c.b-b.c.b).slice(0,10)
    .map(o=>"- "+vlabel(o.x)+" ("+o.x.tr+"): "+o.c.m+" yanlış, "+o.c.n+" denemede").join("\n");
  const fl=Object.keys(S.vflags).map(vById).filter(Boolean).slice(0,10).map(x=>"- "+vlabel(x)+" = "+x.tr+" (örnek: "+x.ex+")").join("\n");
  const have=VOCAB.map(x=>x.w).concat(S.vpacks.filter(x=>x.k==="w").map(x=>x.w)).join(", ");
  const ld=Object.keys(S.les||{}).filter(k=>S.les[k]&&S.les[k].done).length;
  return "Ben Türkçe konuşan biriyim ve Latin Amerika İspanyolcası öğreniyorum (vosotros yok, ustedes kullanılır). Aşağıda uygulamamın kelime ilerlemesi var. Buna göre bana yeni bir kelime ve kalıp paketi hazırla.\n\n"
   +"DURUM\n- Tamamladığım ders: "+ld+"/"+(typeof LESSONS!=="undefined"?LESSONS.length:0)+" (A1 başlangıcından ilerliyorum).\n"
   +"- Çekirdek liste: "+st.words.filter(x=>x.r<=VCORE).length+" kelime ve "+st.phr.filter(x=>!String(x.id).startsWith("vp")).length+" günlük kalıp. Şu ana kadar "+st.seenW+" kelime ve "+st.seenP+" kalıp gördüm; "+st.settled+" kartım oturdu (3. kutu ve üstü).\n"
   +"- Yeni kelimeler şu an çekirdek listenin "+from+". sırasından veriliyor.\n"
   +"- Son 14 günde kelime doğruluğum: "+(acc.n?"%"+Math.round(acc.c/acc.n*100)+" ("+acc.n+" cevap)":"cevap yok")+".\n"
   +(hard?"\nZORLANDIĞIM KELİMELER\n"+hard+"\n":"")
   +(fl?"\nHATALI BULDUĞUM KARTLAR (düzeltilmiş hallerini de pakete ekle)\n"+fl+"\n":"")
   +"\nİSTEDİĞİM\n1. 40 yeni kart yaz: çoğu kelime, birkaçı günlük konuşma kalıbı. Seviyeme uygun, sık kullanılan kelimeleri seç. Zorlandığım kelimelerle bağlantılı olanları (karıştırdığım, zıt anlamlı ya da aynı kökten) öncelikle ekle.\n"
   +"2. Aşağıdaki listede olan kelimeleri tekrar yazma.\n"
   +"3. Latin Amerika İspanyolcası kullan (ustedes, carro/auto, computadora, celular, jugo, papa gibi). Bölgeye göre değişen bir kelimeyse g alanında belirt.\n"
   +"4. Emin olmadığın hiçbir bilgiyi yazma. Gramer notu (g) yalnızca kesin doğruysa dolu olsun, değilse boş bırak.\n"
   +"5. Cevabı yalnızca bir JSON listesi olarak, tek bir kod bloğu içinde ver. Başka metin ekleme.\n\n"
   +"KELİME FORMATI:\n{\"w\":\"prestar\",\"pos\":\"verb\",\"tr\":\"ödünç vermek\",\"more\":\"\",\"ex\":\"Yo te presto mi libro.\",\"f\":\"presto\",\"extr\":\"Sana kitabımı ödünç veriyorum.\",\"d\":[\"prestas\",\"presta\",\"prestamos\"],\"g\":\"pedir prestado = ödünç almak.\"}\n"
   +"- w: fiil için mastar (prestar); isim için artikelle birlikte (la casa, el libro); sıfat için eril tekil (bonito)\n"
   +"- pos: noun, verb, adjective, adverb, preposition, pronoun, conjunction, determiner, interjection, number, modal\n"
   +"- tr en çok 28 karakter; more diğer anlamlar (en çok 60 karakter, yoksa \"\")\n"
   +"- ex 3-10 kelimelik doğal cümle; f, ex içinde tam bir kez geçen yazılış (çekimli olabilir, artikelsiz)\n"
   +"- d: tam 3 çeldirici. Fiilde aynı fiilin öznesiyle uyuşmayan çekimleri, sıfatta cinsiyet/sayı uyuşmayan biçimleri, isimde cümleye konunca saçma olan aynı cinsiyetten isimleri yaz. Cümlede geçen kelimeyi çeldirici yapma. Yanlış olduğundan %100 emin ol.\n"
   +"- g: kısa Türkçe gramer notu ya da \"\"\n\n"
   +"KALIP FORMATI (isteğe bağlı):\n{\"p\":\"Estoy llegando tarde.\",\"tr\":\"Geç kalıyorum.\",\"ex\":\"Perdón, estoy llegando tarde.\",\"extr\":\"Üzgünüm, geç kalıyorum.\",\"g\":\"\",\"lvl\":2,\"cat\":8}\n"
   +"- lvl 1-3; cat: 1 Selamlaşma/tanışma, 2 Teşekkür/rica, 3 Anlamadım/yardım, 4 Yemek/alışveriş, 5 Yol/seyahat, 6 Duygu/durum, 7 Fikir/plan/zaman, 8 İş/gün içi, 9 Aile/sohbet (bilmiyorsan 0)\n"
   +"- p, ex içinde aynen geçmeli\n\n"
   +"ZATEN VAR (tekrar yazma): "+have;
}
const VPOSK=new Set(Object.keys(VPOS));
function vOk(s,m){return typeof s==="string"&&s.trim().length>0&&s.length<=m;}
function vHas(ex,f){return new RegExp("(^|[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ'])"+f.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(?![A-Za-zÁÉÍÓÚÜÑáéíóúüñ'])","gi");}
function validVW(x){
  if(!x||typeof x!=="object"||x.p!==undefined)return false;
  if(!vOk(x.w,40)||!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ' -]*$/.test(x.w.trim())||!VPOSK.has(x.pos)||!vOk(x.tr,28))return false;
  if(x.more!==undefined&&x.more!==""&&!vOk(x.more,60))return false;
  if(!vOk(x.ex,120)||x.ex.trim().length<8||!/[.?!]$/.test(x.ex.trim())||!vOk(x.f,40)||!vOk(x.extr,160))return false;
  const m=x.ex.match(vHas(x.ex,x.f.trim()));if(!m||m.length!==1)return false;
  if(!Array.isArray(x.d)||x.d.length!==3||!x.d.every(s=>vOk(s,30)))return false;
  const low=x.d.map(s=>s.trim().toLowerCase());
  if(new Set(low).size!==3||low.includes(x.f.trim().toLowerCase())||low.some(s=>vHas(x.ex,s).test(x.ex)))return false;
  if(x.g!==undefined&&x.g!==""&&!vOk(x.g,200))return false;
  return true;
}
function validVP(x){
  if(!x||typeof x!=="object"||typeof x.p!=="string")return false;
  if(!vOk(x.p,60)||!vOk(x.tr,60)||!vOk(x.ex,110)||x.ex.trim().length<8||!vOk(x.extr,160))return false;
  const nz=s=>s.toLowerCase().replace(/[^a-z0-9áéíóúüñ' ]+/g," ").split(/\s+/).filter(Boolean).join(" ");
  if(!nz(x.ex).includes(nz(x.p)))return false;
  if(x.g!==undefined&&x.g!==""&&!vOk(x.g,180))return false;
  if(x.lvl!==undefined&&![1,2,3].includes(x.lvl))return false;
  if(x.cat!==undefined&&!(Number.isInteger(x.cat)&&x.cat>=0&&x.cat<=12))return false;
  return true;
}
function cleanVW(x,id,r){return{id,k:"w",r,w:x.w.trim(),pos:x.pos,tr:x.tr.trim(),more:(x.more||"").trim(),ex:x.ex.trim(),f:x.f.trim(),extr:x.extr.trim(),d:x.d.map(s=>s.trim()),g:(x.g||"").trim()};}
function cleanVP(x,id){return{id,k:"p",cat:x.cat||0,lvl:x.lvl||2,p:x.p.trim(),tr:x.tr.trim(),ex:x.ex.trim(),extr:x.extr.trim(),g:(x.g||"").trim()};}
function vKey(x){return (x.k==="w"?x.w+"|"+x.pos:x.p+"|p").toLowerCase();}
function importVPack(txt){
  const t=String(txt||"").trim(),a=t.indexOf("["),b=t.lastIndexOf("]");
  if(a<0||b<a)return{err:"Paket bulunamadı. Claude'un verdiği, [ ile başlayan listeyi yapıştır."};
  let arr;try{arr=JSON.parse(t.slice(a,b+1));}catch(e){return{err:"Metin okunamadı. Listenin tamamını, baştan sona kopyaladığından emin ol."};}
  if(!Array.isArray(arr))return{err:"Beklenen biçimde bir liste değil."};
  if(arr.length>300)return{err:"Tek seferde en fazla 300 kart eklenebilir."};
  const have=new Set(vall().map(vKey));let add=0,bad=0,dup=0;const stamp=Date.now().toString(36);
  let r=VCORE+S.vpacks.filter(x=>x.k==="w").length;
  arr.forEach((x,i)=>{
    const isP=x&&typeof x==="object"&&typeof x.p==="string";
    if(!(isP?validVP(x):validVW(x))){bad++;return;}
    const id="vp"+stamp+"-"+i,o=isP?cleanVP(x,id):cleanVW(x,id,++r);
    const k=vKey(o);if(have.has(k)){dup++;if(!isP)r--;return;}
    have.add(k);S.vpacks.push(o);add++;
  });
  vdirty();save();return{add,bad,dup};
}
function vMoreSection(){
  const fl=Object.keys(S.vflags).map(vById).filter(Boolean);
  const m=o=>o&&o.t?'<p class="msg '+o.k+'">'+esc(o.t)+'</p>':'';
  return '<section class="card"><h2>Claude ile kelime ekle</h2><p class="muted">Yeni bir Claude sohbetinde bu özeti yapıştır. Claude, ilerlemene ve zorlandığın kelimelere göre yeni kelime ve kalıplar hazırlar. Verdiği listeyi aşağıdan eklersin. Özet uzun, çünkü Claude\'un aynı kelimeleri tekrar yazmaması için mevcut listeyi de içeriyor.</p>'
    +'<textarea id="vcs" readonly rows="6">'+esc(vocabSummary())+'</textarea>'
    +'<div class="row"><button class="btn small" data-act="v:copysum">Özeti kopyala</button><a class="btn small" href="https://claude.ai/new" target="_blank" rel="noopener">Claude\'u aç</a></div>'
    +'<h3 style="margin-top:6px">Gelen listeyi ekle</h3><textarea id="vpk" rows="5" placeholder="[ { &quot;w&quot;: &quot;borrow&quot;, ... } ]">'+esc(VPK_TXT)+'</textarea>'
    +'<div class="row"><button class="btn small primary" data-act="v:addpack">Kartları ekle</button></div>'+m(VMSG.pack)
    +'<p class="muted">Eklenen kart sayısı: '+S.vpacks.length+'.</p>'
    +'<h3 style="margin-top:6px">Hatalı işaretlediğin kartlar</h3>'
    +(fl.length?'<p class="muted">Bunlar artık sorulmuyor. Claude özetine de ekleniyor.</p>'+fl.map(x=>'<div class="miss"><div><b>'+esc(vlabel(x))+'</b> = '+esc(x.tr)+'</div><div class="muted">'+esc(x.ex)+'</div><div class="row"><button class="btn small ghost" data-act="v:unflag" data-id="'+esc(x.id)+'">İşareti kaldır</button></div></div>').join(""):'<p class="muted">Henüz yok. Bir kartı cevapladıktan sonra "Bu kart hatalı" diyerek işaretleyebilirsin.</p>')
    +'</section>';
}

/* ---------- Tıklama yönlendirmesi (index.html'deki "v:" olayları) ---------- */
function vClick(a,t){
  if(a==="start")vStartDaily();
  else if(a==="free")vStartFree();
  else if(a==="pick")vPick(+t.dataset.i);
  else if(a==="show"){if(VQ&&VQ.cur){VQ.cur.rev=true;render(true);}}
  else if(a==="self")vSelf(t.dataset.ok==="1");
  else if(a==="tr"){if(VQ&&VQ.cur){VQ.cur.tr=!VQ.cur.tr;render(true);}}
  else if(a==="flag")vToggleFlag();
  else if(a==="next")vAdvance();
  else if(a==="learn")vIntroDone(false);
  else if(a==="known")vIntroDone(true);
  else if(a==="speak")vSpeak(t.dataset.text||"");
  else if(a==="mleft")vMatchClick("l",t.dataset.id);
  else if(a==="mright")vMatchClick("r",t.dataset.id);
  else if(a==="finish"){if(VQ){VQ.done=true;save();render();}}
  else if(a==="done"){VQ=null;render();}
  else if(a==="pace"){S.vpace=+t.dataset.v;save();render(true);}
  else if(a==="from"){S.vfrom=+t.dataset.v;S.vknow=[];save();render(true);}
  else if(a==="listen"){S.vlisten=t.dataset.v==="1";save();render(true);}
  else if(a==="copysum"){const ta=document.getElementById("vcs");copyText(t,ta.value,null,()=>{ta.focus();ta.select();flashBtn(t,"Metni seçtim, kopyala");});}
  else if(a==="addpack"){
    VPK_TXT=document.getElementById("vpk").value;const r=importVPack(VPK_TXT);
    if(r.err)VMSG.pack={k:"bad",t:r.err};
    else{VMSG.pack={k:r.add?"ok":"bad",t:r.add+" kart eklendi"+(r.dup?", "+r.dup+" tanesi zaten vardı":"")+(r.bad?", "+r.bad+" tanesi biçim hatası nedeniyle atlandı":"")+"."};if(r.add)VPK_TXT="";}
    render();
  }
  else if(a==="unflag"){delete S.vflags[t.dataset.id];save();render();}
}
