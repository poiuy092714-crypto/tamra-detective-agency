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
function candidates(raw){
  const n=norm(raw),found=[];
  const add=(e,len)=>{const i=found.findIndex(f=>f.e.id===e.id);if(i<0)found.push({e,len});else if(len>found[i].len)found[i].len=len};
  D.all.forEach(e=>e.keys.forEach(k=>{const kn=norm(k);if(kn.length>=2&&n.includes(kn))add(e,kn.length)}));
  /* 기존 용어 사전(GLOSS)도 같이 본다 */
  if(typeof GLOSS!=='undefined')Object.keys(GLOSS).forEach(k=>{const kn=norm(k);if(kn.length>=2&&n.includes(kn))add({id:'G:'+k,kind:'term',a:GLOSS[k],status:'일반 풀이',src:'용어 사전',keys:[k]},kn.length)});
  return found.sort((x,y)=>y.len-x.len).slice(0,3).map(f=>f.e);
}
function lookup(raw){return candidates(raw)[0]||null}

/* 같은 종류의 다음 질문 3개를 버튼으로 이어 준다 (글을 쓰지 않아도 대화가 이어지게) */
function followBtns(e){
  if(!e||!e.kind)return [];
  const same=D.all.filter(x=>x.kind===e.kind&&x.id!==e.id&&x.q&&x.q.length);
  const i=Math.max(0,D.all.findIndex(x=>x.id===e.id));
  const rot=same.filter(x=>D.all.indexOf(x)>i).concat(same.filter(x=>D.all.indexOf(x)<i));
  return rot.slice(0,3).map(x=>({l:x.q[0],f:()=>ask(x.q[0])}));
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
  if(!e)return {t:pick(D.replies.outOfScope.filter(x=>x.id==='R07'),'n').a,chips:true,btns:sample()};
  const t={t:e.a,btns:followBtns(e)};
  if(e.status==='확인 필요')t.note='※ 확인 필요 · 아직 공식 자료와 대조하기 전의 설명이에요.';
  if(e.kind==='game')t.note=null;
  if(e.place&&typeof LOCS!=='undefined'&&inGame()&&LOCS[e.place]&&CUR&&CUR.id===e.place)t.t+=' 지금 계신 곳이에요!';
  return t;
}

/* 지금까지 모은 카드에서 고르게 한다 (아직 못 얻은 카드는 말하지 않는다) */
function sample(){return D.chips.filter(c=>c.kind==='term'||c.kind==='game').slice(0,3).map(c=>({l:c.text,f:()=>ask(c.text)}))}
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
  if(who==='bot'&&typeof addrName==='function')text=addrName(text,true);
  const p=document.createElement('p');p.textContent=text;b.appendChild(p);   /* 텍스트로만 넣는다(코드로 해석되지 않음) */
  if(extra&&extra.note){const n=document.createElement('small');n.textContent=extra.note;b.appendChild(n)}
  if(extra&&extra.tag){const g=document.createElement('em');g.className='ctag';g.textContent=extra.tag;b.appendChild(g)}
  if(extra&&extra.cards){const w=document.createElement('div');w.className='cbtns';
    extra.cards.forEach(id=>{const k=document.createElement('button');k.textContent=EV[id].t;k.onclick=()=>explainCard(id);w.appendChild(k)});b.appendChild(w)}
  if(extra&&extra.btns&&extra.btns.length){const w=document.createElement('div');w.className='cbtns';
    extra.btns.forEach(x=>{const k=document.createElement('button');k.textContent=x.l;k.onclick=x.f;w.appendChild(k)});b.appendChild(w)}
  row.appendChild(b);$c('chatLog').appendChild(row);
  $c('chatLog').scrollTop=$c('chatLog').scrollHeight;
  return row;
}
function say(who,text){log.push({who,text});bubble(who,text)}
/* ---------- AI 연결 (있으면 AI, 없거나 실패하면 규칙 답변) ---------- */
const NOTE='※ 확인 필요 · 아직 공식 자료와 대조하기 전의 설명이에요.';
function aiCfg(){const c=(window.TAMRA_CONFIG&&window.TAMRA_CONFIG.ai)||{};return c.enabled&&(c.chatEndpoint||c.endpoint)?c:null}
function checkAI(d,cand){                    /* prompts/system-prompt.md 8-6 형식을 그대로 검사 */
  if(!d||typeof d!=='object'||d.mode!=='chat'||typeof d.found!=='boolean'||typeof d.answer!=='string')return null;
  const a=d.answer.trim();if(!a||a.length>120||/[?？]|까요|세요\s*$/.test(a))return null;     /* 되묻는 말투는 버린다 */
  const ids=cand.map(c=>c.id),src=Array.isArray(d.sources)?d.sources:[];
  if(src.some(x=>!ids.includes(x)))return null;
  if(d.found){if(!src.length)return null}
  else if(!a.startsWith('저장된 정보에는 없어요'))return null;
  if(!safe(a))return null;
  const need=src.some(x=>(cand.find(c=>c.id===x)||{}).status==='확인 필요');
  return {t:a,note:need?NOTE:null,tag:'AI 답변',btns:d.found?followBtns(cand.find(c=>c.id===src[0])):sample()};
}
async function chatAI(q,cand){
  const c=aiCfg();if(!c)return null;
  const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),c.timeoutMs||8000);
  try{
    const req={schemaVersion:c.schemaVersion||1,mode:'chat',question:q,case:{id:caseId()},
      data:cand.map(e=>({id:e.id,kind:e.kind,a:e.a,status:e.status}))};
    const r=await fetch(c.chatEndpoint||c.endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(req),signal:ctl.signal});
    if(!r.ok)return null;
    let d=await r.json();
    if(typeof d==='string')d=JSON.parse(d.replace(/^\s*```(?:json)?|```\s*$/g,''));
    return checkAI(d,cand);
  }catch(e){return null}finally{clearTimeout(tm)}
}

