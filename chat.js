/* =====================================================================
   감귤 조수 "물어보기" 대화창 (챗봇)
   흐름: 인사 → 질문 받기 → 저장된 정보(chat-data.js · GLOSS · 모은 단서 카드)로 답하기
   - 질문은 AI에 보내지 않는다. 규칙으로 종류를 나누고, 정해진 데이터에서만 찾아 답한다.
   - 데이터에 없으면 지어내지 않고 "아는 범위 밖"이라고 답한다.
   - 사건 정답이 새어 나가지 않게 출력 검사를 한 번 더 한다.
   ===================================================================== */
const Chat=(function(){
const D=window.TAMRA_CHAT;
const log=[];                 /* 대화 기록(이번 접속 동안만 기억, 서버에 보내지 않음) */
let opened=false,busy=false,lastReply={};

/* ---------- 유틸 ---------- */
const norm=s=>String(s).toLowerCase().replace(/[\s.,!?~·'"“”‘’()\[\]{}\-_/\\]+/g,'');
const pick=(list,key)=>{                       /* 같은 문구가 연달아 나오지 않게 고름 */
  let c=list.filter(x=>x.id!==lastReply[key]);if(!c.length)c=list;
  const r=c[Math.floor(Math.random()*c.length)];lastReply[key]=r.id;return r;
};
const inGame=()=>typeof CUR!=='undefined'&&CUR&&CUR.id!=='office'&&typeof S!=='undefined'&&S&&S.intro&&!S.solved;
const caseId=()=>inGame()?(S.caseId||'c1'):(typeof selCase!=='undefined'?selCase:'c1');

/* ---------- 1. 입력 정리 ---------- */
function clean(q){return String(q||'').replace(/\s+/g,' ').trim().slice(0,60)}

/* ---------- 2. 질문 종류 나누기 (규칙) ---------- */
function classify(raw){
  const n=norm(raw),C=D.classify;
  if(C.privacy.some(w=>n.includes(w)))return 'privacy';
  if(C.spoilerStrong.some(w=>n.includes(w)))return 'spoiler';
  const cw=[].concat(...Object.values(C.caseWords));
  if(C.spoilerWeak.some(w=>n.includes(w))&&cw.some(w=>n.includes(w)))return 'spoiler';
  if(n.includes('힌트')&&/(줘|주세요|좀|부탁|막혔|모르겠|알려)/.test(n)&&!/(어떻게|뭐|무엇)/.test(n))return 'hint';
  if(C.outOfScope.some(w=>n.includes(w)))return 'outOfScope';
  if(/(지금|내|모은|가진).*(단서|카드)/.test(n)||n==='카드')return 'cards';
  return 'lookup';
}

/* ---------- 3. 저장된 정보에서 찾기 ---------- */
function lookup(raw){
  const n=norm(raw);let best=null,bl=0;
  D.all.forEach(e=>e.keys.forEach(k=>{const kn=norm(k);if(kn.length>=2&&n.includes(kn)&&kn.length>bl){best=e;bl=kn.length}}));
  /* 기존 용어 사전(GLOSS)도 같이 본다. 더 긴 단어가 맞으면 그쪽을 쓴다 */
  if(typeof GLOSS!=='undefined')Object.keys(GLOSS).forEach(k=>{const kn=norm(k);if(kn.length>=2&&n.includes(kn)&&kn.length>bl){best={kind:'term',a:GLOSS[k],status:'일반 풀이',src:'용어 사전',keys:[k],id:'GLOSS'};bl=kn.length}});
  return best;
}

/* ---------- 4. 출력 검사: 정답·결말이 들어가면 막는다 ---------- */
function forbiddenWords(){
  const w=[].concat(...Object.values(D.forbidden));
  [typeof CASES!=='undefined'?CASES:{}].forEach(cs=>Object.values(cs).forEach(c=>{
    (c.ACCUSE||[]).forEach(q=>{const a=q.o[q.a];if(a)w.push(a.split(' · ')[0].trim())})}));
  return w.filter(x=>x&&x.length>=3);
}
function safe(text){const n=norm(text);return !forbiddenWords().some(f=>n.includes(norm(f)))}

/* ---------- 5. 답 만들기 ---------- */
function answer(raw){
  const kind=classify(raw);
  if(kind==='privacy')return {t:pick(D.replies.privacy,'p').a};
  if(kind==='spoiler'){
    const r=pick(D.replies.spoiler.filter(x=>inGame()||x.id!=='R04'),'s');
    return {t:r.a,btns:inGame()?[{l:'힌트 받기',f:()=>ask('힌트 좀 줘',true)}]:[]};
  }
  if(kind==='hint'){
    if(!inGame())return {t:'힌트는 사건 현장에 들어가면 받을 수 있어요. 지금 하는 일에 맞춰 한 단계씩 알려 드려요.'};
    const r=Assistant.hint();S.hints++;persist();
    return {t:r.text,note:'힌트를 쓴 횟수는 등급에 들어가요.'};
  }
  if(kind==='cards')return cardsAnswer();
  if(kind==='outOfScope'){
    const shop=/(맛집|숙소|호텔|예약|렌터카)/.test(norm(raw));
    return {t:pick(D.replies.outOfScope.filter(x=>shop?x.id==='R08':(x.id==='R05'||x.id==='R06')),'o').a};
  }
  const e=lookup(raw);
  if(!e)return {t:pick(D.replies.outOfScope.filter(x=>x.id==='R07'),'n').a,chips:true};
  const t={t:e.a};
  if(e.status==='확인 필요')t.note='※ 확인 필요 · 아직 공식 자료와 대조하기 전의 설명이에요.';
  if(e.kind==='game')t.note=null;
  if(e.place&&typeof LOCS!=='undefined'&&inGame()&&LOCS[e.place]&&CUR&&CUR.id===e.place)t.t+=' 지금 계신 곳이에요!';
  return t;
}

/* 지금까지 모은 카드에서 고르게 한다 (아직 못 얻은 카드는 말하지 않는다) */
function cardsAnswer(){
  if(!inGame()||!S.ev.length)return {t:'아직 모은 단서 카드가 없어요. 현장에서 증거를 찾고 증언을 들으면 카드가 생겨요.'};
  /* 증언 카드(W)에는 사건의 핵심 말이 들어 있어서 여기서는 풀지 않는다. 증거 카드(E)만 설명한다 */
  const es=S.ev.filter(id=>/^E/.test(id)&&EV[id]);
  if(!es.length)return {t:'지금은 증언 카드만 있어요. 증언은 사건 파일에서 직접 다시 읽어 보세요.'};
  return {t:'아래에서 카드를 골라 주세요. 증언 카드는 직접 읽어 보셔야 해요.',cards:es};
}
function explainCard(id){
  const c=EV[id];if(!c)return;
  say('user','「'+c.t+'」 카드는 무슨 뜻이에요?');
  const out=c.x+' (출처 표기: '+c.s+')';
  reply({t:safe(out)?out:pick(D.replies.spoiler,'s').a,note:'※ 확인 필요 · 이야기 내용은 아직 공식 자료와 대조하기 전이에요.'});
}

/* ---------- 6. 화면 ---------- */
const $c=id=>document.getElementById(id);
function bubble(who,text,extra){
  const row=document.createElement('div');row.className='cm '+who;
  if(who==='bot'){const av=document.createElement('span');av.className='gav';av.innerHTML=GAV;row.appendChild(av)}
  const b=document.createElement('div');b.className='cb';
  const p=document.createElement('p');p.textContent=text;b.appendChild(p);   /* 텍스트로만 넣는다(코드로 해석되지 않음) */
  if(extra&&extra.note){const n=document.createElement('small');n.textContent=extra.note;b.appendChild(n)}
  if(extra&&extra.cards){const w=document.createElement('div');w.className='cbtns';
    extra.cards.forEach(id=>{const k=document.createElement('button');k.textContent=EV[id].t;k.onclick=()=>explainCard(id);w.appendChild(k)});b.appendChild(w)}
  if(extra&&extra.btns&&extra.btns.length){const w=document.createElement('div');w.className='cbtns';
    extra.btns.forEach(x=>{const k=document.createElement('button');k.textContent=x.l;k.onclick=x.f;w.appendChild(k)});b.appendChild(w)}
  row.appendChild(b);$c('chatLog').appendChild(row);
  $c('chatLog').scrollTop=$c('chatLog').scrollHeight;
  return row;
}
function say(who,text){log.push({who,text});bubble(who,text)}
function reply(r){
  busy=true;
  const typing=bubble('bot','…');typing.classList.add('typing');
  setTimeout(()=>{
    typing.remove();
    let t=r.t;
    if(!safe(t)){t=pick(D.replies.spoiler,'s').a;r={t,btns:r.btns}}   /* 출력 검사에 걸리면 정해진 문장으로 바꾼다 */
    log.push({who:'bot',text:t});
    bubble('bot',t,r);
    if(r.chips)renderChips();
    if(typeof sfx==='function')sfx('ding');
    busy=false;$c('chatIn').focus();
  },420);
}
function ask(text,fromBtn){
  if(busy)return;
  const q=clean(text);if(!q)return;
  say('user',q);reply(answer(q));
}
function submit(){const i=$c('chatIn');const v=i.value;i.value='';ask(v)}

function renderChips(){
  const w=$c('chatChips');w.innerHTML='';
  D.chips.forEach(c=>{
    if(c.kind==='card'&&!inGame())return;
    const b=document.createElement('button');b.textContent=c.text;b.onclick=()=>ask(c.text);w.appendChild(b);
  });
}
function greet(){
  const cn=(typeof CASES!=='undefined'&&CASES[caseId()])?CASES[caseId()].title:'';
  const where=inGame()?'지금 조사 중인 사건 이야기라면 뭐든 물어보세요.':'사건에 들어가기 전에도 낯선 말이나 이야기를 물어볼 수 있어요.';
  say('bot','안녕하세요, 조사관님! 감귤 조수예요. '+where+' 제가 노트에 적어 둔 것만 말씀드려요.');
  say('bot','범인이나 결말처럼 추리의 재미를 해치는 건 알려 드리지 않아요. 대신 힌트는 드려요!');
}

function open(){
  $c('pChat').classList.add('on');
  if(!opened){opened=true;greet()}
  renderChips();
  setTimeout(()=>$c('chatIn').focus(),50);
}
function close(){$c('pChat').classList.remove('on')}

return {open,close,submit,ask,answer,classify,safe,lookup,log,_reset(){log.length=0;opened=false;$c('chatLog').innerHTML=''}};
})();
function openChat(){Chat.open()}