/* ---------- 말풍선 내보내기 ---------- */
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function statEl(){
  let e=$c('chatStat');if(e)return e;
  const log=$c('chatLog');if(!log)return null;
  e=document.createElement('div');e.id='chatStat';e.setAttribute('role','status');e.setAttribute('aria-live','polite');
  e.innerHTML='<span class="ci"></span><span class="sp"></span><b></b>';log.parentNode.insertBefore(e,log.nextSibling);return e;
}
function showStat(ic,txt){const e=statEl();if(!e)return;e.querySelector('.ci').textContent=ic;e.querySelector('b').textContent=txt;e.classList.add('on')}
function hideStat(){const e=$c('chatStat');if(e)e.classList.remove('on')}
async function deliver(work){
  busy=true;
  const typing=bubble('bot','…');typing.classList.add('typing');
  let r;const t0=Date.now();
  showStat('🍊','답을 생각하는 중이에요…');
  try{r=await work}catch(e){r={t:pick(D.replies.outOfScope.filter(x=>x.id==='R07'),'n').a}}
  const rest=700-(Date.now()-t0);if(rest>0)await wait(rest);
  showStat('✍️','답을 작성하고 있어요…');await wait(850);
  hideStat();typing.remove();
  let t=r.t;
  if(!safe(t)){t=pick(D.replies.spoiler,'s').a;r={t,btns:r.btns}}   /* 출력 검사에 걸리면 정해진 문장으로 바꾼다 */
  log.push({who:'bot',text:t});
  bubble('bot',t,r);
  if(r.chips)renderChips();
  if(typeof sfx==='function')sfx('ding');
  busy=false;
  if(document.activeElement===document.body)$c('chatIn').focus();
}
function reply(r){return deliver(Promise.resolve(r))}
function ask(text){
  if(busy)return;
  const q=clean(text);if(!q)return;
  say('user',q);
  const rule=answer(q);
  return deliver((async()=>{
    if(!aiCfg()||classify(q)!=='lookup')return rule;       /* 정답·힌트·개인정보 같은 건 항상 규칙으로 처리 */
    const cand=candidates(q);if(!cand.length)return rule;
    const ai=await chatAI(q,cand);
    return ai||Object.assign({},rule,{tag:'AI 응답이 없어 규칙 답변으로 알려 드려요'});
  })());
}
function submit(){const i=$c('chatIn');const v=i.value;i.value='';ask(v)}

function renderChips(){
  const w=$c('chatChips');w.innerHTML='';
  D.chips.forEach(c=>{
    if((c.kind==='card'||c.kind==='hint')&&!inGame())return;
    const b=document.createElement('button');b.textContent=c.text;b.onclick=()=>ask(c.text);w.appendChild(b);
  });
}
function greet(){
  const cn=(typeof CASES!=='undefined'&&CASES[caseId()])?CASES[caseId()].title:'';
  const where=inGame()?'지금 조사 중인 사건 이야기라면 뭐든 물어보세요.':'사건에 들어가기 전에도 낯선 말이나 이야기를 물어볼 수 있어요.';
  say('bot','안녕하세요, 조사관님! 감귤 조수예요. '+where+' 제가 노트에 적어 둔 것만 말씀드려요.');
  say('bot','범인이나 결말처럼 추리의 재미를 해치는 건 알려 드리지 않아요. 대신 힌트는 드려요!');
}

function modeLabel(){$c('chatMode').textContent=aiCfg()?'AI 답변을 먼저 쓰고, 안 되면 규칙 답변으로 알려 줘요':'지금은 AI 연결 없이 규칙 답변으로 알려 줘요 · 버튼만 눌러도 돼요'}
/* ---------- 큰 탭 "감귤 조수" 안의 세부 탭: 힌트 얻기 / 질문하기 ---------- */
let cur='ask';
function tab(name){
  if(name==='hint'&&!inGame())name='ask';              /* 힌트는 사건 현장에서만 */
  cur=name;
  $c('gtHint').hidden=!inGame();
  $c('gtHint').setAttribute('aria-selected',name==='hint');
  $c('gtAsk').setAttribute('aria-selected',name==='ask');
  $c('gvHint').hidden=name!=='hint';$c('gvAsk').hidden=name!=='ask';
  if(name==='hint')renderHint();
  else{modeLabel();renderChips();setTimeout(()=>$c('chatIn').focus(),50);$c('chatLog').scrollTop=$c('chatLog').scrollHeight}
}
function hintRow(r,n){
  const row=document.createElement('div');row.className='cm bot';
  const av=document.createElement('span');av.className='gav';av.innerHTML=GAV;row.appendChild(av);
  const b=document.createElement('div');b.className='cb';
  const p=document.createElement('p');p.textContent=n+'단계 · '+r.text;b.appendChild(p);
  row.appendChild(b);return row;
}
const hintLog=[];
function renderHint(){
  const w=$c('hintLog');w.innerHTML='';
  if(!hintLog.length){const e=document.createElement('p');e.className='empty';e.textContent='아직 받은 힌트가 없어요. 아래 "힌트 받기"를 눌러 보세요.';w.appendChild(e)}
  hintLog.forEach(h=>w.appendChild(hintRow(h.r,h.lv)));
  w.scrollTop=w.scrollHeight;
  $c('hintGo').textContent=hintLog.length?'더 자세히':'힌트 받기';
  $c('hintGo').disabled=!!(hintLog.length&&hintLog[hintLog.length-1].r.lv>=3&&hintLog[hintLog.length-1].ctx===hintCtx());
  $c('hintCnt').textContent='지금까지 쓴 힌트 '+(S?S.hints:0)+'회 · 등급에 들어가요';
}
const hintCtx=()=>(document.getElementById('sceneName')||{}).textContent+'|'+(typeof EX!=='undefined'&&EX?EX.w:'');
function getHint(){
  if(!inGame())return;
  const r=Assistant.hint();S.hints++;persist();
  if(typeof sfx==='function')sfx('ding');
  const last=hintLog[hintLog.length-1];
  hintLog.push({r,lv:r.lv,ctx:hintCtx()});
  renderHint();
}
function open(which){
  $c('pChat').classList.add('on');
  if(!opened){opened=true;greet()}
  if(typeof S!=='undefined'&&S&&!S.hints)hintLog.length=0;      /* 새 사건·새 판이면 힌트 기록도 비운다 */
  tab(which||(inGame()?'hint':'ask'));
}
function close(){$c('pChat').classList.remove('on')}

return {open,close,tab,getHint,submit,ask,answer,candidates,checkAI,classify,safe,lookup,log,_reset(){log.length=0;opened=false;$c('chatLog').innerHTML=''}};
})();
function openChat(){Chat.open('ask')}
function openGam(){Chat.open()}

/* ---------- 감귤 조수 탭 옆 작은 말풍선: 가끔 랜덤으로 한 줄 ---------- */
const GTIPS=['모르는 게 있다면 제가 도와드릴게요!','막히면 힌트를 눌러 보세요!','낯선 말이 나오면 저에게 물어보세요.','궁금한 이야기는 "질문하기"로 물어봐요.','조사관님, 저 여기 있어요!','힌트는 정답 대신 살짝만 알려 드려요.','같이 단서를 이어 봐요!'];
let gtipLast=-1,gtipT=0,gtipHide=0;
function gtipShow(){
  const ui=['mapUi','sceneUi'].find(i=>document.getElementById(i).classList.contains('on'));
  const busy=document.querySelector('.panel.on')||document.getElementById('dlg').classList.contains('on')||document.hidden
    ||(typeof EX!=='undefined'&&EX)||(typeof traveling!=='undefined'&&traveling)||(document.getElementById('fade')||{classList:{contains:()=>false}}).classList.contains('on');
  if(ui&&!busy&&typeof S!=='undefined'&&S&&S.intro){
    let k;do{k=Math.floor(Math.random()*GTIPS.length)}while(k===gtipLast&&GTIPS.length>1);gtipLast=k;
    const el=document.querySelector('#'+ui+' .gtip');
    if(el){el.textContent=GTIPS[k];el.classList.add('on');clearTimeout(gtipHide);gtipHide=setTimeout(()=>el.classList.remove('on'),5000)}
  }
  gtipT=setTimeout(gtipShow,20000);
}
gtipT=setTimeout(gtipShow,20000);
document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('.hud .btn'))document.querySelectorAll('.gtip.on').forEach(x=>x.classList.remove('on'))});
