'use strict';
/* =====================================================================
   탐라 수사국 – 3D 추리 웹게임 프로토타입 (Three.js r149, 전역 THREE)
   ===================================================================== */
const $=id=>document.getElementById(id);
const TOUCH=(window.matchMedia&&matchMedia('(pointer:coarse)').matches)||('ontouchstart' in window);
if(TOUCH)document.body.classList.add('touch');
const V3=(x,y,z)=>new THREE.Vector3(x,y,z);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function rng(seed){let a=seed;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

/* ===== 계정·저장 서비스 =====
   로그인 없이 쓰기(guest): 어디에도 기록을 남기지 않는다.
   로그인하고 쓰기(user): 서버(server.py)의 JSON 파일에 저장한다. 브라우저에는 아무것도 저장하지 않는다. */
const AUTH={mode:null,user:null,server:false}; // mode: 'guest' | 'user'
async function api(method,path,body){
  try{
    const r=await fetch(path,{method,credentials:'same-origin',headers:body!==undefined?{'Content-Type':'application/json'}:{},body:body!==undefined?JSON.stringify(body):undefined});
    const j=await r.json().catch(()=>({}));
    return Object.assign({ok:r.ok,status:r.status},j);
  }catch(e){return {ok:false,status:0,error:'network',message:'서버에 연결할 수 없어요.'}}
}
const SaveService={
  _t:null,
  async load(){if(AUTH.mode!=='user')return null;const r=await api('GET','/api/run');return r.ok&&r.run?{run:r.run}:null},
  /* 풀던 사건(run)만 서버에 둔다. 단서를 얻거나 연결할 때마다 0.5초 모아서 한 번에 보낸다. */
  async save(d){
    if(AUTH.mode!=='user')return false;
    const run=d&&d.run;if(!(run&&run.intro&&!run.solved))return true;
    clearTimeout(this._t);this._t=setTimeout(()=>{api('PUT','/api/run',run).then(r=>{if(!r.ok&&r.status===401)authLost()})},500);
    return true;
  }
};
function authLost(){AUTH.mode=null;AUTH.user=null;toast('로그인이 풀렸어요. 다시 로그인해 주세요.');showGate('form')}

/* ===== 소리 (간단한 합성음) ===== */
let AC=null;
/* 볼륨: 0~100 (기본 50 = 지금까지의 크기, 100 = 두 배). 이 브라우저에만 저장하는 설정이다. */
const VOL=Object.assign({sfx:50,voice:50,bgm:50},(()=>{try{return JSON.parse(localStorage.getItem('tamra_vol'))||{}}catch(e){return {}}})());
const vm=k=>Math.max(0,Math.min(100,+VOL[k]||0))/50;
function sfx(type){
  try{
    AC=AC||new (window.AudioContext||window.webkitAudioContext)();
    const tone=(f,t0,d,v,ty)=>{const o=AC.createOscillator(),g=AC.createGain();o.type=ty||'sine';o.frequency.value=f;
      g.gain.setValueAtTime(0,AC.currentTime+t0);g.gain.linearRampToValueAtTime(Math.max(.0002,v*vm('sfx')),AC.currentTime+t0+.02);g.gain.exponentialRampToValueAtTime(.0001,AC.currentTime+t0+d);
      o.connect(g);g.connect(AC.destination);o.start(AC.currentTime+t0);o.stop(AC.currentTime+t0+d+.05)};
    if(type==='bell'){tone(1318,0,1.2,.18);tone(1760,.12,1.4,.12)}
    if(type==='ding'){tone(880,0,.35,.15);tone(1320,.08,.45,.12)}
    if(type==='hit'){tone(110,0,.5,.3,'sawtooth');tone(660,.02,.3,.15,'square')}
    if(type==='bad'){tone(160,0,.45,.2,'triangle');tone(120,.12,.5,.2,'triangle')}
    if(type==='stamp'){tone(90,0,.28,.3,'square');tone(220,.01,.12,.12,'triangle')}
    if(type==='ok'){tone(523,0,.3,.14);tone(659,.12,.3,.14);tone(784,.24,.5,.14)}
  }catch(e){}
}

/* =====================================================================
   게임 데이터
   ===================================================================== */
const C1_EV={
 E1:{t:'명주 백 통의 속옷',x:'할망의 속옷을 짓는 데는 명주 백 통이 필요했으나 아흔아홉 통만 모였고, 다리는 끝내 놓이지 못했다.',s:'구전 설화(속옷·다리 이야기)'},
 E2:{t:'치마폭의 흙',x:'할망이 치마폭에 흙을 담아 나르다 터진 구멍으로 흙이 새어 오름이 되었다고 전한다.',s:'구전 설화(창조 이야기)'},
 E2b:{t:'오름의 수는 전승마다 다르다',x:'삼백예순여덟 개라는 이야기가 널리 알려져 있으나, 오름의 수는 이본마다 다르게 전한다.',s:'구전 설화 비교 정리'},
 E3:{t:'물장오리의 위치',x:'물장오리는 한라산 북쪽, 제주시 쪽에 있는 산정의 못이다. 밑 없는 못이라는 전승이 있다.',s:'구전 설화·지명 자료'},
 E4:{t:'영실의 오백장군',x:'오백장군 바위는 한라산 영실의 기암 지대에 있다고 전한다.',s:'구전 설화(오백장군 전승)'},
 E5:{t:'산방산의 유래',x:'할망이 한라산 봉우리를 뽑아 던져 산방산이 되었다는 이야기. 이본에 따라 주인공이 다르기도 하다.',s:'구전 설화(산방산 유래)'},
 W1:{t:'어부의 증언',x:'열흘 전 한도현 해설사가 관곶에서 도록 교정본을 보다 얼굴이 굳었다. 도록에는 "속옷은 열 통이면 족했고 다리는 완성되었다"고 적혀 있었고, 후원사가 시원한 결말을 원한다는 소문이 돌았다.',s:'증언 청취(가상 인물)'},
 W2:{t:'오름 지킴이의 증언',x:'한 해설사는 사흘 밤낮 노인의 집에 묵으며 도록을 한 줄씩 짚었다. 그런데 마을 사람들은 벌써 도록 내용을 그대로 말하고 다녔다. 도록이 마을마다 돌아 오류가 퍼지고 있었다.',s:'증언 청취(가상 인물)'},
 W3:{t:'영실 해설사의 증언',x:'닷새 전 한 해설사가 영실에서 도록의 "오백장군 바위가 산방산 옆" 대목을 보고 말이 없었다. 진짜 교정쇄 원본은 바다 쪽 믿을 사람에게 맡겼다는 말을 남기고 안개 속으로 떠났다.',s:'증언 청취(가상 인물)'},
 W4:{t:'해녀 할머니의 증언',x:'이틀 전 아침, 한 해설사가 붉은 연필 메모가 가득한 교정쇄 원본을 맡기고 쉼터 뒷방에서 쉬고 있다. 원본 끝 장에는 도록을 고친 사람의 서명 "민"이 있었다.',s:'증언 청취(가상 인물)'}
};

/* 장소: base=기본 카메라, hot=조사 지점(3D 좌표) */
const C1_LOCS={
 gwangot:{name:'조천 관곶',w:'fish',map:[7.6,-5.2],npc:[2.4,0,2.4],
   cam:{pos:[0,2.5,10],look:[0,1.4,0]},
   hot:[{kind:'float',look:'scope',p:[5.5,0,-1.5],t:'수평선 너머',d:'맑은 날에는 바다 건너 먼 땅이 아련히 보인다고들 한다. 할망이 놓으려던 다리는 저 너머를 향했을까.'},
        {kind:'sign',look:'signRoof',p:[-3.4,0,2.6],t:'옛이야기 안내판',d:'바닷가 바위 곁에 낡은 안내판이 서 있다. 속옷과 다리 이야기가 적혀 있다.',e:'E1',txt:'속옷과 다리\n이야기'}]},
 mul:{name:'물장오리오름',w:'elder',map:[3.6,-3.9],npc:[2.8,0,0.8],
   cam:{pos:[0,2.7,10],look:[0,1.3,0]},
   hot:[{kind:'sign',look:'signTwin',p:[4.8,0,3.4],t:'오름 능선 해설판',d:'능선 아래 해설판이 있다. 오름이 어떻게 생겼는지 전하는 이야기가 적혀 있다.',e:'E2',txt:'오름은\n어떻게 생겼나'},
        {kind:'float',look:'flag',p:[8.5,0,-2],t:'멀리 이어진 오름들',d:'능선 너머로 크고 작은 오름이 겹겹이 이어진다. 해설판 한 귀퉁이에는 오름의 수에 관한 설명이 적혀 있다.',e:'E2b'},
        {kind:'stone',look:'cairn',p:[-0.6,0,2.2],t:'못가의 표지석',d:'고요한 못 곁에 표지석이 있다. 이곳의 위치와 전승이 새겨져 있다.',e:'E3',txt:'물장오리'}]},
 youngsil:{name:'한라산 영실',w:'oh',map:[-3.4,1.6],npc:[1.8,0,1.2],
   cam:{pos:[0,2.7,10],look:[0,2,0]},
   hot:[{kind:'sign',look:'slate',p:[-4.8,0,3.4],t:'기암 군락 안내문',d:'우뚝한 바위들 앞에 안내문이 서 있다. 오백장군 바위의 내력이 적혀 있다.',e:'E4',txt:'영실 기암\n오백장군'},
        {kind:'float',look:'lamp',p:[6.5,0,0.5],t:'안개',d:'안개가 바위 사이로 흘러든다. 금세 바위들이 움직이는 듯하다.'}]},
 sanbang:{name:'산방산',w:'sea',map:[-8.6,4.3],npc:[1.6,0,1.8],
   cam:{pos:[0,2.5,10.5],look:[0,2.4,0]},
   hot:[{kind:'sign',look:'signCliff',p:[-3.2,0,3.4],t:'절벽 아래 설명판',d:'깎아지른 절벽 아래 설명판이 있다. 산의 유래 이야기가 적혀 있다.',e:'E5',txt:'산방산의\n유래'},
        {kind:'float',look:'buoy',p:[6,0,2.5],t:'해안 바위',d:'바닷바람이 짠 내를 실어 온다. 산 아래 바다에는 오늘도 파도가 친다.'}]}
};

/* 사건: 「사라진 해설사」. 증인은 단서를 주는 사람. key:true 인 진술이 수첩에 적을 단서(증언 카드). 나머지는 이본·배경 이야기(적어도 벌점 없음) */
const C1_WIT={
 fish:{name:'조천 바닷가 어부',role:'관곶 앞바다에서 평생 일한 어부',loc:'gwangot',clue:'W1',st:[
  {t:'할망은 제주를 만든 거인 여신이라오. 한라산을 베개 삼아 누웠다고도 하지.',p:'산이 워낙 크니, 그걸 베고 누울 만한 분이라고 옛사람들이 상상한 게지.'},
  {key:1,t:'열흘 전쯤 한 선생이 여길 왔었수다. 전시 도록 교정본을 펴 들고 속옷 이야기 대목을 읽더니 얼굴이 하얘졌지. 거기엔 열 통이면 족했고 다리가 완성됐다고 적혀 있었다던가.',p:'내가 알던 이야기랑 달라서 나도 놀랐수다. 듣자니 후원사가 시원한 결말을 원한다고들 하더이다.'},
  {t:'할망의 최후는 물장오리가 아니라 죽솥이라고 하는 이도 있소.',p:'이야기가 여러 갈래로 전해지니 그런 게요. 이 사람 저 사람 다르게 들었지. 이건 틀린 게 아니라 이본이라 하오.'}]},
 elder:{name:'오름 지킴이 노인',role:'물장오리 아래 마을의 안내인',loc:'mul',clue:'W2',st:[
  {t:'그 못은 밑이 없다고 전하지. 깊이를 재려 들어간 할망이 나오지 못했다는 이야기라오.',p:'그래서 물장오리를 밑 없는 못이라 부르는 것이오.'},
  {key:1,t:'한 선생이 사흘 밤낮 우리 집에 묵으며 도록 문구를 한 줄씩 짚었소. 그런데 동네 사람들은 벌써 도록 내용을 그대로 말하고 다닙디다. 오름을 삽으로 쌓았다느니, 물장오리가 남쪽이라느니.',p:'도록이 마을마다 돌았으니 다들 그걸 진짜로 믿기 시작한 게요. 한 선생은 그게 제일 무섭다고 했소.'},
  {t:'오름이 삼백예순여덟 개라는 얘기가 널리 퍼졌지만, 마을마다 다르게 전하오.',p:'전하는 이마다 수가 다르오. 이것도 틀린 게 아니라 이본의 차이지.'}]},
 oh:{name:'영실 탐방 해설사',role:'영실 탐방로에서 일하는 해설사',loc:'youngsil',clue:'W3',st:[
  {t:'오백 형제가 있었다고 하오. 흉년이 든 해에 어머니는 형제들을 먹이려 죽을 끓였지요.',p:'그 어머니의 마음을 생각하면 지금도 짠하답니다.'},
  {t:'그 어머니를 설문대할망이라 전하는 이도 있습니다.',p:'그렇게 전하는 이도, 아닌 이도 있어요. 이야기란 입에서 입으로 다르게 가는 법이니까요.'},
  {key:1,t:'닷새 전 한 선생이 여기 오셨어요. 도록에 오백장군 바위가 산방산 옆에 있다고 적힌 걸 보고 한참 말이 없더니, 진짜 교정쇄 원본은 바다 쪽 믿을 사람에게 맡겼다고 하셨죠. 그러고는 안개 속으로 떠나셨어요.',p:'많이 지쳐 보이셨어요. 누군가에게 쫓기는 사람처럼 자꾸 뒤를 돌아보셨고요.'},
  {t:'솥에 빠진 어머니를 모르고 죽을 먹은 형제들이 나중에 알고 통곡하다 바위가 되었다고 합니다.',p:'지금 영실에 줄지어 선 기암들이 그 형제들이라고 전하지요.'}]},
 sea:{name:'산방산 아래 해녀 할머니',role:'평생 이 바다에서 물질한 해녀',loc:'sanbang',clue:'W4',st:[
  {t:'산방산은 할망이 한라산 꼭대기를 뽑아 던진 것이 떨어진 산이라 하오.',p:'이야기마다 주인공이 달라지기도 하지만, 한라산 봉우리라는 건 같소.'},
  {key:1,t:'이틀 전 아침에 한 선생이 우리 쉼터로 왔소. 붉은 연필 메모가 가득한 교정쇄 원본을 맡기고, 몸이 안 좋아 뒷방에서 쉬고 있지. 원본 끝 장에는 도록을 고친 사람의 서명이 있었는데 민이라고 적혀 있었소.',p:'어제는 웬 양복 입은 사람들이 선생을 찾아 이 근처를 돌았소. 내가 모른다고 했지.'},
  {t:'오백장군은 할망의 아들들이라고도 하오. 어머니를 잃고 바위가 되었다는 얘기가 있지.',p:'이 이야기도 전하는 이마다 조금씩 다르오.'}]}
};
/* 단서 두 장을 이어 붙이면 풀리는 연결 5개 */
const C1_LINKS=[
 {id:'L1',a:'E1',b:'W1',tag:'무엇이 바뀌었나',t:'도록의 속옷 대목이 일부러 고쳐졌다',x:'전승은 명주 백 통이 필요했는데 한 통이 모자라 다리가 끝내 놓이지 못했다고 전합니다. 도록은 "열 통·다리 완성"으로 바뀌어 있습니다. 실수가 아니라 누군가 시원한 결말로 고쳐 쓴 흔적입니다.'},
 {id:'L2',a:'E2',b:'W2',tag:'어떻게 퍼졌나',t:'바뀐 이야기가 마을에 퍼지고 있다',x:'전승은 치마폭의 흙이 터진 구멍으로 새어 오름이 되었다고 합니다. 도록은 "삽으로 쌓았다"고 적었고, 마을 사람들이 벌써 그 말을 따라 합니다. 한 해설사가 서둘러 맞선 까닭입니다.'},
 {id:'L3',a:'E3',b:'E2b',tag:'한 해설사의 생각',t:'도록은 이본을 하나로 단정했다',x:'물장오리는 한라산 북쪽에 있는데 도록은 남쪽이라 적었고, 전승마다 다른 오름의 수는 하나로 못 박았습니다. 한 해설사는 틀린 것은 바로잡되 이본은 지우지 말고 함께 싣자고 했을 것입니다.'},
 {id:'L4',a:'E4',b:'W3',tag:'원본은 어디에',t:'진짜 교정쇄 원본은 바다 쪽에 있다',x:'영실의 오백장군 바위는 한라산 쪽 기암 지대인데, 도록은 산방산 옆으로 옮겨 적었습니다. 한 해설사는 이를 확인하고 원본을 바다 쪽 믿을 사람에게 맡긴 뒤 몸을 숨겼습니다.'},
 {id:'L5',a:'E5',b:'W4',tag:'누가 고쳤나',t:'원본 서명 "민" — 도록을 승인한 사람',x:'도록은 산방산의 유래도 엉뚱하게 바꿨습니다. 해녀가 보관한 교정쇄 원본의 끝 장에는 고친 사람의 서명 "민"이 있고, 한 해설사는 그 바다 쪽 쉼터 뒷방에서 쉬고 있습니다.'}
];
/* 마지막 범인 지목: 누가·왜·어디 */
const C1_ACCUSE=[
 {q:'누가 도록을 고쳤나요?',o:['민 이사 · 전시 기획 총괄, 도록 최종 승인','오 편집자 · 도록 교정 담당, 한 해설사와 20년 지기','백 팀장 · 후원사 홍보 담당, 완성된 도록을 받아 보기만 함'],a:0,why:'교정쇄 원본 끝 장의 서명 "민"은 도록을 최종 승인한 전시 기획 총괄, 민 이사의 것입니다.'},
 {q:'왜 이야기를 바꿨나요?',o:['후원사가 원하는 시원한 결말로 바꿔 전시를 띄우려고','한 해설사에 대한 개인적인 원한 때문에','전시를 취소시키고 이야기를 숨기려고'],a:0,why:'"다리 완성"처럼 시원한 결말로 고치고 이본을 하나로 단정했습니다. 이야기를 지우려던 게 아니라 팔기 좋게 바꾸려던 것입니다.'},
 {q:'한 해설사는 어디에 있나요?',o:['영실 안개 속 대피소','관곶 어부의 창고','산방산 아래 해녀 쉼터'],a:2,why:'교정쇄 원본을 맡긴 해녀의 쉼터 뒷방입니다. 영실에서 바다 쪽 믿을 사람에게 맡겼다는 말과 이어집니다.'}
];
const C1_FACTS=[
 '설문대할망은 제주를 만든 거인 여신으로 전해집니다.',
 '치마폭에 담아 나르던 흙이 터진 구멍으로 새어 오름이 되었다고 합니다. 오름의 수는 전승마다 다릅니다.',
 '속옷에 명주 백 통이 필요했는데 한 통이 모자라, 육지로 가는 다리는 끝내 놓이지 못했습니다.',
 '할망의 최후는 한라산 북쪽 물장오리의 못 이야기, 그리고 오백장군의 죽솥 이야기 등 이본이 여럿입니다.',
 '한라산 봉우리를 뽑아 던진 것이 산방산이 되었다고 전합니다.',
 '오백장군 바위는 한라산 영실의 기암 지대에 있다고 전합니다.'
];

/* 의뢰 도입부 대사: who='나'는 플레이어(조사관) */
const C1_INTRO=[
 {who:'지아',t:'여기가… 탐라 수사국 맞죠? 제발 도와주세요. 아빠가 사흘 전부터 연락이 안 돼요.',btn:'진정하시고, 처음부터 말씀해 주세요.'},
 {who:'지아',t:'저는 한지아예요. 아빠 한도현은 30년 동안 제주의 신화를 모아 온 해설사고요. 나흘 뒤 열리는 「설문대할망」 특별전의 자문위원이기도 해요.',btn:'그런데요?'},
 {who:'지아',t:'사흘 전 밤에 전화가 왔어요. "도록에 누가 손을 댔다. 이야기가 달라졌다." 그러고는 전화가 끊겼어요. 휴대폰은 꺼져 있고, 집에는 이 노트만 남아 있었어요.',btn:'노트를 보여 주시겠습니까?'},
 {who:'지아',t:'노트에는 제주 네 곳의 이름만 있어요. 조천 관곶, 물장오리오름, 한라산 영실, 산방산. 그리고 마지막 장에 이렇게 적혀 있어요. "이야기를 지우는 사람이 있다."',btn:'(노트를 받아 든다)'},
 {who:'나',t:'이야기를 지우는 사람이라… 아버님이 그 네 곳에서 만난 분들이 있을 겁니다. 현장 증거와 증언을 모아 사건 보드에 이어 붙이면 누가, 왜, 어디로 사라졌는지 보일 거예요.',btn:'(고개를 끄덕인다)'},
 {who:'감귤 조수',t:'안녕하세요, 조사관님! 조수 감귤이에요. 단서 카드 두 장을 이어서 숨은 사실을 풀어 보세요. 틀려도 벌점은 없어요. 막히면 힌트를 드릴게요. 쓴 횟수는 기록에 남는답니다!',btn:'든든하군. 잘 부탁해.'},
 {who:'지아',t:'개막까지 나흘뿐이에요. 아빠를 꼭 찾아 주세요. 그리고 그 사람이 누구든… 이야기를 바꾼 이유를 알고 싶어요.',btn:'수사를 시작한다'}
];
const C1_OUTRO=[
 {who:'지아',t:'아빠! … 정말 해녀 할머니 쉼터에 계셨어요. 교정쇄 원본도 무사하고요. 몸이 많이 상하셨지만 괜찮대요.',btn:'다행입니다.'},
 {who:'지아',t:'민 이사님은 후원사 눈치를 보다 이야기를 시원하게 고쳤대요. 아빠는 이본까지 그대로 싣자고 했고요. 전시 문구는 전승 그대로 되돌리기로 했어요.',btn:'이야기는 지워지지 않았군요.'},
 {who:'지아',t:'이야기가 이렇게 소중한 거였다니. 아빠가 걸어 다닌 곳들을 저도 직접 가 보고 싶어요!',btn:'결과와 여행 코스를 받는다'}
];


/* =====================================================================
   사건 제2호 「영등할망의 소라」 — 초안 (모든 인물·사건은 가상. 영등할망 전승은 공개 전 출처 확인 필요)
   ===================================================================== */
const C2_EV={
 E1:{t:'영등할망의 입도',x:'영등할망은 음력 2월 초하루에 한림읍 귀덕리 복덕개 포구로 들어온다고 전한다. 마을에서는 이날 포구에서 영등할망을 맞는 굿을 올린다.',s:'구전 설화·영등굿 전승'},
 E2:{t:'영등바람',x:'영등할망이 머무는 2월에는 거센 바람이 분다고 하여 영등바람이라 부른다. 이 무렵에는 배를 띄우거나 물질하는 일을 조심했다고 전한다.',s:'구전 설화·영등굿 전승'},
 E2b:{t:'마을마다 다른 영등 맞이',x:'영등할망을 맞는 날과 방식은 마을마다 조금씩 다르게 전한다. 같은 굿이라도 마을이 쓰는 제기와 절차는 서로 같지 않다.',s:'구전 설화 비교 정리'},
 E3:{t:'해녀와 어부의 굿',x:'영등굿은 바다에서 일하는 해녀와 어부가 한 해의 안전과 풍요를 비는 굿이다. 굿에 쓰는 그릇과 도구는 마을 사람들이 대대로 아껴 쓰는 것이다.',s:'영등굿 전승·마을 기록'},
 E4:{t:'영등할망의 출도',x:'영등할망은 보름께 제주를 떠나 우도 쪽으로 나간다고 전한다. 떠나는 길에도 바람을 일으킨다고 한다.',s:'구전 설화·영등굿 전승'},
 E5:{t:'바다에 씨를 뿌리는 할망',x:'영등할망은 떠나기 전 바다에 소라·전복·미역의 씨를 뿌려 해녀들에게 풍요를 준다고 전한다.',s:'구전 설화·해녀 문화 전승'},
 W1:{t:'포구 해녀의 증언',x:'굿을 사흘 앞둔 어젯밤 마을 당집에 둔 소라 제기가 사라졌다. 자물쇠는 멀쩡했고, 당집 열쇠는 이장과 축제 대행사 서 대표 둘만 가지고 있었다.',s:'증언 청취(가상 인물)'},
 W2:{t:'당 지킴이의 증언',x:'서 대표는 영등바람이 부는 철에 축제 준비를 핑계로 당집 앞을 서성이며 제기를 꺼내 사진을 찍었다. 이장은 열쇠를 서 대표에게 빌려준 적이 있다고 했다.',s:'증언 청취(가상 인물)'},
 W3:{t:'우도 선장의 증언',x:'오늘 새벽 첫 배로 서 대표가 큰 나무 상자를 싣고 우도로 건너왔다. 상자는 우도 항 옆 창고로 옮겨졌다.',s:'증언 청취(가상 인물)'},
 W4:{t:'바닷가 할머니의 증언',x:'서 대표가 소라 제기 사진을 서울 수집가 강 선생에게 보내 값을 흥정하는 통화를 들었다. 진짜는 팔고 축제에는 모조품을 쓰면 모른다는 말도 했다.',s:'증언 청취(가상 인물)'}
};
const C2_LOCS={
 bokdeok:{name:'귀덕 복덕개 포구',tpl:'bokdeok',w:'sang',map:[-9.6,-2.9],npc:[2.4,0,2.4],
   cam:{pos:[0,2.5,10],look:[0,1.4,0]},
   hot:[{kind:'float',look:'sock',p:[6.5,0,-1.5],t:'바람 센 수평선',d:'수평선 위로 바람을 잔뜩 머금은 구름이 흐른다. 영등할망이 바람을 몰고 오는 철이다.'},
        {kind:'sign',look:'banner',p:[-3.4,0,2.6],t:'영등 맞이 안내판',d:'포구 한켠에 영등할망을 맞는 굿 안내판이 서 있다. 들어오는 날짜와 장소가 적혀 있다.',e:'E1',txt:'영등할망\n들어오는 날'}]},
 danggeo:{name:'마을 당 숲길',tpl:'danggeo',w:'dang',map:[-8.0,-1.0],npc:[2.8,0,0.8],
   cam:{pos:[0,2.7,10],look:[0,1.3,0]},
   hot:[{kind:'sign',look:'leafSign',p:[4.8,0,3.4],t:'영등바람 해설판',d:'숲길 입구에 해설판이 있다. 이 철에 부는 거센 바람과 바다 일을 조심하던 풍습이 적혀 있다.',e:'E2',txt:'영등바람\n이야기'},
        {kind:'float',look:'reeds',p:[8,0,-1],t:'한쪽으로 눕는 억새',d:'바람에 풀이 모두 한쪽으로 눕는다. 해설판 귀퉁이에는 마을마다 영등을 맞는 방식이 다르다는 설명이 적혀 있다.',e:'E2b'},
        {kind:'stone',look:'gumjul',p:[-0.6,0,2.2],t:'당집 앞 표지석',d:'조용한 당집 곁에 표지석이 있다. 해녀와 어부가 굿을 올려 온 내력이 새겨져 있다.',e:'E3',txt:'영등굿'}]},
 udo:{name:'우도 항',tpl:'udo',w:'sun',map:[12.6,-3.0],npc:[1.6,0,1.8],
   cam:{pos:[0,2.5,10.5],look:[0,2.4,0]},
   hot:[{kind:'sign',look:'ferry',p:[-3.2,0,3.4],t:'떠나는 길 설명판',d:'포구 곁 설명판에 영등할망이 제주를 떠날 때 우도 쪽으로 나간다는 이야기가 적혀 있다.',e:'E4',txt:'영등할망\n떠나는 길'},
        {kind:'float',look:'skiff',p:[6,0,1.5],t:'흔들리는 배들',d:'바람에 배들이 삐걱거린다. 새벽 첫 배는 벌써 떠난 뒤다.'}]},
 haenyeo:{name:'해녀박물관 앞 바닷가',tpl:'haenyeo',mood:'sea',w:'hae',map:[11.2,-4.1],npc:[1.8,0,1.2],
   cam:{pos:[0,2.7,10],look:[0,2,0]},
   hot:[{kind:'sign',look:'shell',p:[-4.8,0,3.4],t:'해녀 이야기 안내문',d:'바위 앞에 해녀의 물질과, 할망이 바다에 씨를 뿌린다는 이야기를 적은 안내문이 서 있다.',e:'E5',txt:'바다에 뿌린\n씨앗'},
        {kind:'float',look:'tewak',p:[6.5,0,0.5],t:'안개 낀 바다',d:'안개 너머로 파도 소리만 들린다. 숨비소리가 들리는 듯하다.'}]}
};
const C2_WIT={
 sang:{name:'복덕개 포구 상군 해녀',role:'귀덕 포구에서 평생 물질한 상군 해녀',loc:'bokdeok',clue:'W1',st:[
  {t:'영등할망은 바람을 몰고 오는 할망이우다. 이월 초하루에 이 포구로 들어오신다고들 합니다.',p:'그래서 우리는 그날 포구에서 할망을 맞는 굿을 올립니다.'},
  {key:1,t:'굿을 사흘 앞둔 어젯밤에 마을 당집의 소라 제기가 없어졌수다. 자물쇠는 멀쩡했고, 열쇠는 이장님이랑 축제 대행사 서 대표 둘밖에 없다고 합디다.',p:'부순 흔적이 없으니 열쇠로 연 거지요. 그래서 더 놀랐수다.'},
  {t:'소라 제기는 우리 할망의 할망 때부터 쓰던 건데, 마을마다 생김새도 쓰는 법도 다르지요.',p:'다른 마을 걸 가져다 쓸 순 없으니, 이 마을엔 그것 하나뿐이우다.'}]},
 dang:{name:'당 지킴이 할아버지',role:'마을 당집을 돌보는 사람',loc:'danggeo',clue:'W2',st:[
  {t:'당집은 바람 많은 철에 더 살펴야 하우다. 영등바람이 불면 문이 덜컥거리거든.',p:'그러니 이 철엔 동네 사람들도 일 없으면 당집 근처에 잘 안 옵니다.'},
  {key:1,t:'굿 준비한다고 대행사 서 대표가 요 며칠 당집 앞을 서성였수다. 제기를 꺼내 만져 보고 사진도 찍고. 이장님이 열쇠를 빌려줬다더니 그 뒤로 더 자주 오더이다.',p:'외지 사람이라 귀한 줄 모르나 했지요. 지금 생각하면 값을 따지고 있었나 싶어요.'},
  {t:'영등 맞이 풍습은 마을마다 조금씩 달라서, 이웃 마을은 우리 방식이 이상하다고도 하우다.',p:'맞고 틀린 게 아니라 마을마다의 차이지요.'}]},
 sun:{name:'우도 도항선 선장',role:'성산과 우도를 오가는 도항선 선장',loc:'udo',clue:'W3',st:[
  {t:'영등할망이 제주를 떠날 땐 우도 쪽으로 나간다고 하니, 이 철엔 우도 사람들도 바람을 조심하우다.',p:'그래서 우도에는 영등 때 바람 이야기가 많이 남아 있지요.'},
  {key:1,t:'오늘 새벽 첫 배에 서 대표란 사람이 큰 나무 상자를 싣고 탔수다. 어찌나 조심조심 다루는지 기억이 나지. 상자는 우도 항 바로 옆 창고로 들어갑디다.',p:'열쇠를 따로 받아 가는 걸 봤수다. 바람이 세서 배가 몇 번 흔들렸는데도 상자만 붙들고 있더군요.'},
  {t:'바람이 세면 배가 안 뜰 때도 있어서, 영등 철엔 시간표를 꼭 확인하라고 일러 줍니다.',p:'여행 오는 사람들한테도 늘 하는 말이우다.'}]},
 hae:{name:'바닷가 해녀 할머니',role:'하도 바닷가에서 물질을 오래 한 해녀',loc:'haenyeo',clue:'W4',st:[
  {t:'해녀는 숨 한 번에 바다를 다 만난다고 하지요. 영등할망이 씨를 뿌려 줘야 바다가 풍요롭다고 믿었어요.',p:'그래서 굿을 올리며 한 해 물질이 무사하길 빕니다.'},
  {key:1,t:'엊그제 대행사 서 대표가 이 앞에서 전화하는 걸 들었어요. 소라 제기를 찍은 사진을 서울 수집가 강 선생에게 보냈다더군요. 진짜는 팔고 축제엔 모조품을 쓰면 아무도 모른다면서 값을 흥정했어요.',p:'굿 그릇을 팔 생각을 하다니, 해녀로서 속이 상해서 한참 서 있었어요.'},
  {t:'소라와 전복은 우리 밥줄이니, 그 그릇이 물건 값으로만 보이는 게 마음이 아프지요.',p:'그릇엔 사람들 마음이 담겨 있으니까요.'}]}
};
const C2_LINKS=[
 {id:'L1',a:'E1',b:'W1',tag:'언제·어떻게',t:'굿을 앞둔 전날 밤, 열쇠로 열고 가져갔다',x:'영등할망은 초하루에 포구로 들어오고, 마을은 그날 굿을 올립니다. 제기는 굿을 사흘 앞둔 밤에 사라졌는데 자물쇠는 멀쩡했습니다. 부순 것이 아니라 열쇠를 가진 사람이 열었다는 뜻입니다.'},
 {id:'L2',a:'E2',b:'W2',tag:'누가 드나들었나',t:'영등바람 철, 서 대표가 당집을 맴돌았다',x:'이 철에는 바다 일도 조심하고 동네 사람도 당집 근처에 잘 오지 않습니다. 그런데 서 대표는 축제 준비를 핑계로 당집 앞을 서성이며 제기를 찍었고, 열쇠는 이장에게서 빌렸습니다.'},
 {id:'L3',a:'E3',b:'E2b',tag:'단 하나뿐인 그릇',t:'이 마을 제기는 어디서도 구할 수 없다',x:'굿에 쓰는 그릇은 마을이 대대로 아껴 온 도구이고, 마을마다 제기와 절차가 다릅니다. 이 소라 제기는 대신할 것이 없는 단 하나라 아는 사람에게는 값이 큰 물건입니다.'},
 {id:'L4',a:'E4',b:'W3',tag:'어디로 갔나',t:'제기는 새벽 첫 배로 우도에 건너갔다',x:'영등할망이 나가는 길로 전해지는 우도로, 서 대표가 새벽 첫 배에 나무 상자를 싣고 건넜습니다. 상자는 우도 항 옆 창고로 들어갔습니다.'},
 {id:'L5',a:'E5',b:'W4',tag:'왜',t:'수집가에게 팔고 축제에는 모조품을 쓰려 했다',x:'바다에 씨를 뿌려 풍요를 비는 굿의 그릇은 팔 물건이 아닙니다. 서 대표는 사진을 서울 수집가 강 선생에게 보내 값을 흥정했고, 축제에는 모조품을 쓰려 했습니다.'}
];
const C2_ACCUSE=[
 {q:'누가 제기를 가져갔나요?',o:['서 대표 · 축제 대행사 대표, 행사 준비를 핑계로 당집을 드나듦','이장 · 당집 열쇠를 가진 마을 대표, 서 대표에게 열쇠를 빌려줌','강 선생 · 서울의 민속품 수집가, 제기 사진을 받아 본 구매 희망자'],a:0,why:'당집 앞을 맴돌며 제기를 촬영하고, 새벽 첫 배로 상자를 싣고 우도로 간 사람은 서 대표입니다. 이장은 열쇠를 빌려주었을 뿐이고, 강 선생은 현장에 없었습니다.'},
 {q:'왜 가져갔나요?',o:['진품은 수집가에게 팔고 축제에는 모조품을 쓰려고','마을 굿을 망쳐 경쟁 대행사를 곤란하게 하려고','제기를 더 안전하게 보관하려고 옮긴 것'],a:0,why:'서 대표는 진품 사진을 수집가에게 보내 값을 흥정하고, 축제에는 모조품을 쓰면 모른다고 했습니다. 목적은 돈이었습니다.'},
 {q:'제기는 지금 어디에 있나요?',o:['우도 항 바로 옆 창고','귀덕 포구 당집 뒤 창고','성산 선착장 매표소'],a:0,why:'새벽 첫 배로 건너간 상자가 들어간 곳은 우도 항 바로 옆 창고입니다.'}
];
const C2_FACTS=[
 '영등할망은 바람의 신으로, 음력 2월 초하루에 한림읍 귀덕리 복덕개로 들어온다고 전합니다.',
 '영등 철의 거센 바람을 영등바람이라 부르고, 이 무렵 바다 일을 조심했다고 합니다.',
 '영등할망을 맞는 날과 방식은 마을마다 조금씩 다르게 전합니다.',
 '영등굿은 해녀와 어부가 한 해의 안전과 풍요를 비는 굿입니다.',
 '영등할망은 보름께 우도 쪽으로 나간다고 전합니다.',
 '떠나기 전 바다에 소라·전복·미역의 씨를 뿌려 풍요를 준다고 전합니다.'
];
const C2_INTRO=[
 {who:'은비',t:'여기가… 탐라 수사국 맞죠? 우리 마을 영등굿이 사흘 남았는데, 굿에 쓰는 소라 제기가 사라졌어요.',btn:'진정하시고, 처음부터 말씀해 주세요.'},
 {who:'은비',t:'저는 고은비예요. 귀덕 마을 해녀였던 할머니의 손녀고, 이번 영등굿 재현 행사의 진행을 맡았어요. 그 소라 제기는 우리 마을이 백 년 넘게 써 온 거예요.',btn:'언제 없어진 걸 아셨죠?'},
 {who:'은비',t:'어젯밤 당집을 열어 보니 제기가 없었어요. 자물쇠는 멀쩡했고요. 상자 바닥에는 이 메모만 남아 있었어요. "바람은 지나가도 값은 남는다."',btn:'메모를 보여 주시겠습니까?'},
 {who:'은비',t:'메모 뒷면엔 장소가 네 곳 적혀 있어요. 복덕개 포구, 마을 당 숲길, 우도, 해녀박물관 앞 바닷가. 할머니가 영등할망 이야기를 따라 걷던 길이에요.',btn:'(메모를 받아 든다)'},
 {who:'나',t:'영등할망이 걸어간 길이군요. 현장 증거와 증언을 사건 보드에 이어 붙이면 누가, 왜, 어디로 가져갔는지 보일 거예요.',btn:'(고개를 끄덕인다)'},
 {who:'감귤 조수',t:'안녕하세요, 조사관님! 조수 감귤이에요. 단서 카드 두 장을 이어서 숨은 사실을 풀어 보세요. 틀려도 벌점은 없어요. 막히면 힌트를 드릴게요. 쓴 횟수는 기록에 남는답니다!',btn:'든든하군. 잘 부탁해.'},
 {who:'은비',t:'굿은 사흘 뒤예요. 제기를 꼭 찾아 주세요. 그리고 가져간 사람이 왜 그랬는지도 알고 싶어요.',btn:'수사를 시작한다'}
];
const C2_OUTRO=[
 {who:'은비',t:'제기가 우도 창고 안에 그대로 있었어요! 포장이 조금 거칠어졌지만 깨지진 않았대요.',btn:'다행입니다.'},
 {who:'은비',t:'서 대표님은 수집가에게 팔고 모조품으로 굿을 치르려 했대요. 마을에서는 대행사 계약을 다시 살펴보고, 제기는 굿에 다시 쓰기로 했어요.',btn:'그릇이 마을로 돌아갔군요.'},
 {who:'은비',t:'할머니가 걷던 길을 저도 다시 걸어 보고 싶어요. 바람이 잦아드는 날에요!',btn:'결과와 여행 코스를 받는다'}
];
const C2_EVIC={E1:'🌬️',E2:'💨',E2b:'🏘️',E3:'🐚',E4:'⛵',E5:'🌱',W1:'👵',W2:'🧓',W3:'⚓',W4:'👩'};
const C2_PH={E1:'#7a9ab0,#3f5a70',E2:'#8aa0a8,#4a6068',E2b:'#9a8a6a,#5a4a32',E3:'#4a8a9a,#1f4a58',E4:'#6a8ab0,#2f4a70',E5:'#5a9a7a,#2a5a44',W1:'#9a7a8a,#5a3f4d',W2:'#8a9a6a,#46552f',W3:'#6a7a9a,#2f3a55',W4:'#4a8a96,#1f4a55'};

const C1_EVIC={E1:'🧵',E2:'🧺',E2b:'⛰️',E3:'💧',E4:'🗿',E5:'🏔️',W1:'🎣',W2:'🧓',W3:'🧭',W4:'🌊'};
const C1_PH={E1:'#a8794a,#6e4a2a',E2:'#7a9a5a,#4a6a3a',E2b:'#6f9a6a,#3f6a4a',E3:'#4a8aa0,#1f4a64',E4:'#8a8f94,#4a4f54',E5:'#9a7a5a,#5a4632',W1:'#6a8aa0,#2f4a5f',W2:'#8a9a6a,#46552f',W3:'#9a8aa8,#4d4258',W4:'#4a8a96,#1f4a55'};
/* ===== 사건 목록: 사건별 데이터 묶음. useCase(id)가 전역(EV, LOCS 등)에 연결한다 ===== */

/* 보드 카드 한 줄 요약(GIST)과 연결 결과의 시각 자료(VIS). 카드 속 핵심 사실만 짧게, 서로 비교할 수 있는 말로 적는다 */
const C1_GIST={E1:'속옷에 명주 백 통, 한 통이 모자라 다리를 못 놓음',E2:'치마폭의 흙이 새어 오름이 됨',E2b:'오름의 수는 이본마다 다름',E3:'물장오리는 한라산 북쪽에 있는 밑 없는 못',E4:'오백장군 바위는 영실 기암 지대',E5:'한라산 봉우리가 산방산이 됨',
 W1:'도록에는 "열 통이면 족했고 다리 완성"이라 적힘',W2:'마을 사람들이 도록 내용을 그대로 따라 말함',W3:'도록은 오백장군을 산방산 옆이라 적음, 원본은 바다 쪽에 맡김',W4:'교정쇄 원본 끝 장에 고친 사람의 서명 "민"'};
const C1_VIS={
 L1:{a:['📜','전승','명주 백 통 · 다리는 못 놓임'],b:['📕','도록','"열 통이면 족했다" · 다리 완성'],op:'≠',mark:'고쳐 쓴 흔적'},
 L2:{a:['🧺','전승','치마폭 흙이 새어 오름이 됨'],b:['🗣️','마을 사람들','"삽으로 쌓았다" 따라 말함'],op:'➜',mark:'오류가 퍼지는 중'},
 L3:{a:['📕','도록','물장오리 "남쪽" · 오름 수 하나로 단정'],b:['📜','전승','북쪽 · 오름 수는 이본마다 다름'],op:'≠',mark:'이본을 하나로 단정'},
 L4:{a:['🗿','도록의 오류','오백장군이 "산방산 옆"'],b:['🌊','진짜 교정쇄 원본','바다 쪽 믿을 사람에게'],op:'➜',mark:'원본을 숨겼다'},
 L5:{a:['✍️','원본 끝 장 서명','"민"'],b:['👔','도록 최종 승인','민 이사'],op:'=',mark:'고친 사람'}
};
const C2_GIST={E1:'음력 2월 초하루 복덕개 포구로 들어와 굿을 올림',E2:'영등할망이 머무는 2월의 거센 바람',E2b:'마을마다 맞이하는 날·제기·절차가 다름',E3:'굿 그릇은 마을 사람들이 대대로 아껴 쓰는 것',E4:'보름께 우도 쪽으로 나가며 바람을 일으킴',E5:'떠나기 전 바다에 소라·전복·미역 씨를 뿌림',
 W1:'굿 사흘 전 밤 당집의 소라 제기 사라짐, 열쇠는 둘뿐',W2:'서 대표가 바람 부는 철 당집 앞을 서성이며 제기를 촬영',W3:'오늘 새벽 서 대표가 큰 나무 상자를 우도로 옮김',W4:'서 대표가 제기 사진으로 수집가와 값을 흥정'};
const C2_VIS={
 L1:{a:['🌬️','전승','초하루 · 포구에서 맞는 굿'],b:['🗝️','사건','굿 전날 밤 · 열쇠 가진 사람은 둘'],op:'➜',mark:'열쇠로 열었다'},
 L2:{a:['💨','영등바람 철','당집 앞을 서성임'],b:['📸','서 대표','제기를 꺼내 사진 촬영'],op:'➜',mark:'미리 살폈다'},
 L3:{a:['🐚','마을마다 다른 제기','절차·그릇이 서로 다름'],b:['🏺','굿 그릇','대대로 아껴 쓰는 것'],op:'=',mark:'단 하나뿐인 그릇'},
 L4:{a:['⛵','영등할망의 출도','우도 쪽으로 나감'],b:['📦','나무 상자','새벽 첫 배로 우도 창고에'],op:'➜',mark:'우도로 갔다'},
 L5:{a:['🌱','풍요의 상징','소라 · 전복 · 미역'],b:['💰','수집가 흥정','진짜는 팔고 모조품을 씀'],op:'➜',mark:'왜 가져갔나'}
};
const CASES={
 c1:{id:'c1',no:1,tag:'CASE 001',code:'탐라-001',title:'사라진 해설사',blurb:'전시 도록이 바뀌고, 해설사가 사라졌다.',
   client:'한지아 (실종된 한도현 해설사의 딸)',req:'실종 사건 · 전시 도록 변조 의혹',
   slip:'의뢰인 <b>한지아</b> · 아버지 한도현 해설사가 사흘 전 사라짐.<br>전시 도록이 누군가에 의해 <b>바뀐 정황</b>. 현장 증거와 증언을 모아 <b>누가·왜·어디</b>를 밝힐 것.',
   places:'제주 네 곳',resNote:'한 해설사의 노트 · 되찾은 설문대할망 이야기',resRoute:'한 해설사가 걸었던 길을 따라',
   topic:'한 선생 일',plead:'한 선생을 꼭 찾아 주시오.',keyHint:'한 선생님의 행적이 담긴 말',seek:'한 선생님을 본 사람일지도 몰라요!',
   route:['gwangot','mul','youngsil','sanbang'],courseTheme:'설문대할망 이야기 길',courseIntro:'도록이 바뀐 걸 알아챈 한 해설사의 발자취를 사건 순서대로 따라가는 코스야. 단서를 찾던 곳에 직접 서 보면 이야기가 훨씬 또렷해져!',GIST:C1_GIST,VIS:C1_VIS,EV:C1_EV,LOCS:C1_LOCS,WIT:C1_WIT,LINKS:C1_LINKS,ACCUSE:C1_ACCUSE,FACTS:C1_FACTS,INTRO:C1_INTRO,OUTRO:C1_OUTRO,EVIC:C1_EVIC,PH:C1_PH},
 c2:{id:'c2',no:2,tag:'CASE 002',code:'탐라-002',title:'영등할망의 소라',blurb:'굿을 사흘 앞두고, 마을의 소라 제기가 사라졌다. (초안)',
   client:'고은비 (귀덕 마을 영등굿 재현 행사 진행자)',req:'도난 사건 · 영등굿 소라 제기 분실',
   slip:'의뢰인 <b>고은비</b> · 마을 영등굿을 사흘 앞두고 당집의 <b>소라 제기</b>가 사라짐.<br>자물쇠는 멀쩡함. 현장 증거와 증언을 모아 <b>누가·왜·어디</b>를 밝힐 것.',
   places:'제주 네 곳',resNote:'영등할망 이야기 노트 · 되찾은 영등 이야기',resRoute:'영등할망이 걸어간 길을 따라',
   topic:'제기 일',plead:'제기를 꼭 찾아 주시오.',keyHint:'사라진 제기의 행방이 담긴 말',seek:'제기를 본 사람일지도 몰라요!',
   route:['bokdeok','udo','haenyeo'],courseTheme:'영등할망 바람 길',courseIntro:'영등할망을 맞는 포구에서 시작해, 떠나는 섬을 거쳐, 바다 사람들의 삶을 만나는 코스야. 사건 속 이야기를 따라 걸어 봐!',GIST:C2_GIST,VIS:C2_VIS,EV:C2_EV,LOCS:C2_LOCS,WIT:C2_WIT,LINKS:C2_LINKS,ACCUSE:C2_ACCUSE,FACTS:C2_FACTS,INTRO:C2_INTRO,OUTRO:C2_OUTRO,EVIC:C2_EVIC,PH:C2_PH}
};
/* 제3·4호는 자리만 잡아 둠 (업데이트 준비 중) */
CASES.c3={id:'c3',no:3,tag:'CASE 003',title:'업데이트 준비 중',blurb:'새로운 사건이 곧 찾아옵니다.',soon:true};
CASES.c4={id:'c4',no:4,tag:'CASE 004',title:'업데이트 준비 중',blurb:'새로운 사건이 곧 찾아옵니다.',soon:true};
let CASE,EV,LOCS,WIT,LINKS,ACCUSE,FACTS,INTRO,OUTRO,EVIC,PH;
let LOCNAME={},evLoc={},CLOC={};
var mapBuilt=false;
function useCase(id){
  CASE=CASES[id]||CASES.c1;
  ({EV,LOCS,WIT,LINKS,ACCUSE,FACTS,INTRO,OUTRO,EVIC,PH}=CASE);
  LOCNAME={};evLoc={};CLOC={};
  Object.values(LOCS).forEach(l=>{l.hot.forEach(h=>{if(h.e){LOCNAME[h.e]=l.name;evLoc[h.e]=l.name}});LOCNAME[WIT[l.w].clue]=WIT[l.w].name;CLOC[WIT[l.w].clue]=l.name;l.hot.forEach(h=>{if(h.e)CLOC[h.e]=l.name})});
  const set=(i,h)=>{const e=document.getElementById(i);if(e)e.innerHTML=h};
  const g=document.getElementById('game');if(g)g.style.setProperty('--ctag',`'${CASE.tag} ▸ '`);
  set('fTab',`CASE No.${String(CASE.no).padStart(3,'0')} · ${CASE.title}`);set('slipTxt',CASE.slip);
  set('rcpTitle','사건 접수증 · '+CASE.title);set('rcpCode',CASE.code);set('rcpClient',CASE.client);set('rcpReq',CASE.req);
  set('goal1',`${CASE.places}을 돌며 <b>증거</b>를 찾고, 만난 사람의 <b>증언</b>을 수첩에 적는다.`);
  set('bTot',LINKS.length);set('rhNote','■ '+CASE.resNote);set('rhRoute','■ '+CASE.resRoute);
  if(mapBuilt)buildPins();
}
useCase('c1');

/* =====================================================================
   상태
   ===================================================================== */
let S,profile;
function freshRun(id){return {caseId:id||(typeof CASE!=='undefined'&&CASE?CASE.id:'c1'),ev:[],links:[],hints:0,mistakes:0,hot:{},hl:{},heard:{},loc:null,solved:false,intro:false,sec:0}}
S=freshRun();profile={name:'',xp:0,cases:{}};
function persist(){return SaveService.save({profile,run:S})}
const ALL=()=>Object.keys(EV).length;
function hasF(){return true}
function witDone(w){return S.ev.includes(WIT[w].clue)}

/* ===== 말소리: 동물의 숲처럼 글자마다 짧고 높은 "삑삑" 소리 (작은 볼륨, 사람마다 높낮이가 다름) ===== */
let VOICE_ON=localStorage.getItem('tamra_voice')!=='off';
function voicePitch(who){let h=0;for(const c of String(who||''))h=(h*31+c.charCodeAt(0))%997;return 1+(h%100)/100*.7} // 사람마다 고정된 목소리 높낮이 (1.0~1.7배)
function blip(ch,who,n){
  if(!VOICE_ON||!ch||/[\s.,!?…~"'“”()·\-—]/.test(ch))return;
  if(n%2)return;                       // 두 글자에 한 번만 → 빠르게 재잘거리는 느낌
  try{
    AC=AC||new (window.AudioContext||window.webkitAudioContext)();
    if(AC.state==='suspended')AC.resume();
    const base=who==='감귤 조수'?620:300,code=ch.charCodeAt(0);
    const f=base*voicePitch(who)*(1+((code%7)-3)*.07);  // 글자마다 음이 살짝 달라짐
    const o=AC.createOscillator(),g=AC.createGain(),t=AC.currentTime;
    o.type='triangle';o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*1.18,t+.045);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(Math.max(.0002,.035*vm('voice')),t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+.06);
    o.connect(g);g.connect(AC.destination);o.start(t);o.stop(t+.07);
  }catch(e){}
}
function toggleVoice(){VOICE_ON=!VOICE_ON;localStorage.setItem('tamra_voice',VOICE_ON?'on':'off');renderSettings();if(VOICE_ON)blip('가','감귤 조수',0)}

/* =====================================================================
   배경음악(BGM): 파일 없이 브라우저가 직접 연주하는 잔잔한 곡. 장소마다 분위기가 다르다.
   - 소리는 아주 작게(대화·심문 중에는 더 작게), 같은 화음이 천천히 돌아 지루하지 않게 한다.
   - 장면이 바뀌면 이전 곡이 1.8초에 걸쳐 사라지고 새 곡이 들어온다.
   ===================================================================== */
let BGM_ON=localStorage.getItem('tamra_bgm')!=='off';
const BASE_VOL=.34; // 배경음 전체 크기 (효과음·말소리보다 한참 작게)
const MOODS={
 /* 사무실·타이틀: 느린 재즈 느와르 */
 noir:{bpm:68,root:50,swing:.22,bars:1,sc:[0,3,5,7,10],
   prog:[[0,3,7,10,14],[5,8,12,15],[8,12,15,19],[7,11,14,17]],
   pad:{w:'triangle',v:.018,att:.5,cut:900},bass:{p:['r',null,'t',null,'f',null,'t',null],w:'sine',v:.10,oct:-12},hat:.012,bell:{pr:.07,v:.03,oct:24},space:.3},
 /* 지도: 호기심 가득한 가벼운 걸음 */
 map:{bpm:98,root:48,bars:1,sc:[0,2,4,7,9],
   prog:[[0,4,7,12],[9,12,16,19],[5,9,12,17],[7,11,14,19]],
   pad:{w:'sine',v:.014,att:.3,cut:1400},arp:{p:[0,2,1,2,0,2,1,3],w:'triangle',v:.05,oct:24,dec:.22},bass:{p:['r',null,null,'f',null,null,'r',null],w:'triangle',v:.07,oct:-12},bell:{pr:.05,v:.025,oct:36},space:.25},
 /* 바닷가: 잔잔한 파도와 하프 */
 sea:{bpm:60,root:52,bars:1,sc:[0,2,4,7,9],
   prog:[[0,4,7,11,14],[9,12,16,19],[5,9,12,16],[11,15,18,20]],
   pad:{w:'sine',v:.022,att:1.4,cut:1200},arp:{p:[0,null,1,null,2,null,3,null],w:'sine',v:.05,oct:24,dec:.9},bass:{p:['r',null,null,null,null,null,null,null],w:'sine',v:.07,oct:-12,len:6},bell:{pr:.05,v:.02,oct:36},sea:true,space:.45},
 /* 깊은 못: 낮은 울림과 물방울 */
 deep:{bpm:52,root:45,bars:2,sc:[0,3,5,7,10],
   prog:[[0,3,7,12],[1,5,8,13],[0,3,7,12],[8,12,15,19]],
   pad:{w:'sine',v:.024,att:2.2,cut:700},bass:{p:['r',null,null,null,null,null,null,null],w:'sine',v:.09,oct:-12,len:14},drops:{pr:.14,v:.04},bell:{pr:.04,v:.025,oct:36},space:.65},
 /* 높은 산: 넓은 화음과 먼 뿔피리 */
 peak:{bpm:64,root:50,bars:2,sc:[0,2,4,7,9],
   prog:[[0,4,7,12,16],[7,9,14,19],[9,12,16,19],[5,9,12,16]],
   pad:{w:'sawtooth',v:.011,att:1.6,cut:650},bass:{p:['r',null,null,null,null,null,null,null],w:'sine',v:.08,oct:-12,len:12},mel:{pr:.1,v:.035,oct:12,w:'triangle',len:3},space:.5},
 /* 굴사·포구: 맑은 통기타·행드럼 느낌 */
 temple:{bpm:78,root:57,bars:1,sc:[0,3,5,7,10],
   prog:[[0,3,7,12],[3,7,10,15],[10,14,17,22],[7,10,14,19]],
   pad:{w:'sine',v:.012,att:.8,cut:1000},arp:{p:[0,1,2,1,3,2,1,2],w:'sine',v:.055,oct:12,dec:.5},bass:{p:['r',null,null,null,'f',null,null,null],w:'sine',v:.06,oct:-12},bell:{pr:.06,v:.025,oct:24},space:.5},
 /* 증언 청취: 낮은 맥박과 긴장 */
 inquiry:{bpm:76,root:50,bars:1,sc:[0,3,5,7,10],
   prog:[[0,3,7,12],[8,12,15],[5,8,12],[7,11,14]],
   pad:{w:'triangle',v:.011,att:.6,cut:600},bass:{p:['r',null,'r',null,'r',null,'r',null],w:'sine',v:.07,oct:-12,len:1},bell:{pr:.04,v:.022,oct:24},space:.35},
 /* 사건 해결 */
 result:{bpm:88,root:53,bars:1,sc:[0,2,4,7,9],
   prog:[[0,4,7,12,16],[9,12,16],[5,9,12,17],[7,11,14]],
   pad:{w:'triangle',v:.016,att:.4,cut:1500},arp:{p:[0,1,2,3,2,1,2,1],w:'triangle',v:.045,oct:24,dec:.3},bass:{p:['r',null,'f',null,'r',null,'f',null],w:'triangle',v:.07,oct:-12},bell:{pr:.08,v:.03,oct:36},space:.3}
};
const TPLMOOD={gwangot:'sea',mul:'deep',youngsil:'peak',sanbang:'temple',bokdeok:'sea',danggeo:'deep',udo:'sea',haenyeo:'sea'};
const mf=m=>440*Math.pow(2,(m-69)/12);
let BG=null; // {master,delay,run:{name,bus,...},step,next,timer,noise}
function moodWanted(){
  const r=$('pRes');if(r&&r.classList.contains('on'))return 'result';
  if(typeof EX!=='undefined'&&EX)return 'inquiry';
  if(!CUR)return 'noir';
  if(CUR.id==='office')return 'noir';
  if(CUR.id==='map')return 'map';
  const L=LOCS[CUR.id];return L?(L.mood||TPLMOOD[L.tpl||CUR.id]||'map'):'map';
}
function bgmInit(){
  if(BG)return;
  AC=AC||new (window.AudioContext||window.webkitAudioContext)();
  const master=AC.createGain();master.gain.value=0;
  const comp=AC.createDynamicsCompressor();comp.threshold.value=-24;comp.ratio.value=4;
  master.connect(comp);comp.connect(AC.destination);
  const dl=AC.createDelay(1.5);dl.delayTime.value=.42;const fb=AC.createGain();fb.gain.value=.4;
  const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=2200;
  dl.connect(lp);lp.connect(fb);fb.connect(dl);lp.connect(master);
  const nb=AC.createBuffer(1,AC.sampleRate*2,AC.sampleRate),d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  BG={master,delay:dl,run:null,step:0,next:0,noise:nb,timer:setInterval(bgmTick,90)};
}
function bgmEnter(name){
  const m=MOODS[name],t=AC.currentTime;
  if(BG.run){const o=BG.run;o.bus.gain.cancelScheduledValues(t);o.bus.gain.setTargetAtTime(0,t,.55);setTimeout(()=>{try{o.stop&&o.stop();o.bus.disconnect();o.send.disconnect()}catch(e){}},3500)}
  const bus=AC.createGain();bus.gain.value=0;bus.gain.setTargetAtTime(1,t,.6);bus.connect(BG.master);
  const send=AC.createGain();send.gain.value=m.space||.3;bus.connect(send);send.connect(BG.delay);
  const run={name,m,bus,send,stop:null};
  if(m.sea){ // 파도 소리: 느리게 오르내리는 부드러운 잡음
    const s=AC.createBufferSource();s.buffer=BG.noise;s.loop=true;
    const f=AC.createBiquadFilter();f.type='lowpass';f.frequency.value=520;
    const g=AC.createGain();g.gain.value=.012;
    const l=AC.createOscillator();l.frequency.value=.09;const lg=AC.createGain();lg.gain.value=.01;l.connect(lg);lg.connect(g.gain);
    s.connect(f);f.connect(g);g.connect(bus);s.start();l.start();
    run.stop=()=>{try{s.stop();l.stop()}catch(e){}};
  }
  BG.run=run;BG.step=0;BG.next=t+.15;
}
function bnote(run,m,midi,t,dur,o){
  const osc=AC.createOscillator(),g=AC.createGain(),f=AC.createBiquadFilter();
  osc.type=o.w||'sine';osc.frequency.value=mf(midi);if(o.det)osc.detune.value=o.det;
  f.type='lowpass';f.frequency.value=o.cut||3000;
  const a=o.att||.01,v=o.v||.03;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+a);
  g.gain.setTargetAtTime(0,t+Math.max(a,dur*(o.hold||.5)),o.rel||dur*.3);
  osc.connect(f);f.connect(g);g.connect(run.bus);osc.start(t);osc.stop(t+dur*2.2+.3);
}
function bgmStep(run,step,t,sd){
  const m=run.m,bars=m.bars||1,per=8*bars,ci=Math.floor(step/per)%m.prog.length,ch=m.prog[ci],ri=step%8;
  const base=m.root,sw=(m.swing&&ri%2)?m.swing*sd:0;t+=sw;
  if(step%per===0&&m.pad){const d=per*sd*1.08;ch.forEach((c,i)=>bnote(run,m,base+c,t,d,{w:m.pad.w,v:m.pad.v,att:m.pad.att,cut:m.pad.cut,det:(i%2?5:-5),hold:.75,rel:d*.18}))}
  if(m.bass){const k=m.bass.p[ri];if(k){const off=k==='r'?ch[0]:k==='f'?ch[0]+7:k==='t'?(ch[1]||ch[0]):ch[0]+12;
    bnote(run,m,base+off+(m.bass.oct||0),t,(m.bass.len||2)*sd,{w:m.bass.w,v:m.bass.v,att:.02,cut:500,hold:.7})}}
  if(m.arp){const k=m.arp.p[ri];if(k!=null){bnote(run,m,base+ch[k%ch.length]+(m.arp.oct||12),t,m.arp.dec||.3,{w:m.arp.w,v:m.arp.v,att:.006,cut:2600,hold:.05,rel:(m.arp.dec||.3)*.45})}}
  if(m.hat&&ri%2){const s=AC.createBufferSource();s.buffer=BG.noise;const f=AC.createBiquadFilter();f.type='highpass';f.frequency.value=6500;const g=AC.createGain();
    g.gain.setValueAtTime(m.hat,t);g.gain.exponentialRampToValueAtTime(.0001,t+.05);s.connect(f);f.connect(g);g.connect(run.bus);s.start(t,Math.random(),.08)}
  if(m.bell&&Math.random()<m.bell.pr){const n=m.sc[Math.floor(Math.random()*m.sc.length)];bnote(run,m,base+n+(m.bell.oct||24),t,2.2,{w:'sine',v:m.bell.v,att:.005,hold:.02,rel:.7})}
  if(m.drops&&Math.random()<m.drops.pr){const n=m.sc[Math.floor(Math.random()*m.sc.length)];bnote(run,m,base+n+36,t,.6,{w:'sine',v:m.drops.v,att:.004,hold:.02,rel:.12})}
  if(m.mel&&step%2===0&&Math.random()<m.mel.pr){const n=m.sc[Math.floor(Math.random()*m.sc.length)];bnote(run,m,base+n+(m.mel.oct||12),t,(m.mel.len||2)*sd*2,{w:m.mel.w,v:m.mel.v,att:.5,cut:1400,hold:.6,rel:1.2})}
}
function bgmTick(){
  if(!BG||!BGM_ON||AC.state!=='running'){return}
  const want=moodWanted();
  if(!BG.run||BG.run.name!==want)bgmEnter(want);
  const duck=(($('dlg')&&$('dlg').classList.contains('on'))||(typeof EX!=='undefined'&&EX))?.5:1;
  BG.master.gain.setTargetAtTime(BASE_VOL*vm('bgm')*duck,AC.currentTime,.2);
  const run=BG.run,sd=60/run.m.bpm/2;
  if(BG.next<AC.currentTime-.5)BG.next=AC.currentTime+.05; // 탭이 멈췄다 돌아온 경우 따라잡지 않는다
  while(BG.next<AC.currentTime+.4){bgmStep(run,BG.step,BG.next,sd);BG.step++;BG.next+=sd}
}
function bgmStart(){
  if(!BGM_ON)return;
  try{bgmInit();if(AC.state==='suspended')AC.resume()}catch(e){}
}
function toggleBgm(){
  BGM_ON=!BGM_ON;localStorage.setItem('tamra_bgm',BGM_ON?'on':'off');
  renderSettings();
  if(BGM_ON)bgmStart();else if(BG){BG.master.gain.setTargetAtTime(0,AC.currentTime,.2);BG.run=null}
}
/* ===== 설정 창 (톱니바퀴): 말소리·배경음 켜기/끄기와 볼륨 ===== */
const SETROWS=[['voice','💬 말소리','글자마다 나는 삑삑 소리'],['bgm','🎵 배경음','장소마다 바뀌는 배경 음악'],['sfx','🔔 효과음','벨·딩동 같은 짧은 소리']];
function openSettings(){renderSettings();$('pSet').classList.add('on')}
function renderSettings(){
  const el=$('setBody');if(!el)return;
  el.innerHTML=SETROWS.map(([k,t,d])=>{
    const on=k==='voice'?VOICE_ON:k==='bgm'?BGM_ON:true,tog=k==='sfx'?'<span></span>':`<button class="btn tgl ${on?'':'off'}" onclick="${k==='voice'?'toggleVoice()':'toggleBgm()'}">${on?'켜짐':'꺼짐'}</button>`;
    return `<div class="srow ${on?'':'dim'}"><div class="slab"><b>${t}</b><small>${d}</small></div>${tog}<input type="range" min="0" max="100" step="5" value="${VOL[k]}" aria-label="${t} 볼륨" oninput="setVol('${k}',this.value,false)" onchange="setVol('${k}',this.value,true)" ${on?'':'disabled'}><span class="sval" id="sv_${k}">${VOL[k]}%</span></div>`;
  }).join('');
}
function setVol(k,v,commit){
  VOL[k]=+v;const s=$('sv_'+k);if(s)s.textContent=VOL[k]+'%';
  try{localStorage.setItem('tamra_vol',JSON.stringify(VOL))}catch(e){}
  if(k==='bgm'&&BG&&AC)BG.master.gain.setTargetAtTime(BASE_VOL*vm('bgm'),AC.currentTime,.1);
  if(k==='voice'&&commit)blip('가','감귤 조수',0);   // 놓았을 때 들어 보기
  if(k==='sfx'&&commit)sfx('ding');
}
['pointerdown','keydown','touchstart'].forEach(ev=>document.addEventListener(ev,bgmStart,{passive:true}));
document.addEventListener('visibilitychange',()=>{if(!AC)return;if(document.hidden)AC.suspend();else if(BGM_ON||true)AC.resume()});

/* =====================================================================
   3D 기반: 렌더러, 월드, 카메라 리그, 피킹
   ===================================================================== */
const root=$('game');
const renderer=new THREE.WebGLRenderer({antialias:true});
/* 성능: 해상도 비율은 1.5까지, 느려지면 자동으로 낮춘다. 그림자는 가벼운 방식 */
let PR=Math.min(window.devicePixelRatio||1,1.5);
renderer.setPixelRatio(PR);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
root.insertBefore(renderer.domElement,root.firstChild);
const canvas=renderer.domElement;
function resize(){
  const w=root.clientWidth,h=root.clientHeight,a=w/h;renderer.setSize(w,h,false);
  /* 세로 화면에서는 가로 시야를 유지하도록 세로 시야각을 넓힌다 */
  Object.values(WORLDS).forEach(x=>{
    const b=x.fovBase||55,f=a<16/9?Math.min(100,2*Math.atan(Math.tan(b*Math.PI/360)*(16/9)/a)*180/Math.PI):b;
    x.cam.aspect=a;x.cam.fov=f;x.cam.updateProjectionMatrix();
  });
}
window.addEventListener('resize',resize);window.addEventListener('orientationchange',()=>setTimeout(resize,200));

const WORLDS={};let CUR=null;
function mkWorld(id,bg,fog){
  const scene=new THREE.Scene();
  scene.background=bg;
  if(fog)scene.fog=new THREE.Fog(fog[0],fog[1],fog[2]);
  const cam=new THREE.PerspectiveCamera(55,16/9,.1,300);
  const w={id,scene,cam,pick:[],upd:[],
    base:{pos:V3(0,2,8),look:V3(0,1,0)},cp:V3(0,2,8),cl:V3(0,1,0),
    yaw:0,pit:0,tyaw:0,tpit:0,shake:0,drag:true,sway:.05};
  WORLDS[id]=w;return w;
}
function setCam(w,pos,look,snap){
  w.base.pos.set(...pos);w.base.look.set(...look);
  if(snap){w.cp.copy(w.base.pos);w.cl.copy(w.base.look)}
}
const tmpS=new THREE.Spherical(),UP=V3(0,1,0);
function updateWorld(w,t,dt){
  const k=1-Math.pow(.002,dt);
  w.cp.lerp(w.base.pos,k);w.cl.lerp(w.base.look,k);
  if(!pointer.down&&!w.orbit){w.tyaw*=Math.pow(.15,dt);w.tpit*=Math.pow(.15,dt)}
  w.yaw+=(w.tyaw-w.yaw)*Math.min(1,dt*10);w.pit+=(w.tpit-w.pit)*Math.min(1,dt*10);
  const off=w.cp.clone().sub(w.cl);
  tmpS.setFromVector3(off);tmpS.radius*=w.zoom||1;tmpS.theta+=w.yaw+Math.sin(t*.25)*w.sway*.3;tmpS.phi=clamp(tmpS.phi+w.pit+Math.sin(t*.31)*w.sway*.1,w.orbit?.2:.35,w.orbit?1.5:1.6);
  off.setFromSpherical(tmpS);
  w.cam.position.copy(w.cl).add(off);
  if(w.shake>0){w.cam.position.x+=(Math.random()-.5)*w.shake;w.cam.position.y+=(Math.random()-.5)*w.shake;w.shake=Math.max(0,w.shake-dt*1.6)}
  w.cam.lookAt(w.cl);
  w.upd.forEach(f=>f(t,dt));
}
let last=performance.now(),qSum=0,qN=0,qWait=0;
/* 자동 품질: 평균 프레임 시간이 길면 해상도 비율을 한 단계씩(0.25) 내린다 (최소 1.0) */
function autoQuality(ms){
  if(ms>250||ms<=0){qSum=qN=0;return}            // 탭 전환·장면 생성으로 인한 끊김은 제외
  if(qWait>0){qWait--;return}
  qSum+=ms;qN++;
  if(qN>=90){const avg=qSum/qN;qSum=qN=0;
    if(avg>19&&PR>1){PR=Math.max(1,PR-.25);renderer.setPixelRatio(PR);resize();qWait=60}}
}
function loop(now){
  requestAnimationFrame(loop);
  autoQuality(now-last);
  const dt=Math.min(.05,(now-last)/1000);last=now;const t=now/1000;
  runTweens(dt);
  if(CUR){updateWorld(CUR,t,dt);renderer.render(CUR.scene,CUR.cam)}
}
function showWorld(id,snap){qWait=45;CUR=WORLDS[id];if(snap){CUR.cp.copy(CUR.base.pos);CUR.cl.copy(CUR.base.look)}resize()}

/* 트윈 */
const tweens=[];
function tw(dur,fn,done){tweens.push({t:0,dur,fn,done})}
function runTweens(dt){
  for(let i=tweens.length-1;i>=0;i--){const x=tweens[i];x.t+=dt;const p=clamp(x.t/x.dur,0,1);x.fn(p);
    if(p>=1){tweens.splice(i,1);x.done&&x.done()}}
}
const ease=p=>p<.5?2*p*p:1-Math.pow(-2*p+2,2)/2;

/* 포인터 / 피킹 */
const pointer={down:false,x:0,y:0,sx:0,sy:0,moved:false};
const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
function pickAt(cx,cy){
  if(!CUR)return null;
  const r=canvas.getBoundingClientRect();
  ndc.set((cx-r.left)/r.width*2-1,-((cy-r.top)/r.height)*2+1);
  ray.setFromCamera(ndc,CUR.cam);
  const hits=ray.intersectObjects(CUR.pick,true);
  for(const h of hits){let o=h.object;while(o){if(o.userData&&o.userData.pick)return Object.assign({},o.userData.pick,{point:h.point});o=o.parent}}
  return null;
}
canvas.style.touchAction='none';
const ptrs=new Map();let pinch0=0,zoom0=1;
canvas.addEventListener('pointerdown',e=>{
  pointer.down=true;pointer.moved=false;pointer.sx=pointer.lx=pointer.x=e.clientX;pointer.sy=pointer.ly=pointer.y=e.clientY;try{canvas.setPointerCapture(e.pointerId)}catch(_){}
  ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(ptrs.size===2){const [a,b]=[...ptrs.values()];pinch0=Math.hypot(a.x-b.x,a.y-b.y)||1;zoom0=(CUR&&CUR.zoom)||1;pointer.moved=true}
});
canvas.addEventListener('pointermove',e=>{
  if(ptrs.has(e.pointerId))ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(ptrs.size===2){ /* 두 손가락 확대·축소 (지도) */
    if(CUR&&CUR.orbit){const [a,b]=[...ptrs.values()],d=Math.hypot(a.x-b.x,a.y-b.y)||1;CUR.zoom=clamp(zoom0*pinch0/d,.5,1.3)}
    return;
  }
  if(pointer.down&&CUR&&CUR.drag){
    const dx=e.clientX-pointer.sx,dy=e.clientY-pointer.sy;
    if(Math.abs(dx)+Math.abs(dy)>5)pointer.moved=true;
    if(CUR.fp&&CUR.follow){
      if(pointer.moved){CUR.fy+=(e.clientX-pointer.lx)*.006;CUR.fpit=clamp(CUR.fpit-(e.clientY-pointer.ly)*.004,-.6,.6);canvas.style.cursor='grabbing'}
    }else if(CUR.orbit){
      // 지도: 놓아도 그대로 유지되는 넓은 회전 (좌우 약 ±90°, 위아래 틸트)
      if(pointer.moved){CUR.tyaw=clamp(CUR.tyaw-(e.clientX-pointer.lx)*.008,-6.4,6.4);CUR.tpit=clamp(CUR.tpit-(e.clientY-pointer.ly)*.005,-.5,.45);canvas.style.cursor='grabbing'}
    }else{CUR.tyaw=clamp(-dx*.004,-.6,.6);CUR.tpit=clamp(dy*.003,-.25,.25)}
    pointer.lx=e.clientX;pointer.ly=e.clientY;
  }else if(!pointer.down){const pk=pickAt(e.clientX,e.clientY);canvas.style.cursor=(pk&&pk.type!=='ground')?'pointer':(CUR&&CUR.orbit?'grab':'default')}
});
canvas.addEventListener('wheel',e=>{
  if(!CUR||!CUR.orbit)return;e.preventDefault();
  CUR.zoom=clamp((CUR.zoom||1)*(e.deltaY>0?1.08:.92),.5,1.3);
},{passive:false});
canvas.addEventListener('pointercancel',e=>{ptrs.delete(e.pointerId);pointer.down=false});
canvas.addEventListener('pointerup',e=>{
  const wasPinch=ptrs.size>=2;ptrs.delete(e.pointerId);if(wasPinch){pointer.down=false;pointer.moved=true;return}
  pointer.down=false;if(CUR&&CUR.orbit)canvas.style.cursor='grab';
  if(!pointer.moved){const p=pickAt(e.clientX,e.clientY);if(p&&CUR&&CUR.onPick)CUR.onPick(p)}
});

/* =====================================================================
   3D 빌더 (로우폴리)
   ===================================================================== */
function M(c,o){return new THREE.MeshStandardMaterial(Object.assign({color:c,flatShading:true,roughness:.92,metalness:0},o||{}))}
/* 매끄러운 구: 사람 머리와 감귤 조수에만 사용 (나머지는 로우폴리 유지) */
function sphS(r,c,x,y,z,sx,sy,sz,o,det){return sph(r,c,x,y,z,sx,sy,sz,Object.assign({flatShading:false},o||{}),det===undefined?3:det)}
function mesh(geo,mat,x,y,z){const m=new THREE.Mesh(geo,mat);m.position.set(x||0,y||0,z||0);m.castShadow=true;m.receiveShadow=true;return m}
function box(w,h,d,c,x,y,z,o){return mesh(new THREE.BoxGeometry(w,h,d),M(c,o),x,y,z)}
function cyl(rt,rb,h,c,x,y,z,seg,o){return mesh(new THREE.CylinderGeometry(rt,rb,h,seg||8),M(c,o),x,y,z)}
function cone(r,h,c,x,y,z,seg,o){return mesh(new THREE.ConeGeometry(r,h,seg||7),M(c,o),x,y,z)}
function sph(r,c,x,y,z,sx,sy,sz,o,det){const m=mesh(new THREE.IcosahedronGeometry(r,det===undefined?1:det),M(c,o),x,y,z);m.scale.set(sx||1,sy||1,sz||1);return m}
function textTex(text,w,h,bg,fg,size){
  const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
  if(bg){g.fillStyle=bg;g.fillRect(0,0,w,h)}
  g.fillStyle=fg||'#f6ecd2';g.font=`500 ${size||56}px "Pretendard Variable",Pretendard,"Malgun Gothic","Apple SD Gothic Neo",sans-serif`;g.textAlign='center';g.textBaseline='middle';
  const ls=text.split('\n');ls.forEach((l,i)=>g.fillText(l,w/2,h/2+(i-(ls.length-1)/2)*(size||56)*1.2));
  const t=new THREE.CanvasTexture(c);return t;
}
function gradTex(top,bot){
  const c=document.createElement('canvas');c.width=4;c.height=256;const g=c.getContext('2d');
  const gr=g.createLinearGradient(0,0,0,256);gr.addColorStop(0,top);gr.addColorStop(1,bot);g.fillStyle=gr;g.fillRect(0,0,4,256);
  return new THREE.CanvasTexture(c);
}
function labelSprite(text,scale){
  const c=document.createElement('canvas');c.width=512;c.height=96;const g=c.getContext('2d');
  const tex=new THREE.CanvasTexture(c);
  const draw=(t,border,bg)=>{
    g.clearRect(0,0,512,96);
    g.fillStyle=bg||'rgba(15,10,6,.78)';g.beginPath();g.roundRect?g.roundRect(4,8,504,80,30):g.rect(4,8,504,80);g.fill();
    g.strokeStyle=border||'#d9a94a';g.lineWidth=4;g.stroke();
    g.fillStyle='#f6ecd2';g.font='500 40px "Pretendard Variable",Pretendard,"Malgun Gothic",sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(t,256,50);
    tex.needsUpdate=true;
  };
  draw(text);
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false}));
  s.scale.set(scale||3,(scale||3)*96/512,1);s.renderOrder=10;s.userData.set=draw;return s;
}
function lights(w,o){
  w.scene.add(new THREE.HemisphereLight(o.sky,o.ground,o.hemi));
  const d=new THREE.DirectionalLight(o.sun,o.sunI);d.position.set(...o.sunPos);d.castShadow=true;
  d.shadow.mapSize.set(1024,1024);const c=d.shadow.camera;c.left=-18;c.right=18;c.top=18;c.bottom=-18;c.near=1;c.far=80;
  w.scene.add(d);return d;
}

/* 사람 (+z 방향을 바라봄) */
function person(o){
  const g=new THREE.Group(),skin=o.skin||0xe9c7a0;
  g.add(cyl(.27,.31,.78,o.legs||0x2f3440,0,.39,0));
  g.add(cyl(.3,.27,.85,o.body||0x456b7a,0,1.12,0,8));
  const hg=new THREE.Group();hg.position.set(0,1.82,0);g.add(hg);
  hg.add(sphS(.3,skin,0,0,0,1,1.08,1));
  [-.11,.11].forEach(x=>hg.add(sphS(.035,0x1a1a1a,x,.03,.27,1,1.3,1,{},2)));
  hg.add(box(.13,.018,.02,0x8a4a3a,0,-.11,.28));
  const hat=o.hat;
  if(hat==='straw'){hg.add(cyl(.62,.62,.05,0xc9a665,0,.22,0,14));hg.add(cyl(.28,.32,.2,0xd8b878,0,.33,0,10))}
  if(hat==='white'){hg.add(sphS(.3,0xf2f2f2,0,.16,-.1,1.02,.72,1.0));hg.add(box(.16,.12,.06,0xf2f2f2,0,-.2,.24))}
  if(hat==='scarf'){hg.add(sphS(.32,0x1d3a66,0,.1,-.03,1.03,.8,1.03));hg.add(sphS(.1,0x1d3a66,0,.1,-.36,1,1,1,{},2))}
  if(hat==='cap'){hg.add(sphS(.32,0x3f6b3a,0,.1,-.02,1.03,.75,1.03));hg.add(box(.4,.04,.28,0x3f6b3a,0,.06,.3))}
  if(hat==='hair'){hg.add(sphS(.33,0x1c1714,0,.06,-.06,1.05,1,1.05));hg.add(box(.42,.65,.2,0x1c1714,0,-.3,-.25))}
  const mk=(x)=>{const p=new THREE.Group();p.position.set(x,1.45,0);p.add(box(.13,.62,.13,o.body||0x456b7a,0,-.28,0));p.add(sph(.08,skin,0,-.62,0,1,1,1,{},0));g.add(p);return p};
  g.userData.armL=mk(-.4);g.userData.armR=mk(.4);g.userData.head=hg;
  if(o.extra)o.extra(g);
  g.traverse(m=>{if(m.isMesh){m.castShadow=true}});
  return g;
}
function animPerson(g,t,talk){
  const h=g.userData.head;
  h.rotation.y=Math.sin(t*.7)*.12;h.position.y=1.82+Math.sin(t*1.6)*.012;
  if(talk){h.rotation.x=Math.sin(t*14)*.05;h.position.y+=Math.abs(Math.sin(t*9))*.03;g.userData.armR.rotation.z=.5+Math.sin(t*6)*.25}
  else{h.rotation.x*=.9;g.userData.armR.rotation.z*=.9}
  g.userData.armL.rotation.z=Math.sin(t*1.2)*.04;
}
function tree(x,z,s,seed){
  const g=new THREE.Group();s=s||1;
  g.add(cyl(.12*s,.16*s,1.2*s,0x6b4a2a,0,.6*s,0,6));
  g.add(cone(.8*s,1.5*s,0x3f7a45,0,1.7*s,0,7));g.add(cone(.6*s,1.2*s,0x4d8f52,0,2.4*s,0,7));
  g.position.set(x,0,z);return g;
}
function rock(x,z,s,c){const m=sph(1,c||0x6e6a64,x,.4*s,z,s,s*.7,s*.9);m.rotation.y=Math.random()*6;return m}
function ocean(w,y,sx,sz,col){
  const g=new THREE.PlaneGeometry(sx,sz,36,36);g.rotateX(-Math.PI/2);
  const m=mesh(g,M(col,{roughness:.35,transparent:true,opacity:.92}),0,y,0);m.castShadow=false;
  const p=g.attributes.position,base=Float32Array.from(p.array);
  w.upd.push(t=>{for(let i=0;i<p.count;i++){const x=base[i*3],z=base[i*3+2];p.array[i*3+1]=Math.sin(x*.5+t*1.2)*.09+Math.cos(z*.4+t*.9)*.08}p.needsUpdate=true;g.computeVertexNormals()});
  w.scene.add(m);return m;
}
function cloud(x,y,z,s){const g=new THREE.Group();[[0,0,0,1],[.9,-.1,.2,.8],[-.9,-.15,0,.75],[.3,.35,0,.7]].forEach(a=>g.add(sph(a[3]*s,0xffffff,a[0]*s,a[1]*s,a[2]*s,1.3,.7,1,{flatShading:false,transparent:true,opacity:.85,emissive:0x444444})));g.position.set(x,y,z);return g}


/* 단서 지점 모양: 장소마다 다르게 보이도록 look 이름으로 고른다 (각 6개 안팎의 도형만 사용해 가볍게) */
function faceTex(g,txt,w,h,y,z,bg,fg,size){
  const f=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:textTex(txt,512,Math.round(512*h/w),bg,fg,size||48)}));
  f.position.set(0,y,z);g.add(f);return f;
}
const LOOKS={
  /* ----- 사건 1호 ----- */
  scope(g,h){ // 관곶: 수평선을 보는 망원경
    [[-.35,0,.3],[.35,0,.3],[0,0,-.4]].forEach(a=>{const l=cyl(.04,.04,1.5,0x3a3a40,a[0]*.5,.75,a[2]*.5,5);l.rotation.z=-a[0]*.5;l.rotation.x=a[2]*.3;g.add(l)});
    const t=cyl(.14,.1,1.2,0x2f4a6a,0,1.55,0,10);t.rotation.x=Math.PI/2-.35;g.add(t);
    g.add(cyl(.17,.17,.12,0xd9a94a,0,1.55,.5,10));return 2.5},
  signRoof(g,h){ // 관곶: 작은 지붕 달린 안내판
    g.add(box(.12,1.7,.12,0x5a3d22,-.8,.85,0));g.add(box(.12,1.7,.12,0x5a3d22,.8,.85,0));
    g.add(box(1.5,.95,.08,0x8a6a40,0,1.45,0));faceTex(g,h.txt||h.t,1.4,.85,1.45,.05,'#7a5a36','#f6ecd2');
    const r=box(2.1,.1,.7,0x3a2a1a,0,2.05,0);r.rotation.z=.08;g.add(r);return 2.8},
  flag(g,h){ // 물장오리: 오름 능선 표지 깃대
    g.add(cyl(.05,.07,3.2,0xcdb98a,0,1.6,0,6));const c=box(1.1,.7,.03,0x3f7a5a,.58,2.8,0);g.add(c);g.add(sph(.1,0xd9a94a,0,3.25,0,1,1,1,{},0));
    g.add(cyl(.28,.38,.3,0x77746c,0,.15,0,6));g.userData.fl=c;return 3.8},
  signTwin(g,h){ // 물장오리: 두 기둥에 매단 해설판
    g.add(box(.14,1.9,.14,0x4a5a3a,-.8,.95,0));g.add(box(.14,1.9,.14,0x4a5a3a,.8,.95,0));
    g.add(box(1.8,.12,.14,0x4a5a3a,0,1.85,0));g.add(box(1.4,.9,.06,0x7a8a5a,0,1.35,0));faceTex(g,h.txt||h.t,1.3,.8,1.35,.04,'#5a6a40','#f6ecd2');return 2.7},
  cairn(g,h){ // 물장오리: 돌탑 표지석
    [[.7,0],[.55,.55],[.42,1.0],[.3,1.35]].forEach((a,i)=>g.add(sph(a[0],0x77746c,(i%2?.06:-.05),a[1]+a[0]*.5,0,1,.7,1,{},0)));
    g.add(box(.7,.4,.06,0x4a4a46,0,.4,.55));faceTex(g,h.txt||h.t,.64,.34,.4,.59,'#4a4a46','#f6ecd2',72);return 2.1},
  slate(g,h){ // 영실: 바위에 기대 세운 검은 석판
    g.add(sph(.9,0x6a6e70,0,.45,-.2,1.2,.7,.8,{},0));const b=box(1.3,.95,.1,0x2f3438,0,1.25,.25);b.rotation.x=-.18;g.add(b);
    const f=faceTex(g,h.txt||h.t,1.2,.85,1.25,.31,'#2f3438','#e8e0c8');f.rotation.x=-.18;return 2.3},
  lamp(g,h){ // 영실: 안개 속 걸이 등불
    g.add(cyl(.06,.08,2.6,0x4a3a2a,0,1.3,0,6));g.add(box(.9,.07,.07,0x4a3a2a,.4,2.55,0));
    const l=box(.32,.46,.32,0xffd890,.8,2.2,0,{emissive:0xffa840,emissiveIntensity:.9});g.add(l);g.add(cone(.3,.2,0x3a2a1a,.8,2.55,0,4));g.userData.fl=l;return 3.2},
  signCliff(g,h){ // 산방: 둥근 윗면의 석제 해설판
    g.add(box(1.4,1.6,.4,0x9a8a70,0,.8,0));const a=cyl(.7,.7,.4,0x9a8a70,0,1.6,0,14);a.rotation.x=Math.PI/2;g.add(a);
    faceTex(g,h.txt||h.t,1.1,.9,1.05,.21,'#7a6a52','#f6ecd2');return 2.8},
  buoy(g,h){ // 산방: 해안에 올라온 부표
    g.add(sph(.55,0xd8482f,0,.6,0,1,1.1,1,{},1));g.add(cyl(.56,.56,.22,0xf2eadb,0,.6,0,12));g.add(cyl(.06,.06,.7,0x333333,0,1.35,0,6));g.add(sph(.1,0xffd56a,0,1.75,0,1,1,1,{},0));
    g.add(sph(.7,0x6a6a62,.9,.3,.3,1,.5,.8,{},0));return 2.4},
  /* ----- 사건 2호 ----- */
  sock(g,h){ // 복덕개: 바람 자루
    g.add(cyl(.05,.07,3.4,0xcfcfcf,0,1.7,0,6));const s1=cone(.3,1.4,0xf08a2a,.7,3.2,0,8),s2=cone(.22,.7,0xffffff,1.15,3.2,0,8);
    s1.rotation.z=-Math.PI/2;s2.rotation.z=-Math.PI/2;g.add(s1);g.add(s2);g.userData.fl=s1;return 4.0},
  banner(g,h){ // 복덕개: 영등 맞이 현수막
    g.add(box(.14,2.6,.14,0x5a3d22,-.95,1.3,0));g.add(box(.14,2.6,.14,0x5a3d22,.95,1.3,0));g.add(box(2.1,.1,.1,0x5a3d22,0,2.55,0));
    g.add(box(1.7,1.7,.03,0x24406a,0,1.6,0));faceTex(g,h.txt||h.t,1.6,1.6,1.6,.03,'#24406a','#f6ecd2',64);return 3.2},
  leafSign(g,h){ // 당집 숲: 가지에 걸린 목판
    g.add(cyl(.14,.2,2.8,0x4a3a2a,-.7,1.4,0,6));g.add(box(1.5,.1,.1,0x4a3a2a,0,2.6,0));
    [-.5,.5].forEach(x=>g.add(cyl(.01,.01,.5,0x888888,x,2.3,0,4)));g.add(box(1.3,.8,.07,0x7a5a36,0,1.8,0));faceTex(g,h.txt||h.t,1.2,.7,1.8,.04,'#7a5a36','#f6ecd2');
    g.add(cone(.35,.5,0x3a6a3a,.8,2.8,0,6));return 3.2},
  reeds(g,h){ // 당집 숲: 한쪽으로 눕는 억새 무더기
    const r=rng(5);for(let i=0;i<10;i++){const c=cone(.05,1.3+r()*.7,0xcbb26a,(r()-.5)*.9,.7,(r()-.5)*.6,4);c.rotation.z=-.5-r()*.25;g.add(c)}
    g.add(sph(.5,0x6a6a60,-.2,.2,.3,1,.5,.8,{},0));return 2.0},
  gumjul(g,h){ // 당집 숲: 금줄을 두른 표지석
    g.add(box(.9,1.3,.5,0x6a6a62,0,.65,0));g.add(sph(.45,0x6a6a62,0,1.3,0,1,.5,.6,{},0));
    const rp=mesh(new THREE.TorusGeometry(.5,.035,5,18),M(0xc9b27a),0,.95,0);rp.rotation.x=Math.PI/2;rp.scale.set(1,1.15,1);g.add(rp);
    [-.35,0,.35].forEach(x=>g.add(box(.08,.28,.02,0xffffff,x,.78,.3)));faceTex(g,h.txt||h.t,.8,.45,.6,.26,'#5a5a52','#f6ecd2',72);return 2.1},
  ferry(g,h){ // 우도 항: 선착장 말뚝 안내판
    g.add(cyl(.18,.22,1.0,0x4a4a46,0,.5,0,8));g.add(box(.14,1.9,.14,0x5a3d22,-.1,.95,-.5));g.add(box(1.5,.9,.06,0xf2eadb,-.1,1.7,-.5));faceTex(g,h.txt||h.t,1.4,.8,1.7,-.46,'#f2eadb','#1f3a5a');
    const ring=mesh(new THREE.TorusGeometry(.28,.07,6,14),M(0xd8482f),.75,1.4,-.4);g.add(ring);return 2.8},
  skiff(g,h){ // 우도 항: 육지로 올라와 있는 작은 배
    g.add(box(2.4,.35,.95,0x2f5a7a,0,.45,0));const b=box(.5,.5,.9,0x2f5a7a,1.35,.65,0);g.add(b);g.add(box(2.4,.08,1.0,0xf2eadb,0,.66,0));
    g.add(cyl(.05,.05,1.6,0x4a3a22,-.3,1.3,0,5));g.add(box(.04,1.1,.9,0xf2eadb,-.2,1.5,0));return 2.5},
  shell(g,h){ // 해녀박물관: 소라 장식 안내판
    g.add(box(.14,1.5,.14,0x6a4a2a,-.7,.75,0));g.add(box(.14,1.5,.14,0x6a4a2a,.7,.75,0));g.add(box(1.7,.9,.07,0x3f6a7a,0,1.35,0));faceTex(g,h.txt||h.t,1.6,.8,1.35,.04,'#3f6a7a','#f6ecd2');
    const sh=cone(.3,.7,0xf2d8b8,0,1.95,.08,8);sh.rotation.x=.4;g.add(sh);g.add(sph(.28,0xf2d8b8,0,1.85,.2,1,1,1,{},0));return 2.8},
  tewak(g,h){ // 해녀박물관: 해녀의 테왁과 망사리
    g.add(sph(.55,0xf0661c,0,.55,0,1,.85,1,{},1));g.add(cyl(.14,.14,.1,0x2f2f2f,0,1.0,0,8));
    const net=mesh(new THREE.IcosahedronGeometry(.5,1),new THREE.MeshBasicMaterial({color:0xe8e0c8,wireframe:true}),.35,.2,.4);net.scale.set(1,1.2,1);g.add(net);
    g.add(sph(.6,0x6a6a62,-.9,.15,.3,1,.4,.8,{},0));return 2.0},
};

/* 조사 지점(핫스팟) */
function addHotspot(w,key,h){
  const g=new THREE.Group();g.position.set(...h.p);
  const lookFn=h.look&&LOOKS[h.look];
  const hasBody=!!lookFn||h.kind==='sign'||h.kind==='stone';
  let top=1.9;
  if(lookFn){top=lookFn(g,h)}
  else if(h.kind==='sign'){
    g.add(box(.12,1.6,.12,0x5a3d22,0,.8,0));
    const board=box(1.5,.95,.08,0x8a6a40,0,1.65,0);g.add(board);
    const face=new THREE.Mesh(new THREE.PlaneGeometry(1.4,.85),new THREE.MeshBasicMaterial({map:textTex(h.txt||h.t,512,300,'#7a5a36','#f6ecd2',48)}));
    face.position.set(0,1.65,.05);g.add(face);top=2.6;
  }
  else if(h.kind==='stone'){
    g.add(box(.9,1.2,.45,0x77746c,0,.6,0));
    const face=new THREE.Mesh(new THREE.PlaneGeometry(.8,.5),new THREE.MeshBasicMaterial({map:textTex(h.txt||h.t,256,160,'#77746c','#2a2824',64)}));
    face.position.set(0,.75,.24);g.add(face);top=1.9;
  }
  const dia=mesh(new THREE.OctahedronGeometry(.2),new THREE.MeshStandardMaterial({color:0xffd56a,emissive:0xffb52a,emissiveIntensity:.9,flatShading:true}),0,top,0);
  g.add(dia);
  const ring=mesh(new THREE.TorusGeometry(.38,.02,6,24),new THREE.MeshBasicMaterial({color:0xffe9a8,transparent:true,opacity:.7}),0,top,0);g.add(ring);
  const hit=new THREE.Mesh(new THREE.SphereGeometry(hasBody?1.1:.9),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));hit.position.y=hasBody?1:top;g.add(hit);
  g.userData.pick={type:'hot',key,i:h._i};g.userData.dia=dia;g.userData.ring=ring;g.userData.top=top;
  w.upd.push(t=>{dia.position.y=top+Math.sin(t*2+h.p[0])*.08;dia.rotation.y=t*1.5;ring.position.y=dia.position.y;ring.rotation.x=Math.PI/2+Math.sin(t)*.3;ring.scale.setScalar(1+Math.sin(t*3)*.12)});
  if(g.userData.fl){const f=g.userData.fl,r0=f.rotation.y,p0=f.rotation.z;w.upd.push(t=>{f.rotation.y=r0+Math.sin(t*3+h.p[0])*.18;f.rotation.z=p0+Math.sin(t*4)*.04})}
  w.scene.add(g);w.pick.push(g);w.hots=w.hots||{};w.hots[key]=g;
  return g;
}
function markHotDone(g){
  g.userData.dia.material.color.set(0x7fe0a0);g.userData.dia.material.emissive.set(0x2fa05a);g.userData.ring.visible=false;
}

/* ===== 감귤 조수 캐릭터 (조수 모자) ===== */
function gamModel(){
  const g=new THREE.Group();
  g.add(sphS(.4,0xf59b1f,0,.44,0,1.05,.92,1.05,{roughness:.5},4));
  const stem=cyl(.025,.03,.1,0x4a6a2a,0,.83,0,10,{flatShading:false});g.add(stem);
  const leaf=cone(.1,.34,0x3f9a3f,.1,.9,0,12,{flatShading:false});leaf.rotation.z=-.9;g.add(leaf);
  [-.14,.14].forEach(x=>{g.add(sphS(.06,0xffffff,x,.5,.33,1,1.2,.6,{},2));g.add(sphS(.032,0x111111,x,.5,.37,1,1.2,.6,{},2))});
  const sm=new THREE.Mesh(new THREE.TorusGeometry(.09,.017,10,24,Math.PI),M(0x7a2a10,{flatShading:false}));sm.position.set(0,.4,.37);sm.rotation.z=Math.PI;g.add(sm);
  [-.2,.2].forEach(x=>g.add(sphS(.05,0xff7a5a,x,.4,.34,1,.7,.4,{},2)));
  // 조수 모자(탐정 캡)
  const hat=new THREE.Group();hat.position.set(0,.74,0);hat.rotation.z=.12;
  hat.add(sphS(.3,0x7a5a36,0,.04,0,1.05,.55,1.05));hat.add(box(.38,.035,.22,0x5e4426,0,-.01,.28));hat.add(cyl(.31,.31,.05,0x3a2a18,0,-.02,0,12));
  hat.add(box(.09,.09,.02,0xd9a94a,0,.02,.32));g.add(hat);
  g.add(sphS(.09,0x7a4a20,-.16,.03,.14,1,.6,1.3,{},2));g.add(sphS(.09,0x7a4a20,.16,.03,.14,1,.6,1.3,{},2));
  const hit=new THREE.Mesh(new THREE.SphereGeometry(.7),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));hit.position.y=.5;g.add(hit);
  g.userData.pick={type:'gam'};
  return g;
}
function addGam(w,x,y,z,s,faceY){
  const g=gamModel();g.scale.setScalar(s);g.position.set(x,y,z);g.rotation.y=faceY||0;
  w.scene.add(g);w.pick.push(g);w.gam=g;
  w.upd.push(t=>{g.position.y=y+Math.abs(Math.sin(t*2.4))*.07*s;g.rotation.z=Math.sin(t*2.4)*.05});
  return g;
}

/* =====================================================================
   월드 1: 탐정 사무소
   ===================================================================== */
function buildOffice(){
  const w=mkWorld('office',new THREE.Color(0x0e0b0a),[0x0e0b0a,6,22]);
  const s=w.scene;
  s.add(new THREE.AmbientLight(0x8a7a70,.85));s.add(new THREE.HemisphereLight(0x8aa0d0,0x4a3020,.45));
  // 바닥, 벽
  const floorTex=(()=>{const c=document.createElement('canvas');c.width=256;c.height=256;const g=c.getContext('2d');for(let i=0;i<8;i++){g.fillStyle=i%2?'#6b4a2e':'#5f4128';g.fillRect(0,i*32,256,32);g.fillStyle='#00000030';g.fillRect(0,i*32,256,2)}const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(3,3);return t})();
  const floor=mesh(new THREE.PlaneGeometry(9,8),new THREE.MeshStandardMaterial({map:floorTex,roughness:.8}),0,0,0.2);floor.rotation.x=-Math.PI/2;floor.castShadow=false;s.add(floor);
  const wallC=0x4a352a;
  s.add(box(9,4.2,.2,wallC,0,2.1,3.6));              // 뒤
  s.add(box(9,4.2,.2,wallC,0,2.1,-4));                // 앞(카메라 뒤)
  s.add(box(.2,4.2,8,wallC,-4.4,2.1,0));              // 왼
  s.add(box(.2,4.2,8,wallC,4.4,2.1,0));               // 오른
  s.add(box(9,.15,8,0x2a1f18,0,4.2,0));               // 천장
  s.add(box(9,.9,.1,0x2b1f17,0,.45,3.48));s.add(box(.1,.9,8,0x2b1f17,4.3,.45,0));s.add(box(.1,.9,8,0x2b1f17,-4.3,.45,0));
  // 창문 (뒤쪽 벽, 비 오는 밤 풍경)
  const winTex=(()=>{const c=document.createElement('canvas');c.width=512;c.height=384;const g=c.getContext('2d');
    const gr=g.createLinearGradient(0,0,0,384);gr.addColorStop(0,'#0b1430');gr.addColorStop(1,'#2a3358');g.fillStyle=gr;g.fillRect(0,0,512,384);
    const r=rng(5);for(let i=0;i<70;i++){g.fillStyle=['#ffd88a','#ffb35a','#9cc7ff'][i%3]+'cc';g.beginPath();g.arc(r()*512,230+r()*150,2+r()*4,0,7);g.fill()}
    g.fillStyle='#0a0f22';for(let i=0;i<9;i++){const x=i*60,h=60+r()*110;g.fillRect(x,384-h,50,h)}
    for(let i=0;i<9;i++){const x=i*60,h=60+r()*110;g.fillStyle='#ffd88a88';for(let j=0;j<3;j++)g.fillRect(x+8+j*14,384-h+10+r()*30,6,8)}
    return new THREE.CanvasTexture(c)})();
  const win=new THREE.Mesh(new THREE.PlaneGeometry(3.4,2.4),new THREE.MeshBasicMaterial({map:winTex}));win.position.set(0,2.2,3.48);s.add(win);
  [[0,3.45,3.6,.12],[0,.97,3.6,.12]].forEach(a=>s.add(box(3.6,a[3],.14,0x2b1f17,a[0],a[1],3.45)));
  s.add(box(.12,2.5,.14,0x2b1f17,-1.75,2.2,3.45));s.add(box(.12,2.5,.14,0x2b1f17,1.75,2.2,3.45));s.add(box(.06,2.4,.1,0x2b1f17,0,2.2,3.44));s.add(box(3.4,.06,.1,0x2b1f17,0,2.2,3.44));
  // 빗방울(창문 유리)
  const N=260,rp=new Float32Array(N*3),r2=rng(9);for(let i=0;i<N;i++){rp[i*3]=(r2()-.5)*3.3;rp[i*3+1]=1.05+r2()*2.3;rp[i*3+2]=3.42}
  const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.BufferAttribute(rp,3));
  s.add(new THREE.Points(rg,new THREE.PointsMaterial({color:0xbcd8ff,size:.05,transparent:true,opacity:.8})));
  w.upd.push((t,dt)=>{const a=rg.attributes.position;for(let i=0;i<N;i++){a.array[i*3+1]-=dt*(.8+(i%5)*.35);if(a.array[i*3+1]<1.05)a.array[i*3+1]=3.4}a.needsUpdate=true});
  // 간판
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(2.6,.55),new THREE.MeshBasicMaterial({map:textTex('耽羅 搜査局',512,110,'#1d1510','#d9a94a',64)}));sign.position.set(0,3.7,3.47);s.add(sign);
  // 책상
  const desk=new THREE.Group();desk.add(box(2.6,.12,1.2,0x5a3a22,0,.78,0));[[-1.2,-.5],[1.2,-.5],[-1.2,.5],[1.2,.5]].forEach(a=>desk.add(box(.1,.75,.1,0x3a2616,a[0],.38,a[1])));
  desk.add(box(2.4,.3,.9,0x4b2f1c,0,.55,0));desk.position.set(0,0,-.2);s.add(desk);
  desk.add(box(.6,.02,.42,0xf0e6cc,-.6,.85,.1).rotateY(.2));desk.add(box(.6,.02,.42,0xe6dbbd,-.5,.87,.05).rotateY(-.1));
  desk.add(cyl(.09,.08,.14,0xb04a30,.5,.92,.3,10));
  const nameplate=new THREE.Mesh(new THREE.PlaneGeometry(.7,.18),new THREE.MeshBasicMaterial({map:textTex('조사관',256,64,'#c9a64e','#1d1510',44)}));nameplate.position.set(0,.9,-.35);nameplate.rotation.y=Math.PI;nameplate.rotation.x=-.2;desk.add(nameplate);
  // 스탠드
  const lamp=new THREE.Group();lamp.add(cyl(.1,.14,.05,0x222222,0,.01,0,10));lamp.add(cyl(.02,.02,.5,0x222222,0,.27,0,6));
  const shade=cone(.2,.2,0xffd9a0,0,.6,0,12,{emissive:0xffaa55,emissiveIntensity:1.2});shade.rotation.x=Math.PI;lamp.add(shade);lamp.position.set(-1,.84,.1);desk.add(lamp);
  const pl=new THREE.PointLight(0xffc98a,1.35,9);pl.position.set(-1,1.45,-.1);pl.castShadow=false;s.add(pl);
  /* 점광원 그림자는 비싸서 끄고, 책상 아래에 부드러운 바닥 그림자를 한 장 깐다 */
  const blob=new THREE.Mesh(new THREE.PlaneGeometry(3.2,1.8),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.32,depthWrite:false}));blob.rotation.x=-Math.PI/2;blob.position.set(0,.013,-.15);s.add(blob);
  w.upd.push(t=>{pl.intensity=1.3+Math.sin(t*9)*.02+Math.sin(t*2.3)*.04});
  const fill=new THREE.PointLight(0x6a86c0,.5,12);fill.position.set(0,2.6,2.8);s.add(fill);
  // 의자(카메라 뒤)
  // 책장 (오른쪽 벽)
  const sh=new THREE.Group();sh.add(box(.5,3,2.6,0x3a2616,0,1.5,0));const r3=rng(21);
  for(let row=0;row<4;row++){for(let i=0;i<9;i++){const bh=.4+r3()*.25;sh.add(box(.3,bh,.2,[0x8a2a2a,0x2a4a6a,0x4a6a3a,0x8a6a2a,0x5a3a6a][Math.floor(r3()*5)],-.05,.35+row*.7+bh/2,-1.1+i*.27))}}
  sh.position.set(4.1,0,.6);s.add(sh);
  // 코르크 보드 (왼쪽 벽) — 사건 카드 + 붉은 실
  const cb=new THREE.Group();cb.add(box(.06,1.5,2.4,0x8a6840,0,0,0));cb.add(box(.04,1.36,2.26,0xb08a58,.03,0,0));
  const r4=rng(33);const cards=[];for(let i=0;i<7;i++){const cc=box(.02,.3+r4()*.1,.4+r4()*.1,0xf6ecd2,.07,(r4()-.5)*.9,(r4()-.5)*1.8);cc.rotation.x=(r4()-.5)*.4;cb.add(cc);cards.push(cc)}
  for(let i=0;i<5;i++){const a=cards[i],b=cards[i+1];const d=a.position.distanceTo(b.position);const th=cyl(.007,.007,d,0xb03020,0,0,0,4);th.position.copy(a.position).lerp(b.position,.5);th.position.x=.09;th.lookAt(b.position.x+.09,b.position.y,b.position.z);th.rotateX(Math.PI/2);cb.add(th)}
  cb.position.set(-4.25,2.1,-.6);s.add(cb);
  // 문 (왼쪽 벽 뒤쪽)
  const doorPivot=new THREE.Group();doorPivot.position.set(-4.25,0,1.6);
  const door=box(.08,2.4,1.1,0x5a3a22,0,1.2,.55);doorPivot.add(door);doorPivot.add(sph(.05,0xd9a94a,.08,1.2,.95,1,1,1,{metalness:.6}));
  s.add(doorPivot);w.door=doorPivot;
  const doorGlow=new THREE.PointLight(0x99aaff,0,8);doorGlow.position.set(-4.6,1.6,2.1);s.add(doorGlow);w.doorGlow=doorGlow;
  s.add(box(.1,2.45,1.2,0x1a1210,-4.32,1.22,2.15).translateZ(0));
  // 러그
  const rug=mesh(new THREE.PlaneGeometry(3.6,2.6),M(0x7a2a24),0,.01,1.6);rug.rotation.x=-Math.PI/2;rug.castShadow=false;s.add(rug);
  // 의뢰인 지아
  const jia=person({body:0xe2b43a,legs:0x2a3350,hat:'hair',extra:g=>{const bag=box(.3,.35,.14,0x7a4a2a,.46,.95,.1);g.add(bag)}});
  jia.position.set(-3.6,0,2.1);jia.rotation.y=Math.PI/2;jia.visible=false;s.add(jia);w.jia=jia;
  w.talk=false;
  w.upd.push((t)=>{if(jia.visible)animPerson(jia,t,w.talk)});
  // 카메라 (책상 뒤 조사관 시점)
  setCam(w,[0,1.62,-2.7],[0,1.45,1.8],true);w.sway=.12;w.drag=true;
  addGam(w,.95,.84,-.45,.75,Math.PI+.25);
  return w;
}

/* =====================================================================
   월드 2: 제주 지도 (3D 지형)
   ===================================================================== */
function hf(x,z){
  const r=Math.hypot(x/14.5,z/7.3),base=1-Math.pow(r,2.1);
  if(base<=0)return -.55;
  const peak=1.9*Math.exp(-(x*x*.035+z*z*.075))*clamp(base*3,0,1);
  const n=(Math.sin(x*1.3)*Math.cos(z*1.1)+Math.sin(x*.5+z*.8)*.6)*.12*clamp(base*3,0,1);
  return Math.max(-.55,base*2.1-.5)+peak+n;
}

/* ===== 지도 꾸미기: 제주 특색 소품 + 바다·하늘 생동감 ===== */
function decorateMap(w){
  const s=w.scene,r=rng(41),land=(x,z)=>hf(x,z);
  const pinsAt=Object.values(CASES).flatMap(c=>c.LOCS?Object.values(c.LOCS).map(l=>l.map):[]);
  const placed=[];
  const free=(x,z,d)=>pinsAt.every(p=>Math.hypot(p[0]-x,p[1]-z)>2.1)&&placed.every(p=>Math.hypot(p[0]-x,p[1]-z)>d);
  const find=(n,lo,hi,d,box0)=>{const out=[];for(let i=0;i<400&&out.length<n;i++){
    const x=box0[0]+r()*(box0[1]-box0[0]),z=box0[2]+r()*(box0[3]-box0[2]),h=land(x,z);
    if(h>lo&&h<hi&&free(x,z,d)){out.push([x,z,h]);placed.push([x,z])}}return out};
  // 돌하르방
  const dolhar=()=>{const g=new THREE.Group(),c=0x77746f;
    g.add(cyl(.17,.22,.46,c,0,.23,0,8));g.add(sph(.2,c,0,.6,0,1,1.05,1));g.add(cyl(.27,.27,.04,0x66635e,0,.74,0,10));g.add(cyl(.17,.2,.13,0x66635e,0,.82,0,10));
    [-.07,.07].forEach(x=>g.add(box(.045,.03,.02,0x222222,x,.62,.19)));g.add(box(.06,.07,.04,0x66635e,0,.56,.2));
    g.add(box(.07,.2,.07,c,-.2,.3,.08));g.add(box(.07,.2,.07,c,.2,.3,.08));
    g.traverse(m=>{if(m.isMesh)m.castShadow=false});g.scale.setScalar(.95);return g};
  find(4,.15,1.2,3.5,[-13,13,-6,6]).forEach(([x,z,h])=>{const d=dolhar();d.position.set(x,h,z);d.rotation.y=r()*6;s.add(d)});
  // 풍력 발전기 (북쪽 해안)
  const rotors=[];
  find(3,.05,.7,2.6,[-4,12,-6.2,-3]).forEach(([x,z,h])=>{const g=new THREE.Group();
    g.add(cyl(.05,.09,1.7,0xf2f2ee,0,.85,0,8));const hub=new THREE.Group();hub.position.set(0,1.72,.1);g.add(hub);
    hub.add(sph(.08,0xffffff,0,0,0,1,1,1,{},0));for(let i=0;i<3;i++){const b=box(.05,.78,.015,0xf8f8f4,0,0,0);b.geometry.translate(0,.4,0);b.rotation.z=i*Math.PI*2/3;b.castShadow=false;hub.add(b)}
    g.position.set(x,h,z);s.add(g);rotors.push(hub)});
  w.upd.push((t,dt)=>rotors.forEach((h,i)=>{h.rotation.z-=dt*(1.2+i*.15)}));
  // 감귤밭: 남쪽 평지에 줄지어
  const gro=find(1,.2,1.0,4,[-5,5,2.6,5])[0];
  if(gro){const [gx,gz]=gro;for(let i=0;i<5;i++)for(let j=0;j<3;j++){const x=gx+(i-2)*.55,z=gz+(j-1)*.7,h=land(x,z);if(h<.1)continue;
    const t=new THREE.Group();t.add(cyl(.02,.03,.18,0x5a3a22,0,.09,0,5));t.add(sph(.15,0x3f8f3f,0,.28,0,1,.9,1,{},0));
    for(let k=0;k<3;k++)t.add(sph(.035,0xf29a1f,Math.sin(k*2.1)*.12,.28+Math.cos(k*3)*.05,Math.cos(k*2.1)*.12,1,1,1,{emissive:0x6a3a00,emissiveIntensity:.3},0));
    t.position.set(x,h,z);s.add(t)}
    // 돌담
    for(let i=0;i<7;i++){const x=gx-1.75+i*.58,h=land(x,gz+1.15);if(h>.08)s.add(box(.56,.12,.12,0x3a3a3a,x,h+.06,gz+1.15))}
    for(let i=0;i<7;i++){const x=gx-1.75+i*.58,h=land(x,gz-1.1);if(h>.08)s.add(box(.56,.12,.12,0x333333,x,h+.06,gz-1.1))}}
  // 유채꽃밭
  find(2,.12,.9,3,[-9,9,-3,5]).forEach(([x,z,h])=>{const g=new THREE.Group();
    const pad=cyl(.8,.8,.03,0xf2d33a,0,0,0,18,{emissive:0x6a5a00,emissiveIntensity:.25});pad.scale.z=.65;pad.castShadow=false;g.add(pad);
    for(let i=0;i<22;i++)g.add(sph(.05,0xffe45a,(r()-.5)*1.4,.06,(r()-.5)*.9,1,1,1,{},0));
    g.position.set(x,h+.03,z);s.add(g)});
  // 초가집 마을
  find(4,.15,1.0,2.2,[-12,12,-4,5.5]).forEach(([x,z,h])=>{const g=new THREE.Group();
    g.add(box(.62,.32,.46,0xcdb98a,0,.16,0));const roof=cone(.52,.34,0xbfa14a,0,.48,0,4);roof.rotation.y=Math.PI/4;roof.scale.z=.8;g.add(roof);g.add(box(.1,.16,.02,0x5a3a22,0,.1,.24));
    g.position.set(x,h,z);g.rotation.y=r()*6;g.traverse(m=>{if(m.isMesh)m.castShadow=false});s.add(g)});
  // 해안선 찾기
  const coast=[];for(let i=0;i<48;i++){const a=i/48*Math.PI*2,dx=Math.cos(a),dz=Math.sin(a)*.55;let t=2;while(t<24&&land(dx*t,dz*t)>.02)t+=.1;coast.push({x:dx*t,z:dz*t,dx,dz,a})}
  // 파도 거품
  const foam=[];coast.forEach((c,i)=>{const f=mesh(new THREE.CylinderGeometry(.38,.38,.01,10),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.5,depthWrite:false}),c.x+c.dx*.15,.04,c.z+c.dz*.15);f.scale.z=.45;f.rotation.y=Math.atan2(c.dx,c.dz);f.castShadow=false;s.add(f);foam.push(f)});
  // 해녀 태왁 (바다에 둥둥)
  const tae=[];[3,11,19,27,35,43].forEach((idx,i)=>{const c=coast[idx],d=1.3+(i%3)*.5,g=new THREE.Group();
    g.add(sph(.15,0xf2822a,0,0,0,1,.75,1,{},0));g.add(sph(.05,0xffffff,0,.08,0,1,1,1,{},0));g.position.set(c.x+c.dx*d,0,c.z+c.dz*d);g.userData.p=i;s.add(g);tae.push(g)});
  w.upd.push(t=>{tae.forEach(g=>{g.position.y=.02+Math.sin(t*1.6+g.userData.p)*.04;g.rotation.z=Math.sin(t*1.2+g.userData.p)*.12});foam.forEach((f,i)=>{const k=(Math.sin(t*1.4+i*.7)+1)/2;f.material.opacity=.15+k*.45;f.position.y=.04})});
  // 돌고래/고래 대신 항해하는 배들
  const sails=[];[[0,1],[2.2,-1],[4.1,1]].forEach(([ph,dir],i)=>{const b=new THREE.Group();b.add(box(1,.2,.4,[0x8a5a32,0x6a4a2a,0x9a6a3a][i],0,.1,0));b.add(cyl(.025,.025,1,0x4a3a22,0,.65,0,5));b.add(box(.55,.7,.02,[0xf4eee0,0xe8d8a8,0xf0f0f0][i],-.05,.7,0));s.add(b);sails.push({b,ph,dir,rx:17+i*1.3,rz:9.3+i*.6,sp:.05+i*.012})});
  w.upd.push(t=>sails.forEach(o=>{const a=o.ph+t*o.sp*o.dir,x=Math.cos(a)*o.rx,z=Math.sin(a)*o.rz;o.b.position.set(x,.03+Math.sin(t*1.3+o.ph)*.05,z);o.b.rotation.y=Math.atan2(-Math.cos(a)*o.rz*o.dir,-Math.sin(a)*o.rx*o.dir);o.b.rotation.x=Math.sin(t*1.1+o.ph)*.05}));
  // 갈매기
  const gulls=[];for(let i=0;i<7;i++){const g=new THREE.Group();const wl=box(.34,.015,.1,0xffffff,-.17,0,0),wr=box(.34,.015,.1,0xffffff,.17,0,0);wl.geometry.translate(-.14,0,0);wr.geometry.translate(.14,0,0);wl.position.set(0,0,0);wr.position.set(0,0,0);g.add(wl,wr,box(.1,.05,.06,0xf4f4f4,0,-.01,0));g.userData={wl,wr,ph:r()*6,rad:4+r()*10,h:3.2+r()*2.4,sp:.18+r()*.15,cz:(r()-.5)*3};g.traverse(m=>{if(m.isMesh)m.castShadow=false});s.add(g);gulls.push(g)}
  w.upd.push(t=>gulls.forEach(g=>{const u=g.userData,a=u.ph+t*u.sp;g.position.set(Math.cos(a)*u.rad*1.4,u.h+Math.sin(t*.8+u.ph)*.2,u.cz+Math.sin(a)*u.rad*.6);g.rotation.y=-a-Math.PI/2;const f=Math.sin(t*7+u.ph)*.5;u.wl.rotation.z=f;u.wr.rotation.z=-f}));
  // 하늘: 구름 더 + 바다 반짝임 입자
  for(let i=0;i<4;i++){const c=cloud(-16+i*9,8+(i%2)*1.5,-9+(i*5%9),1+(i%3)*.3);s.add(c);const sp=.25+i*.08;w.upd.push(t=>{c.position.x=((t*sp+i*11+30)%60)-30})}
  const sp=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(Float32Array.from(Array.from({length:120},()=>[(r()-.5)*40,.06,(r()-.5)*22]).flat()),3)),new THREE.PointsMaterial({color:0xffffff,size:.11,transparent:true,opacity:.65,depthWrite:false}));s.add(sp);
  w.upd.push(t=>{sp.material.opacity=.35+Math.sin(t*2.4)*.3});
}

/* 지도 바깥: 끝없는 바다, 멀리 보이는 한반도(낮은 그래픽), 동서남북 표시. 북쪽은 -z 방향 */
function farSea(w){
  const s=w.scene;
  const out=mesh(new THREE.PlaneGeometry(700,520),M(0x2a7d9c,{roughness:.4}),0,-.05,-150);out.rotation.x=-Math.PI/2;out.castShadow=false;out.receiveShadow=false;s.add(out);
  const haze=0x7fa9a6,haze2=0x6f9a95,F={fog:false,roughness:1};
  const land=new THREE.Group();
  // 낮고 길게 이어진 육지와 먼 산줄기 (전남 해안 쪽 느낌)
  [[-40,-62,16,.2],[-20,-58,18,.22],[0,-60,15,.2],[20,-64,17,.2],[-52,-60,12,.18],[38,-66,14,.18]].forEach(([x,z,r,h])=>land.add(sph(r,haze,x,0,z,1.8,h,.9,F,1)));
  [[-46,-64,5,9],[-30,-66,6,12],[-12,-66,5,8],[8,-68,7,13],[26,-70,5,9],[44,-70,6,10]].forEach(([x,z,r,h])=>{const m=cone(r*2.6,h*.5,haze2,x,h*.25,z,7,F);m.scale.z=.7;land.add(m)});
  land.traverse(m=>{if(m.isMesh){m.castShadow=false;m.receiveShadow=false}});s.add(land);
  const lab=(t,x,y,z,sc)=>{const l=labelSprite(t,sc||2.4);l.position.set(x,y,z);s.add(l);return l};
  lab('한반도 (북쪽)',-8,5.5,-58,16);
  // 동서남북 (바다 위 표지)
  lab('북 ▲',0,1,-11.8,3.2);lab('남 ▼',0,1,12.4,3.2);lab('동 ▶',22,1,0,3.2);lab('◀ 서',-22,1,0,3.2);
}
function buildMap(){
  const w=mkWorld('map',gradTex('#6fb2d8','#d4ecf2'),[0xd4ecf2,28,110]);
  const s=w.scene;lights(w,{sky:0xbfe4ff,ground:0x3a5a40,hemi:.75,sun:0xfff0d0,sunI:.9,sunPos:[10,18,8]});
  const geo=new THREE.PlaneGeometry(34,19,130,76);geo.rotateX(-Math.PI/2);
  const p=geo.attributes.position,col=new Float32Array(p.count*3),r=rng(7);
  for(let i=0;i<p.count;i++){
    const x=p.array[i*3],z=p.array[i*3+2],h=hf(x,z);p.array[i*3+1]=h;
    let c;if(h<.02)c=[.78,.7,.48];else if(h<1.4)c=[.36+r()*.06,.6+r()*.06,.3];else if(h<2.1)c=[.28,.46+r()*.05,.28];else if(h<3.0)c=[.45,.43,.4];else c=[.78,.78,.76];
    col.set(c,i*3);
  }
  geo.setAttribute('color',new THREE.BufferAttribute(col,3));geo.computeVertexNormals();
  const terr=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.95}));terr.receiveShadow=true;terr.castShadow=true;s.add(terr);
  // 바다
  const sea=ocean(w,0,90,60,0x2a7d9c);
  // 오름 소품: 작은 봉우리와 나무
  const tr=rng(14);for(let i=0;i<70;i++){const x=(tr()-.5)*28,z=(tr()-.5)*14,h=hf(x,z);if(h>.35&&h<2.4){const t=tree(x,z,.28+tr()*.12);t.position.y=h-.03;s.add(t)}}
  // 한라산 이름표
  const hl=labelSprite('한라산',2.4);hl.position.set(0,3.6,0);s.add(hl);
  // 구름·배
  const cl1=cloud(-10,7,-4,1.2),cl2=cloud(9,8,2,1.5);s.add(cl1,cl2);
  w.upd.push((t)=>{cl1.position.x=((t*.5+20)%44)-22;cl2.position.x=((t*.35+32)%44)-22});
  const boat=new THREE.Group();boat.add(box(1.2,.25,.5,0x8a5a32,0,.1,0));boat.add(cyl(.03,.03,1.2,0x4a3a22,0,.8,0,5));boat.add(box(.6,.8,.02,0xf4eee0,-.05,.9,0));boat.position.set(-13,0,-5);boat.rotation.y=.5;s.add(boat);
  w.upd.push(t=>{boat.position.y=.05+Math.sin(t*1.3)*.07;boat.rotation.x=Math.sin(t*1.1)*.06});
  farSea(w);
  decorateMap(w);
  buildPins(w);
  // 플레이어 랜턴 토큰
  const tok=new THREE.Group();tok.add(box(.22,.3,.22,0xd24a2e,0,.2,0,{emissive:0xff5a2a,emissiveIntensity:.9}));tok.add(box(.16,.05,.16,0x222222,0,.38,0));
  const tl=new THREE.PointLight(0xffb060,.9,5);tl.position.y=.4;tok.add(tl);
  const mg=gamModel();mg.scale.setScalar(.55);mg.position.set(.55,-.5,.1);mg.userData.pick=null;tok.add(mg);
  tok.position.set(-12.5,.6,5.6);s.add(tok);w.tok=tok;
  w.upd.push(t=>{if(!w.tok.userData.moving)tok.position.y=w.tok.userData.y0+Math.sin(t*2)*.05});
  tok.userData.y0=.6;
  setCam(w,[0,11,13.5],[0,.6,.2],true);w.sway=.02;w.orbit=true;w.zoom=1;
  w.onPick=p=>{if(p.type==='pin')travel(p.k)};
  return w;
}
function buildPins(w){
  w=w||WORLDS.map;const s=w.scene;
  if(w.pins)Object.values(w.pins).forEach(g=>{s.remove(g);const i=w.pick.indexOf(g);if(i>=0)w.pick.splice(i,1)});
  w.pins={};
  w.pinUpd=(w.pinUpd||[]);w.pinUpd.forEach(f=>{const i=w.upd.indexOf(f);if(i>=0)w.upd.splice(i,1)});w.pinUpd=[];
  Object.entries(LOCS).forEach(([k,L])=>{
    const [x,z]=L.map,y=hf(x,z),g=new THREE.Group();g.position.set(x,y,z);
    g.add(cyl(.05,.05,1.5,0x3a2616,0,.75,0,6));
    const flag=box(.8,.45,.04,0xe0a53a,.4,1.25,0,{emissive:0x553300,emissiveIntensity:.4});g.add(flag);
    const ring=mesh(new THREE.TorusGeometry(.5,.04,6,28),new THREE.MeshBasicMaterial({color:0xffe9a8,transparent:true,opacity:.8}),0,.12,0);ring.rotation.x=Math.PI/2;g.add(ring);
    const lab=labelSprite(L.name,3.6);lab.position.set(0,2.2,0);g.add(lab);
    // 자료를 다 못 찾은 곳 표식: 빛기둥 + 떠 있는 보석 + 반짝이
    const beam=mesh(new THREE.CylinderGeometry(.12,.45,7,14,1,true),new THREE.MeshBasicMaterial({color:0xffd56a,transparent:true,opacity:.35,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}),0,3.5,0);beam.castShadow=false;g.add(beam);
    const gem=mesh(new THREE.OctahedronGeometry(.28),new THREE.MeshStandardMaterial({color:0xffd56a,emissive:0xffb52a,emissiveIntensity:1,flatShading:true}),0,3.1,0);gem.castShadow=false;g.add(gem);
    const sp=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(Float32Array.from(Array.from({length:30},(_,i)=>[(Math.sin(i*7.3)*.9),(i/30)*3.4,(Math.cos(i*5.1)*.9)]).flat()),3)),new THREE.PointsMaterial({color:0xfff2b0,size:.12,transparent:true,opacity:.9,depthWrite:false}));g.add(sp);
    const hit=new THREE.Mesh(new THREE.SphereGeometry(1.2),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));hit.position.y=.9;g.add(hit);
    g.userData.pick={type:'pin',k};g.userData.flag=flag;g.userData.ring=ring;g.userData.lab=lab;g.userData.beam=beam;g.userData.gem=gem;g.userData.sp=sp;
    const pf=t=>{flag.rotation.y=Math.sin(t*2+x)*.25;ring.scale.setScalar(1+((t*.8+x)%1)*.8);ring.material.opacity=.8*(1-((t*.8+x)%1));
      if(beam.visible){beam.material.opacity=.28+Math.sin(t*3+x)*.1;gem.position.y=3.1+Math.sin(t*2.4+x)*.15;gem.rotation.y=t*1.6;sp.rotation.y=t*.6;sp.position.y=Math.sin(t*2+x)*.1}};w.upd.push(pf);w.pinUpd.push(pf);
    s.add(g);w.pick.push(g);w.pins[k]=g;
  });
  refreshPins();
}
function locEv(k){const t=LOCS[k].hot.filter(h=>h.e);return [t.filter(h=>S.ev.includes(h.e)).length,t.length]}
/* 상태: new=자료를 다 못 찾음(반짝임) · ask=심문할 차례 · done=완료 */
function pinState(k){
  const [f,t]=locEv(k);
  if(f<t)return 'new';
  if(hasF(LOCS[k].w)&&!witDone(LOCS[k].w))return 'ask';
  return 'done';
}
function refreshPins(){
  const w=WORLDS.map;
  Object.entries(w.pins).forEach(([k,g])=>{
    const st=pinState(k),[f,t]=locEv(k),u=g.userData;
    const col={new:[0xe0a53a,0x553300],ask:[0x4a9ad8,0x103a66],done:[0x6fd08a,0x1a5a30]}[st];
    u.flag.material.color.set(col[0]);u.flag.material.emissive.set(col[1]);
    u.beam.visible=u.gem.visible=u.sp.visible=(st==='new'||st==='ask');
    const bc=st==='ask'?0x7ac0ff:0xffd56a;u.beam.material.color.set(bc);u.gem.material.color.set(bc);u.gem.material.emissive.set(st==='ask'?0x2a6ac0:0xffb52a);u.sp.material.color.set(st==='ask'?0xc8e6ff:0xfff2b0);
    const tag={new:`✦ ${LOCS[k].name} · 자료 ${f}/${t}`,ask:`${LOCS[k].name} · 심문할 차례`,done:`${LOCS[k].name} ✓`}[st];
    u.lab.userData.set(tag,{new:'#ffd56a',ask:'#7ac0ff',done:'#6fd08a'}[st],'rgba(15,10,6,.85)');
  });
}

/* =====================================================================
   조사관(플레이어) 이동: 방향키/WASD + 클릭 이동, Space/E 로 조사
   ===================================================================== */
const keys=new Set();
function hero(){
  const g=new THREE.Group(),skin=0xe9c7a0,coat=0x7a6548;
  const mkLeg=x=>{const p=new THREE.Group();p.position.set(x,.82,0);p.add(box(.2,.8,.22,0x2b2f3a,0,-.4,0));p.add(box(.24,.12,.36,0x1a1612,0,-.82,.06));g.add(p);return p};
  g.userData.legL=mkLeg(-.15);g.userData.legR=mkLeg(.15);
  g.add(cyl(.32,.42,.98,coat,0,1.22,0,9));g.add(cyl(.34,.34,.07,0x3a2c1c,0,1.28,0,9));
  const hg=new THREE.Group();hg.position.set(0,1.98,0);g.add(hg);
  hg.add(sphS(.28,skin,0,0,0,1,1.08,1));
  [-.1,.1].forEach(x=>hg.add(sphS(.035,0x1a1a1a,x,.03,.26,1,1.3,1,{},2)));
  hg.add(box(.13,.018,.02,0x8a4a3a,0,-.11,.27));
  hg.add(cyl(.52,.52,.04,0x3a2a1c,0,.2,0,14));hg.add(cyl(.27,.31,.26,0x4a3626,0,.34,0,12));hg.add(cyl(.315,.315,.06,0x1a120a,0,.25,0,12));
  const mkArm=x=>{const p=new THREE.Group();p.position.set(x,1.62,0);p.add(box(.14,.62,.14,coat,0,-.28,0));p.add(sph(.08,skin,0,-.62,0,1,1,1,{},0));g.add(p);return p};
  g.userData.armL=mkArm(-.44);g.userData.armR=mkArm(.44);g.userData.head=hg;
  g.traverse(m=>{if(m.isMesh)m.castShadow=true});
  return g;
}
function walkActive(){
  return !!(CUR&&LOCS[CUR.id]&&!EX&&$('sceneUi').classList.contains('on')&&!$('dlg').classList.contains('on')&&!document.querySelector('.panel.on')&&!traveling&&!$('fade').classList.contains('on'));
}
function interactNear(){}
addEventListener('keydown',e=>{
  if(e.target&&e.target.tagName==='INPUT')return;
  const k=e.key.toLowerCase();
  const dlgOn=$('dlg').classList.contains('on');
  if(k===' '&&(walkActive()||dlgOn||EX))e.preventDefault();
  if(document.activeElement&&document.activeElement.tagName==='BUTTON'&&(k===' '||k==='enter')&&(walkActive()||dlgOn||EX)){document.activeElement.blur()}
  if(EX&&(k===' '||k==='enter')){e.preventDefault();if(!e.repeat)finishExTyping();return}
  keys.add(k);
  if(e.repeat)return;
  if(k===' '||k==='e'||k==='enter'){
    if(dlgOn){if(finishTyping())return;const b=$('dCh').querySelector('button');if(b)b.click()}
  }
  if(k==='escape'&&dlgOn&&!EX)closeDlg();
  if(k==='h'&&CUR&&LOCS[CUR.id]&&!dlgOn&&!document.querySelector('.panel.on'))hint();
});
addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
addEventListener('blur',()=>keys.clear());

function setupWalk(w,k){
  /* 고정 시점 + 핫스팟: 카메라는 장소마다 정해진 각도에 두고, 조사 대상을 누르면 가까이 다가가 살펴본다 */
  const L=LOCS[k];
  w.player={visible:false};w.follow=true;w.drag=false;w.near=null;w.focused=false;
  w.followCam=snap=>{setCam(w,L.cam.pos,L.cam.look,snap);w.focused=false};
  w.focus=(x,y,z)=>{
    const t=V3(x,y,z),c=V3(...L.cam.pos),d=c.clone().sub(t);d.y=0;
    if(d.length()<.01)d.set(0,0,1);d.normalize();
    const dist=y>6?9:4.6;
    setCam(w,[t.x+d.x*dist,Math.max(1.5,Math.min(t.y+1,3.2)),t.z+d.z*dist],[t.x,Math.max(1,Math.min(t.y,3)),t.z]);w.focused=true;
  };
  w.followCam(true);
  w.onPick=pk=>{
    if(!walkActive())return;
    if(pk.type==='hot')openSpot(k,pk.i);
    else if(pk.type==='npc')openSpot(k,'npc');
    else if(pk.type==='gam')hint();
  };
}
function spotTarget(k,i){
  const L=LOCS[k];
  if(i==='npc')return[L.npc[0],1.5,L.npc[2]];
  const h=L.hot[i];return[h.p[0],h.kind==='float'&&!h.look?3:1.4,h.p[2]];
}
function openSpot(k,i){
  const w=WORLDS[k];if(!w||!walkActive())return;
  const t=spotTarget(k,i);w.focus(...t);
  setTimeout(()=>{if(i==='npc')meet(k);else examine(k,i)},450);
}
function renderSpots(k){
  const L=LOCS[k],box=$('spots');if(!box)return;
  box.innerHTML='';
  L.hot.forEach((h,i)=>{const b=document.createElement('button');b.className='spot'+(S.hot[k+i]?' done':'');b.innerHTML=`<span>${S.hot[k+i]?'✔':'🔍'}</span> ${h.t}`;b.onclick=()=>openSpot(k,i);box.appendChild(b)});
  const n=document.createElement('button');n.className='spot npc'+(witDone(L.w)?' done':'');n.innerHTML=`<span>${witDone(L.w)?'✔':'💬'}</span> ${WIT[L.w].name}`;n.onclick=()=>openSpot(k,'npc');box.appendChild(n);
}

/* =====================================================================
   월드 3: 장소 장면 4개
   ===================================================================== */
function buildLoc(k){
  const L=LOCS[k];let w;const T=L.tpl||k;
  if(T==='gwangot'){
    w=mkWorld(k,gradTex('#3a2a5c','#f6a86a'),[0xe9a070,18,70]);
    lights(w,{sky:0xffd2a0,ground:0x4a4a5a,hemi:.7,sun:0xffb070,sunI:1,sunPos:[8,7,-12]});
    const sand=mesh(new THREE.PlaneGeometry(70,34),M(0xd2bd8a),0,0,5);sand.rotation.x=-Math.PI/2;sand.castShadow=false;w.scene.add(sand);
    ocean(w,-.02,120,80,0x2d6f8c).position.z=-38;
    const sun=sph(3.4,0xffe0a0,8,4.2,-40,1,1,1,{emissive:0xffc070,emissiveIntensity:1,fog:false},1);w.scene.add(sun);
    [[22,-1,-46,9],[28,-1,-44,6],[16,-1,-48,5]].forEach(a=>{const m=cone(a[3]*1.4,a[3],0x38485a,a[0],a[1]+a[3]/2,a[2],6);m.scale.z=.5;w.scene.add(m)});
    const r=rng(3);for(let i=0;i<16;i++){const x=(r()-.5)*28,z=-2.5+r()*5;if(Math.abs(x)<4&&z>0)continue;w.scene.add(rock(x,z,.4+r()*.9,0x5a5550))}
    const boat=new THREE.Group();boat.add(box(2.2,.4,.9,0x7a4a2a,0,.15,0));boat.add(cyl(.05,.05,2.2,0x4a3a22,0,1.2,0,6));boat.add(box(.04,1.4,1,0xf1e8d4,.06,1.4,.2));boat.position.set(-6,0,-8);w.scene.add(boat);
    w.upd.push(t=>{boat.position.y=Math.sin(t*1.2)*.08;boat.rotation.z=Math.sin(t*1)*.05});
    const cl=cloud(-8,9,-30,2.2);w.scene.add(cl);w.upd.push(t=>{cl.position.x=((t*.4+30)%70)-35});
    w.npcCfg={body:0x2f6272,legs:0x24323a,hat:'straw'};
  }
  if(T==='mul'){
    w=mkWorld(k,gradTex('#7fb4c6','#e8f2e0'),[0xdcebe0,22,80]);
    lights(w,{sky:0xcfe8ff,ground:0x4a7a4a,hemi:.8,sun:0xfff4d8,sunI:1,sunPos:[10,16,6]});
    const g=mesh(new THREE.PlaneGeometry(90,70),M(0x5a9a52),0,0,-8);g.rotation.x=-Math.PI/2;g.castShadow=false;w.scene.add(g);
    const r=rng(11);[[-14,-14,8],[0,-20,10],[14,-16,9],[-24,-10,7],[24,-10,7],[6,-10,5]].forEach(a=>{const m=sph(a[2],[0x4f8f4a,0x5a9a52,0x468245][Math.floor(r()*3)],a[0],a[2]*.12,a[1],1.3,.55,1);w.scene.add(m)});
    const pond=cyl(3.4,3.4,.06,0x2a7f8f,-3.6,.03,-.2,24,{roughness:.15,emissive:0x0f4a58,emissiveIntensity:.5});pond.castShadow=false;w.scene.add(pond);
    w.upd.push(t=>{pond.material.emissiveIntensity=.45+Math.sin(t*1.5)*.1});
    for(let i=0;i<26;i++){const x=(r()-.5)*40,z=-r()*16;if(Math.hypot(x+3.6,z+.2)<4.4)continue;if(Math.abs(x-3)<4&&z>-3)continue;w.scene.add(tree(x,z,.8+r()*.6))}
    for(let i=0;i<8;i++){w.scene.add(rock(-3.6+Math.cos(i)*3.7,-.2+Math.sin(i)*3.6,.3+r()*.3,0x77746c))}
    const cl=cloud(-6,11,-18,2.6);w.scene.add(cl);w.upd.push(t=>{cl.position.x=((t*.5+30)%70)-35});
    w.npcCfg={body:0xb9a77a,legs:0x5a4a38,hat:'white'};
  }
  if(T==='youngsil'){
    w=mkWorld(k,gradTex('#aab8c4','#dfe6ea'),[0xd0d9de,10,48]);
    lights(w,{sky:0xe8f0f6,ground:0x5a6a5a,hemi:.9,sun:0xffffff,sunI:.65,sunPos:[6,14,8]});
    const g=mesh(new THREE.PlaneGeometry(90,70),M(0x6a7f62),0,0,-8);g.rotation.x=-Math.PI/2;g.castShadow=false;w.scene.add(g);
    [[-18,-30,16],[2,-34,20],[22,-28,15]].forEach(a=>{const m=cone(a[2]*.9,a[2],0x6a747c,a[0],a[2]/2,a[1],7);w.scene.add(m);w.scene.add(cone(a[2]*.25,a[2]*.3,0xe8eef0,a[0],a[2]*.86,a[1],7))});
    const r=rng(17);for(let i=0;i<34;i++){const x=-16+(i%17)*2+(r()-.5)*1.2,z=-4-Math.floor(i/17)*5-r()*3,h=1.6+r()*4.2;
      const p=cyl(.35+r()*.2,.6+r()*.3,h,0x7f8589,x,h/2,z,6);p.rotation.y=r()*3;w.scene.add(p);if(r()<.35)w.scene.add(sph(.45,0x7f8589,x,h+.1,z,1,1,1,{},0))}
    for(let i=0;i<22;i++)w.scene.add(rock((r()-.5)*28,-1+r()*7,.35+r()*.5,0x6a6e70));
    for(let i=0;i<12;i++){const x=(r()-.5)*30,z=-14-r()*10;w.scene.add(tree(x,z,1+r()*.6))}
    // 안개 입자
    for(let i=0;i<5;i++){const c=cloud(-12+i*6,1.3+r()*1.2,-3-i*2,1.6);c.children.forEach(m=>m.material.opacity=.4);w.scene.add(c);const sp=.2+r()*.2;w.upd.push(t=>{c.position.x=((t*sp+i*7+20)%50)-25})}
    w.npcCfg={body:0x3f6b3a,legs:0x2c3a2a,hat:'cap'};
  }
  if(T==='sanbang'){
    w=mkWorld(k,gradTex('#6aa6d0','#f7dfa6'),[0xf0dcb0,22,80]);
    lights(w,{sky:0xcfe6ff,ground:0x8a7a5a,hemi:.8,sun:0xfff0c0,sunI:1.05,sunPos:[-8,14,8]});
    const sand=mesh(new THREE.PlaneGeometry(80,26),M(0xd8c690),0,0,6);sand.rotation.x=-Math.PI/2;sand.castShadow=false;w.scene.add(sand);
    ocean(w,-.02,140,60,0x2a7aa0).position.z=-32;
    const mt=cone(8,12,0x857463,2,6,-14,9);mt.scale.z=.85;w.scene.add(mt);
    w.scene.add(sph(5,0x75664f,2,10.4,-14,1,.8,.85));
    w.scene.add(sph(4,0x5f7a4a,-1,6.2,-10,1.3,.6,1));
    const r=rng(23);for(let i=0;i<14;i++)w.scene.add(rock((r()-.5)*30,-1+r()*3,.4+r()*.9,0x5f5a54));
    for(let i=0;i<9;i++){const x=-14+r()*28,z=-6+r()*3;if(Math.abs(x-2)<9)continue;w.scene.add(tree(x,z,.8+r()*.4))}
    const cl=cloud(6,12,-20,2.4);w.scene.add(cl);w.upd.push(t=>{cl.position.x=((t*.45+30)%70)-35});
    w.npcCfg={body:0x1c2a3a,legs:0x1c2a3a,hat:'scarf',extra:g=>{g.add(sph(.34,0xf08a2a,.75,.3,.3,1,1,1,{},1))}};
  }

  /* ===== 사건 2호 장소: 장소마다 고유한 장면 ===== */
  if(T==='bokdeok'){ // 영등바람이 부는 이른 아침의 포구: 방파제, 등대, 줄지은 깃발
    w=mkWorld(k,gradTex('#56708c','#ecd9bc'),[0xd9cdb8,16,64]);
    lights(w,{sky:0xcfdbe8,ground:0x5a5850,hemi:.75,sun:0xffe2b0,sunI:.9,sunPos:[-10,9,-8]});
    const q=mesh(new THREE.PlaneGeometry(60,16),M(0x5f5c58),0,0,3);q.rotation.x=-Math.PI/2;q.castShadow=false;w.scene.add(q);
    ocean(w,-.05,130,70,0x3c6f88).position.z=-34;
    const r=rng(31);for(let i=0;i<15;i++){const x=-13+i*1.55,z=-6.5+Math.sin(i*.7)*.4;w.scene.add(rock(x,z,1.1+r()*.35,0x4a4844))}
    const lh=new THREE.Group();lh.add(cyl(.9,1.3,4.6,0xf2eadb,0,2.3,0,10));lh.add(cyl(.95,.95,.9,0xc0392b,0,3.6,0,10));lh.add(cyl(.7,.7,.9,0xfff2c0,0,5.1,0,8,{emissive:0xffe08a,emissiveIntensity:.9}));lh.add(cone(.95,.8,0xc0392b,0,5.95,0,10));lh.position.set(9.5,0,-9);w.scene.add(lh);
    [[-7,-4],[-3,-9],[3.5,-7.5]].forEach((a,i)=>{const b=new THREE.Group();b.add(box(2,.4,.8,[0x2f5a7a,0xb04a2a,0xe8e0c8][i],0,.15,0));b.add(box(.5,.5,.76,0xf2eadb,.5,.55,0));b.add(cyl(.04,.04,1.8,0x4a3a22,-.5,1.1,0,5));b.position.set(a[0],0,a[1]);w.scene.add(b);w.upd.push(t=>{b.position.y=Math.sin(t*1.6+i)*.07;b.rotation.z=Math.sin(t*1.2+i)*.05})});
    // 영등 맞이 깃발 줄
    [-9,-1].forEach(x=>w.scene.add(cyl(.07,.09,3.4,0x5a3d22,x,1.7,-3.2,6)));
    const cols=[0xc0392b,0xf0b73a,0x2f6aa0,0xf2eadb,0x3f8a5a];const fl=[];
    for(let i=0;i<8;i++){const f=box(.55,.4,.03,cols[i%5],-8.3+i*.95,3.0-Math.sin(i/7*Math.PI)*.35,-3.2);w.scene.add(f);fl.push(f)}
    w.upd.push(t=>{fl.forEach((f,i)=>{f.rotation.y=Math.sin(t*4+i)*.35;f.rotation.x=Math.sin(t*3+i*.7)*.15})});
    for(let i=0;i<3;i++){const c=cloud(-12+i*10,8+i,-26,2.2);w.scene.add(c);const sp=1.1+i*.2;w.upd.push(t=>{c.position.x=((t*sp+i*20+30)%70)-35})}
    w.npcCfg={body:0x2f5f7a,legs:0x24323a,hat:'scarf'};
  }
  if(T==='danggeo'){ // 어둑한 당 숲길: 돌길, 당집, 금줄, 반딧불
    w=mkWorld(k,gradTex('#2a4034','#b8c9a0'),[0x7f9a80,8,38]);
    lights(w,{sky:0xa8c4a0,ground:0x2a3a28,hemi:.62,sun:0xf0e8b8,sunI:.75,sunPos:[4,16,6]});
    const gr=mesh(new THREE.PlaneGeometry(90,70),M(0x3a6a40),0,0,-8);gr.rotation.x=-Math.PI/2;gr.castShadow=false;w.scene.add(gr);
    const r=rng(47);for(let i=0;i<11;i++){const s=box(1.5-r()*.3,.12,1.1,0x8a8a80,Math.sin(i*.6)*1.4,.04,6-i*1.25);s.rotation.y=(r()-.5)*.4;w.scene.add(s)}
    for(let i=0;i<16;i++){const x=(i%8-3.5)*4.2+(r()-.5)*1.5,z=-6-Math.floor(i/8)*5-r()*3,s=1.5+r()*.9;const t=tree(x,z,s);t.children.forEach((c,j)=>{if(j>0)c.material.color.set(j===1?0x2f5a3a:0x3a6a44)});w.scene.add(t)}
    // 당집
    const d=new THREE.Group();d.add(box(3.2,1.8,2.4,0x8a7050,0,.9,0));const rf=cone(2.7,1.5,0x3a2f24,0,2.5,0,4);rf.rotation.y=Math.PI/4;rf.scale.set(1.15,1,.9);d.add(rf);d.add(box(.8,1.2,.06,0x2a1f16,0,.7,1.22));
    d.position.set(-6.2,0,-6);w.scene.add(d);
    // 돌담
    for(let i=0;i<13;i++)w.scene.add(rock(3.5+i*.95,-3.5-Math.sin(i)*.2,.7+r()*.3,0x4a4a46));
    // 금줄
    [-9.5,-3.2].forEach(x=>w.scene.add(cyl(.09,.11,2.6,0x4a3a2a,x,1.3,-4.4,6)));
    for(let i=0;i<7;i++)w.scene.add(box(.1,.34,.02,0xffffff,-9+i*.9,2.35-Math.sin(i/6*Math.PI)*.1,-4.4));
    const pts=new Float32Array(48*3);for(let i=0;i<48;i++){pts[i*3]=(r()-.5)*24;pts[i*3+1]=.4+r()*3;pts[i*3+2]=-r()*14}
    const pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.BufferAttribute(pts,3));
    const ff=new THREE.Points(pg,new THREE.PointsMaterial({color:0xfff0a0,size:.16,transparent:true,opacity:.85,depthWrite:false}));w.scene.add(ff);
    w.upd.push(t=>{ff.material.opacity=.55+Math.sin(t*2)*.3;ff.position.y=Math.sin(t*.8)*.2});
    w.npcCfg={body:0x6a7a52,legs:0x3a3a2a,hat:'cap'};
  }
  if(T==='udo'){ // 한낮의 우도 항: 부두, 여객선, 둥근 섬과 등대, 갈매기
    w=mkWorld(k,gradTex('#6cc0ea','#fff4d8'),[0xe6f3f0,24,90]);
    lights(w,{sky:0xd8f0ff,ground:0xb8a678,hemi:.85,sun:0xfffae0,sunI:1.1,sunPos:[6,18,6]});
    const sd=mesh(new THREE.PlaneGeometry(70,18),M(0xe9dcb4),0,0,6);sd.rotation.x=-Math.PI/2;sd.castShadow=false;w.scene.add(sd);
    ocean(w,-.04,150,70,0x2fb0c0).position.z=-30;
    const dk=box(18,.35,3.4,0x8a6a40,-2,.2,-3);w.scene.add(dk);for(let i=0;i<10;i++)w.scene.add(cyl(.12,.12,1.2,0x4a3a22,-10.5+i*1.9,.05,-4.8,5));
    for(let i=0;i<7;i++)w.scene.add(cyl(.12,.14,.5,0x3a3a40,-9+i*2.6,.6,-1.6,6));
    const fy=new THREE.Group();fy.add(box(6,.9,1.9,0xf6f2e8,0,.45,0));fy.add(box(6.02,.25,1.92,0x2f6aa0,0,.28,0));fy.add(box(3,.9,1.6,0xf6f2e8,-.4,1.35,0));fy.add(box(3.05,.28,1.64,0x3a9ad0,-.4,1.25,0));fy.add(cyl(.18,.2,.8,0xd8482f,.6,2.2,0,8));fy.position.set(-5,0,-8);w.scene.add(fy);
    w.upd.push(t=>{fy.position.y=Math.sin(t*1.1)*.07;fy.rotation.z=Math.sin(t*.9)*.025});
    const isl=sph(9,0x5aa04a,10,-1.4,-28,1.5,.65,1,{},1);w.scene.add(isl);w.scene.add(cone(3.6,4.2,0x4a8a3a,6,1.2,-27,8));
    const lh=new THREE.Group();lh.add(cyl(.5,.7,3,0xffffff,0,1.5,0,8));lh.add(cyl(.52,.52,.5,0x222222,0,3.2,0,8));lh.add(cone(.6,.5,0x222222,0,3.7,0,8));lh.position.set(13,3,-27);w.scene.add(lh);
    const r=rng(53);for(let i=0;i<12;i++)w.scene.add(rock(-14+i*2.6+r(),-8+r()*1.5,.55+r()*.3,0x3a3836));
    const bd=[];for(let i=0;i<3;i++){const b=new THREE.Group();b.add(box(.5,.04,.14,0xffffff,0,0,0));b.add(box(.22,.04,.4,0xffffff,0,0,0));w.scene.add(b);bd.push(b)}
    w.upd.push(t=>{bd.forEach((b,i)=>{const a=t*.5+i*2.1;b.position.set(Math.cos(a)*7-2,7+Math.sin(a*2)*.5+i*.6,-12+Math.sin(a)*3);b.rotation.y=-a;b.rotation.z=Math.sin(t*8+i)*.35})});
    const cl=cloud(-6,13,-30,2.6);w.scene.add(cl);w.upd.push(t=>{cl.position.x=((t*.3+30)%70)-35});
    w.npcCfg={body:0x1f4a6a,legs:0x1c2a3a,hat:'straw'};
  }
  if(T==='haenyeo'){ // 안개 낀 해녀박물관 앞 바닷가: 낮은 전시관, 불턱, 해녀 도구
    w=mkWorld(k,gradTex('#9db3bd','#e6eef0'),[0xd9e3e6,6,34]);
    lights(w,{sky:0xe6eef2,ground:0x6a7a78,hemi:.95,sun:0xffffff,sunI:.5,sunPos:[2,14,8]});
    const gr=mesh(new THREE.PlaneGeometry(80,26),M(0x8a8a82),0,0,2);gr.rotation.x=-Math.PI/2;gr.castShadow=false;w.scene.add(gr);
    ocean(w,-.04,130,50,0x4a7282).position.z=-26;
    const mu=new THREE.Group();mu.add(box(12,2.5,3.6,0xe8e6de,0,1.25,0));mu.add(box(12.8,.4,4.2,0x4a5258,0,2.7,0));mu.add(box(8,1.0,.08,0x6a8a9a,0,1.4,1.84,{opacity:.85,transparent:true}));mu.add(box(2.2,1.7,.1,0x3a3a3a,4,.85,1.86));
    const sp=cone(.5,2.6,0x4a5258,-5.2,4.0,0,6);mu.add(sp);mu.position.set(-1,0,-9);w.scene.add(mu);
    const r=rng(61);
    // 불턱: 둥글게 쌓은 돌담
    for(let i=0;i<14;i++){const a=i/14*Math.PI*2;w.scene.add(rock(-5.5+Math.cos(a)*2.1,-2.2+Math.sin(a)*1.7,.55+r()*.2,0x55524c))}
    for(let i=0;i<9;i++){w.scene.add(rock(-12+i*3+r()*2,-5+r()*1,.8+r()*.5,0x4a4844))}
    // 널린 테왁
    for(let i=0;i<6;i++){w.scene.add(sph(.4,[0xf0661c,0xe8a21c,0xd8482f][i%3],-1.5+i*1.4,.38,-4.4+(i%2)*.5,1,.85,1,{},1))}
    // 빨래대
    [[-3,-6.5],[3,-6.5]].forEach(a=>w.scene.add(cyl(.07,.09,2.8,0x5a3d22,a[0],1.4,a[1],6)));w.scene.add(box(6.2,.08,.08,0x5a3d22,0,2.7,-6.5));
    for(let i=0;i<5;i++)w.scene.add(box(.8,1.4,.03,[0x24406a,0x1c1c20,0x3a5a7a][i%3],-2.4+i*1.2,1.95,-6.5));
    for(let i=0;i<4;i++){const c=cloud(-12+i*7,1.2+r()*1.4,-4-i*2,1.5);c.children.forEach(m=>m.material.opacity=.4);w.scene.add(c);const s=.18+r()*.15;w.upd.push(t=>{c.position.x=((t*s+i*9+20)%50)-25})}
    w.npcCfg={body:0x1f3f5a,legs:0x14202c,hat:'hair'};
  }
  // 조사 지점
  L.hot.forEach((h,i)=>{h._i=i;addHotspot(w,k+i,h);if(S.hot[k+i])markHotDone(w.hots[k+i])});
  // 증언자
  const npc=person(w.npcCfg);npc.position.set(...L.npc);
  // 카메라를 바라보도록
  const cp=V3(...L.cam.pos);npc.rotation.y=Math.atan2(cp.x-npc.position.x,cp.z-npc.position.z)*.9;
  npc.userData.pick={type:'npc',k};
  const hit=new THREE.Mesh(new THREE.CylinderGeometry(.9,.9,2.4),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));hit.position.y=1.2;npc.add(hit);
  const lab=labelSprite(WIT[L.w].name,3.4);lab.position.set(0,2.75,0);npc.add(lab);npc.userData.lab=lab;
  w.scene.add(npc);w.pick.push(npc);w.npc=npc;w.talk=false;
  w.upd.push(t=>animPerson(npc,t,w.talk));
  addGam(w,-1.2,0,6,.9,.35);
  w.sway=.05;
  setupWalk(w,k);
  return w;
}

/* =====================================================================
   UI 헬퍼
   ===================================================================== */
function showUi(ids){['gate','title','mapUi','sceneUi','examUi'].forEach(i=>$(i).classList.toggle('on',ids.includes(i)))}
function closeP(id){$(id).classList.remove('on')}
function toast(t){const e=$('toast');e.innerHTML=t;e.classList.add('on');clearTimeout(e._t);e._t=setTimeout(()=>e.classList.remove('on'),2600)}
function updHud(){
  const n=ALL();
  document.querySelectorAll('.evN').forEach(e=>e.textContent=S.ev.length);
  document.querySelectorAll('.evT').forEach(e=>e.textContent=n);
  ['heartsM','heartsS','heartsE'].forEach(i=>{const e=$(i);if(e)e.innerHTML=`연결 <b>${S.links.length}</b>/${LINKS.length}`});
  $('progM').textContent=`단서 ${S.ev.length} / ${n} · 연결 ${S.links.length} / ${LINKS.length}`;
}
function fadeTo(fn,delay){
  $('fade').classList.add('on');
  setTimeout(()=>{fn();setTimeout(()=>$('fade').classList.remove('on'),delay||150)},470);
}
let typer=null,typeFull='',typeEl=null;
function finishTyping(){if(typer){clearInterval(typer);typer=null;if(typeEl)typeEl.textContent=typeFull;return true}return false}
function say(who,text,src,choices,me){
  const d=$('dlg');d.classList.add('on');const wh=$('dWho');wh.textContent=who;wh.className='who'+(me?' me':'')+(who==='감귤 조수'?' gam':'');$('dSrc').textContent=src?'출처: '+src:'';
  const el=$('dTxt');el.textContent='';let i=0;clearInterval(typer);typeFull=text;typeEl=el;
  typer=setInterval(()=>{el.textContent=text.slice(0,++i);blip(text[i-1],who,i);if(i>=text.length){clearInterval(typer);typer=null}},34);
  $('dCh').innerHTML='';
  (choices||[]).forEach(c=>{const b=document.createElement('button');b.textContent=c.l;b.onclick=c.f;$('dCh').appendChild(b)});
}
function closeDlg(){clearInterval(typer);typer=null;$('dlg').classList.remove('on');if(CUR&&CUR.focused&&!EX)CUR.followCam(false)}
function runSeq(lines,done,world){
  let i=0;
  const next=()=>{
    if(i>=lines.length){closeDlg();if(world)world.talk=false;done&&done();return}
    const L=lines[i++];if(world)world.talk=(L.who!=='나'&&L.who!=='감귤 조수');
    say(L.who,L.t,'',[{l:L.btn||'다음 ▶',f:next}],L.who==='나');
  };next();
}

/* =====================================================================
   게임 흐름
   ===================================================================== */
function initTitle(){
  STAMP_ANIM=true;CASE_PICKED=false;
  showWorld('office',true);showUi(['title']);renderCaseSel();
  const w=WORLDS.office;w.jia.visible=false;w.door.rotation.y=0;w.doorGlow.intensity=0;
  setCam(w,[-.9,1.75,-3.2],[0,1.4,1.5],true);
}
let selCase='c1';
let STAMP_ANIM=false; // 처음 화면이 새로 보일 때만 도장이 "쾅" 찍히는 효과를 보여 준다 (카드를 고르느라 다시 그릴 때는 가만히)
function renderCaseSel(){
  const el=$('caseSel');if(!el)return;
  const pop=STAMP_ANIM&&Object.values(CASES).some(c=>profile.cases[c.id]);STAMP_ANIM=false;
  if(pop)setTimeout(()=>sfx('stamp'),820);
  el.innerHTML=Object.values(CASES).map(c=>{const r=profile.cases[c.id],no='FILE No. '+String(c.no).padStart(3,'0');
    if(c.soon)return `<button class="ccard soon" disabled aria-label="${c.tag} 업데이트 준비 중"><span class="in" data-tab="${c.tag}"><span class="clip"></span><span class="no">${no}</span><span class="red"></span><span class="red s"></span><span class="red"></span><span class="tape"><span>업데이트 준비 중</span></span></span></button>`;
    return `<button class="ccard ${c.id===selCase?'on':''}" onclick="pickCase('${c.id}')" aria-pressed="${c.id===selCase}"><span class="in" data-tab="${c.tag}"><span class="clip"></span><span class="no">${no}</span>${r?`<span class="sstamp${pop?' pop':''}" role="img" aria-label="해결 완료, 등급 ${r.grade}"><span class="t">해결 완료!</span><span class="g">등급 ${r.grade}</span></span>`:''}<b>${c.title}</b><i>${c.blurb}</i><span class="pick">▶ 이 사건을 맡는다</span></span></button>`}).join('');
}
let CASE_PICKED=false; // 사건 카드를 직접 고르기 전에는 감귤이 인사하지 않는다
function pickCase(id){if(CASES[id].soon)return;selCase=id;CASE_PICKED=true;renderCaseSel()}
function beginGame(){
  profile.name=($('nickIn').value.trim()||'이름 없는 조사관');
  useCase(selCase);
  Object.keys(LOCS).forEach(k=>{if(WORLDS[k])delete WORLDS[k]});
  S=freshRun(selCase);persist();
  sfx('bell');showUi([]);
  const w=WORLDS.office;
  setCam(w,[0,1.62,-2.7],[0,1.45,1.8]);
  // 문이 열리고 지아가 들어온다
  tw(1.2,p=>{w.door.rotation.y=-ease(p)*1.45;w.doorGlow.intensity=ease(p)*1.4},()=>{
    w.jia.visible=true;w.jia.position.set(-3.7,0,2.1);
    tw(3.2,p=>{const e=ease(p);w.jia.position.x=-3.7+e*3.5;w.jia.position.z=2.1-e*.4;w.jia.rotation.y=Math.PI/2+(e>.7?(e-.7)/.3*(Math.PI/2):0)},()=>{
      w.jia.rotation.y=Math.PI;
      runSeq(INTRO,()=>{S.intro=true;persist();fadeTo(()=>{$('pGoals').classList.add('on')})},w);
    });
  });
}
function continueGame(){S=Object.assign(freshRun(S.caseId),S);useCase(S.caseId);goMap(true)}

let preloading=false;
/* 지도에서 잠시 머물면 장소 장면을 미리 만들어 둬서, 처음 들어갈 때의 끊김을 없앤다 */
function preloadLocs(){
  if(preloading)return;preloading=true;const id=CASE.id;
  const ks=Object.keys(LOCS).filter(k=>!WORLDS[k]);
  const next=()=>{
    if(!ks.length||CASE.id!==id||!CUR||CUR.id!=='map'){preloading=false;return}
    const k=ks.shift();
    if(!WORLDS[k]){buildLoc(k);const w=WORLDS[k];resize();try{renderer.compile(w.scene,w.cam)}catch(e){}}
    setTimeout(next,500);
  };
  setTimeout(next,1200);
}
function goMap(first){
  closeDlg();closeP('pGoals');
  const go=()=>{
    const w=WORLDS.map;showWorld('map',true);showUi(['mapUi']);updHud();refreshPins();
    const l=S.loc&&LOCS[S.loc];if(l){const y=hf(l.map[0],l.map[1]);w.tok.position.set(l.map[0]+.9,y+.6,l.map[1]+.9);w.tok.userData.y0=y+.6}
    setCam(w,[0,11,13.5],[0,.6,.2],true);preloadLocs();
  };
  if(first===true&&CUR&&CUR.id==='map')go();else fadeTo(go);
}
let traveling=false;
function travel(k){
  if(traveling)return;traveling=true;
  const w=WORLDS.map,L=LOCS[k],tok=w.tok,a=tok.position.clone(),y=hf(L.map[0],L.map[1])+.6,b=V3(L.map[0]+.9,y,L.map[1]+.9);
  tok.userData.moving=true;sfx('ding');
  setCam(w,[L.map[0]*.7,7.5,L.map[1]*.7+9],[L.map[0],.6,L.map[1]]);
  tw(1.4,p=>{const e=ease(p);tok.position.lerpVectors(a,b,e);tok.position.y+=Math.sin(p*Math.PI)*1.1},()=>{
    tok.userData.moving=false;tok.userData.y0=y;
    S.loc=k;persist();traveling=false;enter(k);
  });
}
function enter(k){
  fadeTo(()=>{
    if(!WORLDS[k])buildLoc(k);
    const w=WORLDS[k];w.talk=false;w.follow=true;w.gam.visible=true;w.followCam(true);keys.clear();renderSpots(k);
    showWorld(k,true);showUi(['sceneUi']);$('sceneName').textContent=LOCS[k].name;updHud();closeDlg();
    if(!S.seen)S.seen={};
    if(!S.seen[k]&&!tipHiddenToday()){S.seen[k]=true;gamSay('반짝이는 곳이나 사람을 눌러 조사해요. 막히면 저(🍊)를 누르거나 H키를 눌러요!',[{l:'알겠어',f:gamHide},{l:'오늘은 더 보지 않기',f:hideTipToday}],12000)}
  });
}
function examine(k,i){
  const h=LOCS[k].hot[i];S.hot[k+i]=true;
  say('조사 · '+h.t,h.d,h.e?EV[h.e].s:'',[{l:'닫기',f:closeDlg}]);
  markHotDone(WORLDS[k].hots[k+i]);
  if(h.e&&!S.ev.includes(h.e)){S.ev.push(h.e);sfx('ding');toast('📁 증거 확보 · 사건 파일에 철했습니다<br>'+EV[h.e].t)}
  persist();updHud();renderSpots(k);
}
function meet(k){
  const w=LOCS[k].w,W=WIT[w];
  if(witDone(w)){say(W.name,'제가 아는 건 다 말씀드렸소. '+CASE.plead,'',[{l:'닫기',f:closeDlg},{l:'다시 듣는다',f:()=>startExam(w)}]);return}
  say(W.name,`${W.role}입니다. ${CASE.topic}이라면 아는 대로 말씀드리지요. 들어 보시겠소?`,'',[
    {l:'이야기를 듣는다',f:()=>startExam(w)},{l:'나중에',f:closeDlg}]);
}

/* ===== 증거 파일 / 힌트 ===== */
function openEvid(){
  const ids=Object.keys(EV);
  $('evCnt').textContent=`(${S.ev.length}/${ids.length} 확보)`;
  $('evidBody').innerHTML=ids.map((id,i)=>{
    const r=((i*37)%7-3)*.9,isW=id[0]==='W';
    if(!S.ev.includes(id))return `<div class="pola lock" style="--r:${r}deg"><div><div class="q">?</div><div class="no">${isW?'증언':'증거'} No.${i+1}</div>미확보</div></div>`;
    const e=EV[id];
    return `<div class="pola" style="--r:${r}deg"><div class="ph" style="background:linear-gradient(135deg,${PH[id].split(',')[0]},${PH[id].split(',')[1]})">${EVIC[id]}</div><div class="no">${isW?'증언':'증거'} No.${i+1}</div><b>${e.t}</b><p>${e.x}</p><small>출처: ${e.s}</small></div>`;
  }).join('');
  $('witBody').innerHTML=Object.entries(WIT).map(([k,W])=>{
    const ok=witDone(k);
    return `<div class="wrow"><span class="nm">${W.name}<small>${W.role}</small></span><span class="st ${ok?'ok':'todo'}">${ok?'면담 완료':'미면담'}</span></div>`;
  }).join('');
  $('pEvid').classList.add('on');
}
/* ===== 감귤 조수: 규칙 기반 안내자 (대사 규칙표: prompts/dialogue-rules.md) ===== */
const Assistant={
  /* 반환: {text, lv}. 정답을 직접 말하지 않고 단계별로만 좁혀 준다. */
  hint(){
    const bump=key=>{S.hl[key]=Math.min(3,(S.hl[key]||0)+1);return S.hl[key]};
    const board=$('pBoard').classList.contains('on');
    if(board){
      const open=LINKS.filter(l=>!S.links.includes(l.id));
      if(!open.length){return {lv:3,text:'모든 단서가 이어졌어요! "범인 지목하기"를 눌러요.'}}
      const ready=open.filter(l=>S.ev.includes(l.a)&&S.ev.includes(l.b));
      if(!ready.length){const l=open[0],need=[l.a,l.b].filter(i=>!S.ev.includes(i))[0];const lv=bump('bn');
        return {lv,text:lv===1?'이어 볼 카드가 아직 모자라요. 안 가 본 곳이 있을 거예요.':`'${LOCNAME[need]||'다른 곳'}'에서 얻을 수 있는 카드가 아직 없어요.`}}
      const l=ready[0],lv=bump('b'+l.id);
      if(lv===1)return {lv,text:'같은 이야기의 카드끼리 이어져요. 증거와 증언이 짝인 경우가 많아요!'};
      if(lv===2)return {lv,text:`'${EV[l.a].t}' 카드와 같은 주제의 카드를 찾아 봐요.`};
      return {lv,text:`'${EV[l.a].t}' 카드와 '${EV[l.b].t}' 카드를 이어 보세요.`};
    }
    if(EX){
      const W=WIT[EX.w],ki=W.st.findIndex(s=>s.key);
      if(S.ev.includes(W.clue))return {lv:3,text:'이분에게 필요한 단서는 다 적었어요. 다른 곳으로 가 봐요!'};
      const lv=bump('x'+EX.w);
      if(lv===1)return {lv,text:`${CASE.keyHint}이 있어요. 진술을 넘기며 되물어 봐요.`};
      if(lv===2)return {lv,text:`${ki+1}번째 진술이 수상해요. ${CASE.keyHint}이에요.`};
      return {lv,text:`${ki+1}번째 진술을 '수첩에 적는다'로 기록해 보세요.`};
    }
    if(CUR&&LOCS[CUR.id]){
      const k=CUR.id,L=LOCS[k],miss=L.hot.filter(h=>h.e&&!S.ev.includes(h.e));
      if(miss.length){const lv=bump('s'+k);
        return {lv,text:lv===1?'이곳에 못 찾은 증거가 있어요. 반짝이는 곳을 살펴봐요!':`'${miss[0].t}'을(를) 살펴보면 좋을 것 같아요.`}}
      if(!witDone(L.w)){bump('s'+k);return {lv:1,text:`이제 ${WIT[L.w].name}에게 말을 걸어 봐요. ${CASE.seek}`}}
    }
    const missL=Object.values(LOCS).find(l=>l.hot.some(h=>h.e&&!S.ev.includes(h.e))||!witDone(l.w));
    if(missL){const lv=bump('m');return {lv,text:lv===1?'아직 다 못 모은 곳이 있어요. 지도에서 빛나는 곳을 찾아봐요.':`${missL.name}에 아직 할 일이 남았어요.`}}
    return {lv:1,text:S.links.length<LINKS.length?'단서가 다 모였어요! "사건 보드"에서 카드를 이어 봐요.':'거의 다 끝났어요! 사건 보드에서 범인을 지목해요.'};
  }
};
let gTimer,lastAct=Date.now(),wrongStreak=0;

/* 공간 안내 "오늘은 더 보지 않기": 한국 시간(Asia/Seoul) 기준 날짜가 바뀔 때까지 장소 안내 말풍선을 띄우지 않는다 */
function kstDay(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
function tipHiddenToday(){try{return localStorage.getItem('tamra_tipday')===kstDay()}catch(e){return false}}
function hideTipToday(){try{localStorage.setItem('tamra_tipday',kstDay())}catch(e){}gamHide();toast('오늘은 공간 안내를 띄우지 않을게요. (한국 시간 자정까지)')}
function gamSay(text,btns,ttl){
  $('gTxt').textContent=text;$('gBtns').innerHTML='';
  (btns||[]).forEach(b=>{const e=document.createElement('button');e.textContent=b.l;e.onclick=b.f;$('gBtns').appendChild(e)});
  $('gbub').classList.add('on');clearTimeout(gTimer);gTimer=setTimeout(gamHide,ttl||15000);
}
function gamHide(){$('gbub').classList.remove('on')}
function hint(){
  if(!CUR||CUR.id==='office')return;
  const r=Assistant.hint();S.hints++;persist();sfx('ding');
  gamSay(r.text,[{l:'고마워!',f:gamHide}].concat(r.lv<3?[{l:'더 자세히',f:hint}]:[]),20000);
  lastAct=Date.now();
}
document.addEventListener('pointerdown',()=>{lastAct=Date.now()});
setInterval(()=>{
  if(!CUR||CUR.id==='office'||traveling||$('pRes').classList.contains('on')||$('pBoard').classList.contains('on'))return;
  if(profile.noNudge||Date.now()-lastAct<75000||$('gbub').classList.contains('on'))return;
  lastAct=Date.now();
  gamSay(EX?'천천히 읽고 계시네요. 모르는 말은 "되묻는다"로 물어봐요.':'잠깐 쉬는 중이신가요? 막히면 같이 찾아봐요. 힌트가 필요하면 눌러 주세요!',[{l:'힌트 받기',f:hint},{l:'괜찮아',f:gamHide},{l:'이제 그만 알려 줘',f:()=>{profile.noNudge=true;persist();gamHide();toast('알림을 껐어요. 힌트는 감귤 버튼으로 언제든 받을 수 있어요.')}}]);
},3000);

/* ===== 증언 청취 (3D 클로즈업): 진술을 넘겨 보다가 단서가 되는 말을 수첩에 적는다 ===== */
let EX=null,etype=null;
function startExam(w){
  closeDlg();EX={w,i:0};S.heard[w]=true;persist();
  const k=WIT[w].loc,W3=WORLDS[k],L=LOCS[k];
  const np=W3.npc.position;
  EX.k=k;
  const dir=V3(L.cam.pos[0]-np.x,0,L.cam.pos[2]-np.z).normalize();
  W3.follow=false;W3.focused=false;W3.gam.visible=false;
  setCam(W3,[np.x+dir.x*3.1+.3,1.75,np.z+dir.z*3.1],[np.x,1.62,np.z]);
  W3.drag=false;W3.tyaw=0;W3.tpit=0;
  W3.npc.userData.lab.visible=false;
  $('exName').textContent='증언 청취 · '+WIT[w].name;$('exWho').textContent=WIT[w].name;
  showUi(['examUi']);updHud();renderStmt();
  if(!S.seenExam){S.seenExam=true;persist();
    gamSay(CASE.keyHint+'을 골라 "수첩에 적는다"를 눌러요. 헷갈리면 "되묻는다"로 물어봐요.',[{l:'알겠어',f:gamHide}],16000)}
}
const keyTaken=w=>S.ev.includes(WIT[w].clue);
let exFull='';
function finishExTyping(){
  if(!etype)return false;clearInterval(etype);etype=null;$('exTxt').textContent=exFull;
  if(EX)WORLDS[EX.k].talk=false;return true;
}
function typeTxt(text,cls){
  const el=$('exTxt');el.className='stmt '+(cls||'');el.textContent='';let i=0;clearInterval(etype);exFull=text;
  const W3=WORLDS[EX.k];W3.talk=true;
  const spk=WIT[EX.w].name;etype=setInterval(()=>{el.textContent=text.slice(0,++i);blip(text[i-1],spk,i);if(i>=text.length){clearInterval(etype);etype=null;W3.talk=false}},30);
}
function renderStmt(){
  const W=WIT[EX.w],s=W.st[EX.i];
  $('exDots').innerHTML=`<span style="font-size:.85em;margin-right:.4em">진술</span>`+W.st.map((x,i)=>`<span class="dot2 ${i===EX.i?'cur':''} ${x.key&&keyTaken(EX.w)?'ok':''}"></span>`).join('');
  typeTxt((s.key&&keyTaken(EX.w)?'📝 ':'')+'“'+s.t+'”',s.key&&keyTaken(EX.w)?'fixed':'');
}
function stepS(d){const n=WIT[EX.w].st.length;EX.i=(EX.i+d+n)%n;renderStmt()}
function pressS(){typeTxt('(되묻는다) '+WIT[EX.w].st[EX.i].p,'press')}
function cut(txt,bad){
  const c=$('cutin');$('cutTxt').textContent=txt;$('cutTxt').className=bad?'bad':'';c.classList.add('on');
  setTimeout(()=>c.classList.remove('on'),900);
}
function noteS(){
  const W=WIT[EX.w],s=W.st[EX.i];
  if(!s.key){toast('이건 이야기의 배경이에요. '+CASE.keyHint+'을 찾아봐요.');return}
  if(keyTaken(EX.w)){toast('이미 수첩에 적은 단서예요.');return}
  S.ev.push(W.clue);persist();updHud();sfx('ding');cut('단서!');
  setTimeout(()=>{toast('📝 증언 카드 확보 · 사건 파일에 철했습니다<br>'+EV[W.clue].t);renderStmt();nudgeBoard()},950);
}
function nudgeBoard(){
  if(S.links.length===0&&S.ev.length>=4&&!S.boardHint){S.boardHint=true;persist();
    gamSay('단서가 꽤 모였어요! "사건 보드"에서 카드를 이어 볼까요?',[{l:'보드 열기',f:()=>{gamHide();openBoard()}},{l:'나중에',f:gamHide}],15000)}
}
function leaveExam(){
  if(!EX)return;const W3=WORLDS[EX.k];clearInterval(etype);W3.talk=false;
  W3.follow=true;W3.gam.visible=true;W3.drag=false;W3.npc.userData.lab.visible=true;W3.followCam(false);
  EX=null;keys.clear();showUi(['sceneUi']);closeDlg();updHud();renderSpots(W3.id);
}

/* ===== 사건 보드: 단서 카드 두 장을 붉은 실로 이어 숨은 사실을 푼다 ===== */
let BSEL=null,BDET=null,ACC=null,NEWL=null;
function openBoard(){ACC=null;BSEL=null;renderBoard();$('pBoard').classList.add('on')}
function linkedSet(){const u=new Set();S.links.forEach(id=>{const L=LINKS.find(l=>l.id===id);u.add(L.a);u.add(L.b)});return u}
function renderBoard(){
  const ids=Object.keys(EV),used=linkedSet();
  $('bCards').innerHTML=ids.map((id,i)=>{
    const r=((i*53)%7-3)*.8;
    if(!S.ev.includes(id))return `<div class="bcard lock" style="--r:${r}deg"><div class="q">?</div><small>미확보</small></div>`;
    const e=EV[id],w=id[0]==='W';
    return `<button class="bcard ${w?'wit':'ev'} ${used.has(id)?'used':''} ${BSEL===id?'sel':''}" data-id="${id}" style="--r:${r}deg" onclick="pickCard('${id}')"><span class="ic">${EVIC[id]}</span><b>${e.t}</b><span class="gist">${(CASE.GIST||{})[id]||''}</span><span class="loc">📍 ${CLOC[id]||''}</span><small>${w?'증언 카드':'증거 카드'}${used.has(id)?' · 연결됨':''}</small></button>`;
  }).join('');
  const d=BDET&&S.ev.includes(BDET)?EV[BDET]:null;
  const pk=BDET&&!used.has(BDET)?(()=>{const L=LINKS.find(l=>l.a===BDET||l.b===BDET);if(!L)return '';const o=L.a===BDET?L.b:L.a;return `<div class="pk">💡 이 카드의 짝은 <b>${o[0]==='W'?'증언':'증거'} 카드</b> 중에 있어요.</div>`})():'';
  $('bDetail').innerHTML=d?`<b>${d.t}</b><p>${d.x}</p><small>출처: ${d.s}</small>${pk}`:'<p class="muted">카드를 누르면 내용이 여기에 보여요. 이어 볼 카드를 두 장 고르세요.</p>';
  $('bProg').textContent=S.links.length;
  $('bConc').innerHTML=LINKS.map((L,i)=>{
    if(!S.links.includes(L.id))return `<div class="note empty"><span class="nn">${i+1}</span>아직 풀리지 않은 단서 칸</div>`;
    const v=(CASE.VIS||{})[L.id],nd=n=>`<div class="nd"><i>${n[0]}</i><small>${n[1]}</small><b>${n[2]}</b></div>`;
    return `<div class="note ${NEWL===L.id?'fresh':''}" style="--r:${((i*37)%5-2)*.5}deg"><span class="pin"></span><span class="nn">${i+1}</span>
      ${v?`<div class="nodes">${nd(v.a)}<div class="op">${v.op}</div>${nd(v.b)}</div><div class="mk"><span>${v.mark}</span></div>`:''}
      <div class="tag">${L.tag}</div><p class="cn"><mark>${L.t}</mark></p>
      <details><summary>자세히 보기</summary><p>${L.x}</p></details></div>`}).join('');
  $('bAccBtn').style.display=S.links.length>=LINKS.length&&!S.solved?'':'none';
  renderAcc();
  requestAnimationFrame(drawStrings);
}
function drawStrings(){
  const cork=$('bCork'),svg=$('bStr');if(!cork||!cork.offsetWidth)return;
  const cr=cork.getBoundingClientRect();svg.setAttribute('width',cr.width);svg.setAttribute('height',cr.height);
  let h='';
  S.links.forEach(id=>{
    const L=LINKS.find(l=>l.id===id),A=cork.querySelector(`[data-id="${L.a}"]`),B=cork.querySelector(`[data-id="${L.b}"]`);if(!A||!B)return;
    const a=A.getBoundingClientRect(),b=B.getBoundingClientRect();
    const x1=a.left-cr.left+a.width/2,y1=a.top-cr.top+10,x2=b.left-cr.left+b.width/2,y2=b.top-cr.top+10,my=Math.max(y1,y2)+34;
    const mx=(x1+x2)/2,mid=y1/4+my/2+y2/4,vv=(CASE.VIS||{})[id],lb=vv?vv.mark:L.tag,tw=lb.length*13+16;
    h+=`<path d="M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}" fill="none" stroke="#b32222" stroke-width="3" stroke-linecap="round"${NEWL===id?' class="drawn"':''}/><circle cx="${x1}" cy="${y1}" r="5" fill="#c33"/><circle cx="${x2}" cy="${y2}" r="5" fill="#c33"/><g class="stag"><rect x="${mx-tw/2}" y="${mid-11}" width="${tw}" height="22" rx="4" fill="#fff6c8" stroke="#b32222" stroke-width="1.5" transform="rotate(-2 ${mx} ${mid})"/><text x="${mx}" y="${mid+5}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#8a1f16" transform="rotate(-2 ${mx} ${mid})">${lb}</text></g>`;
  });
  svg.innerHTML=h;
}
function pickCard(id){
  BDET=id;
  if(linkedSet().has(id)){BSEL=null;renderBoard();return}
  if(!BSEL){BSEL=id;renderBoard();return}
  if(BSEL===id){BSEL=null;renderBoard();return}
  tryLink(BSEL,id);
}
function tryLink(a,b){
  const L=LINKS.find(l=>(l.a===a&&l.b===b)||(l.a===b&&l.b===a));
  BSEL=null;
  if(L&&!S.links.includes(L.id)){
    S.links.push(L.id);NEWL=L.id;persist();updHud();sfx('hit');cut('연결!');
    renderBoard();
    setTimeout(()=>toast('🔗 '+L.t),950);
    if(S.links.length>=LINKS.length)setTimeout(()=>gamSay('모든 단서가 이어졌어요! "범인 지목하기"를 눌러요.',[{l:'알겠어',f:gamHide}],12000),1800);
  }else{
    S.mistakes++;persist();sfx('bad');renderBoard();
    toast('이 둘은 이어지지 않아요. 같은 이야기를 가리키는 카드끼리 이어 보세요.');
  }
}
function startAccuse(){ACC={i:0};renderBoard()}
function renderAcc(){
  const el=$('bAcc');
  if(!ACC){el.classList.remove('on');el.innerHTML='';return}
  const Q=ACCUSE[ACC.i];
  el.classList.add('on');
  el.innerHTML=`<div class="accbox"><span class="stamp">범인 지목 ${ACC.i+1}/${ACCUSE.length}</span><h3>${Q.q}</h3>${Q.o.map((t,j)=>`<button class="btn" onclick="answerAcc(${j})">${t}</button>`).join('')}<p style="margin:.6em 0 0"><button class="btn dark" onclick="ACC=null;renderBoard()">보드로 돌아가기</button></p></div>`;
}
function answerAcc(j){
  const Q=ACCUSE[ACC.i];
  if(j!==Q.a){S.mistakes++;persist();sfx('bad');toast('단서와 맞지 않아요. 연결된 결론을 다시 읽어 보세요.');return}
  sfx('ok');toast('✔ '+Q.why);
  ACC.i++;
  if(ACC.i>=ACCUSE.length){ACC=null;setTimeout(()=>{closeP('pBoard');finish()},1600);renderBoard();return}
  renderAcc();
}

/* ===== 종결: 사무소로 돌아와 의뢰인에게 보고 ===== */
function finish(){
  S.solved=true;
  const pt=S.mistakes+S.hints,grade=pt<=2?'S':pt<=5?'A':'B',xp={S:300,A:200,B:120}[grade];
  const prev=profile.cases[CASE.id];
  if(!prev||xp>(prev.xp||0)){profile.xp+=xp-(prev?prev.xp:0);profile.cases[CASE.id]={grade,xp,mistakes:S.mistakes,hints:S.hints,date:new Date().toISOString().slice(0,10)}}
  persist();
  if(EX){const W3=WORLDS[EX.k];W3.drag=false;W3.npc.userData.lab.visible=true;W3.follow=true;W3.gam.visible=true;W3.followCam(false);EX=null}
  closeP('pEvid');gamHide();
  const toOffice=()=>fadeTo(()=>{
    const w=WORLDS.office;showWorld('office',true);showUi([]);
    w.door.rotation.y=-1.45;w.doorGlow.intensity=0;
    w.jia.visible=true;w.jia.position.set(-.1,0,1.7);w.jia.rotation.y=Math.PI;
    setCam(w,[0,1.62,-2.7],[0,1.45,1.8],true);sfx('ok');
    runSeq(OUTRO,()=>fadeTo(()=>showResult(grade,xp)),w);
  });
  /* 사건 경위 애니메이션을 먼저 보여 주고, 끝나면(또는 건너뛰면) 사무소 장면으로 */
  if(typeof Recap!=='undefined'&&Recap.has(CASE.id))Recap.play(CASE.id,toOffice);else toOffice();
}
function showResult(grade,xp){
  $('rTitle').textContent={S:'완벽한 추리',A:'날카로운 추리',B:'사건 해결'}[grade];
  $('rFacts').innerHTML=FACTS.map(f=>`<li>${f}</li>`).join('');
  $('rMeta').textContent=`등급 ${grade} · 헛짚기 ${S.mistakes}회 · 힌트 ${S.hints}회 · 획득 경험치 ${xp}`;
  if(AUTH.mode==='user'){$('rSave').textContent='기록을 저장하는 중…';saveCaseRecord(grade,xp).then(ok=>$('rSave').textContent=ok?'📒 내 기록에 저장했어요. (메인 화면 → 내 기록)':'기록 저장에 실패했어요. 로그인 상태와 서버를 확인해 주세요.')}
  else $('rSave').textContent='로그인 없이 쓰는 중이라 기록을 남기지 않았어요.';
  AIS.busy=false;renderAIBox();
  $('pRes').classList.add('on');
}
function toTitle(){closeP('pRes');closeP('pRec');fadeTo(()=>{initTitle();$('btnCont').style.display=S.solved?'none':(S.intro?'':'none');if(S.intro&&!S.solved)$('btnCont').textContent='이어하기 · '+(CASES[S.caseId]||CASE).title})}
/* ===== 기록 저장·불러오기 (로그인한 사람만) ===== */
async function saveCaseRecord(grade,xp){
  if(AUTH.mode!=='user')return false;
  clearTimeout(SaveService._t);
  const r=await api('POST','/api/records/cases',{caseId:CASE.id,caseTitle:CASE.title,grade,mistakes:S.mistakes,hints:S.hints,xp,minutes:Math.min(9999,Math.round((S.sec||0)/60)),clues:S.ev.slice(0,12),links:S.links.slice(0,10)});
  if(r.ok)await api('DELETE','/api/run'); // 풀이가 끝났으니 "풀던 사건"은 비운다
  return r.ok;
}
function saveCourseRec(source,course,words){
  if(AUTH.mode!=='user')return;
  if(!course&&!(words&&words.length))return;
  const cut=(t,n)=>String(t==null?'':t).slice(0,n);
  const body={caseId:CASE.id,caseTitle:CASE.title,source,
    conditions:{days:+CP.days||1,who:CP.who,move:CP.move,walk:CP.walk,theme:CP.theme,tags:CP.tags.slice(0,6),start:CP.start||''},
    course:course?{intro:cut(course.intro,120),
      days:course.days.slice(0,3).map((d,i)=>({day:Math.min(3,+d.day||i+1),stops:d.stops.slice(0,4).map(s=>({id:s.id,name:cut(STOPS[s.id]?STOPS[s.id].n:s.id,30),why:cut(s.why,120)}))})),
      notes:(course.notes||[]).slice(0,3).map(n=>cut(n,120))}:null,
    words:(words||[]).slice(0,5).map(w=>({term:cut(w.term,20),meaning:w.meaning?cut(w.meaning,120):null}))};
  api('POST','/api/records/courses',body).then(r=>toast(r.ok?'📒 내 기록에 이 코스를 저장했어요.':'기록 저장에 실패했어요.'));
}
async function loadProfile(){
  profile={name:AUTH.user||'',xp:0,cases:{}};
  const r=await api('GET','/api/records');
  if(r.ok)(r.cases||[]).slice().reverse().forEach(c=>{const p=profile.cases[c.caseId];if(!p||c.xp>=p.xp)profile.cases[c.caseId]={grade:c.grade,xp:c.xp,mistakes:c.mistakes,hints:c.hints,date:(c.solvedAt||'').slice(0,10)}});
  profile.xp=Object.values(profile.cases).reduce((a,c)=>a+c.xp,0);
}

/* ===== 처음 화면: 로그인 없이 쓰기 / 로그인하고 쓰기 ===== */
function gateStep(s){
  $('gChoose').style.display=s==='choose'?'':'none';$('gForm').style.display=s==='form'?'':'none';$('gErr').textContent='';
  if(s==='form'){$('gPw').value='';setTimeout(()=>$('gId').focus(),50)}
  if(s==='choose'){const ok=AUTH.server;$('gLoginBtn').disabled=!ok;$('gNote').textContent=ok?'':'지금은 로그인 서버가 꺼져 있어요. 터미널에서 python server.py 로 켜면 로그인할 수 있어요.'}
}
function showGate(s){showUi(['gate']);gateStep(s||'choose')}
function chooseGuest(){AUTH.mode='guest';AUTH.user=null;profile={name:'',xp:0,cases:{}};S=freshRun();enterTitle()}
async function submitAuth(kind){
  const id=$('gId').value.trim().toLowerCase(),pw=$('gPw').value;
  if(!id||!pw){$('gErr').textContent='아이디와 비밀번호를 입력해 주세요.';return}
  $('gErr').textContent='확인하는 중…';
  const r=await api('POST','/api/'+kind,{id,pw});
  if(!r.ok){$('gErr').textContent=r.message||'처리하지 못했어요.';$('gPw').value='';return}
  $('gPw').value='';AUTH.mode='user';AUTH.user=r.user;
  await afterLogin();
}
async function afterLogin(){
  await loadProfile();
  const d=await SaveService.load();
  S=freshRun();
  if(d&&d.run){S=Object.assign(freshRun(d.run.caseId||'c1'),d.run);useCase(S.caseId);selCase=S.caseId}
  enterTitle();
}
function enterTitle(){
  initTitle();
  $('nickIn').value=profile.name||'';
  $('btnCont').style.display=S.intro&&!S.solved?'':'none';
  if(S.intro&&!S.solved)$('btnCont').textContent='이어하기 · '+(CASES[S.caseId]||CASE).title;
  updAuthBar();
}
function updAuthBar(){
  const b=$('authBar');if(!b)return;
  b.innerHTML=AUTH.mode==='user'
    ?`👤 <b>${esc(AUTH.user)}</b> 님 · 기록이 내 계정에 저장돼요 <button class="lnk" onclick="logout()">로그아웃</button>`
    :`👤 로그인 없이 쓰는 중 · 기록이 남지 않아요 <button class="lnk" onclick="showGate('form')">로그인하기</button>`;
}
async function logout(){
  await api('POST','/api/logout');
  AUTH.mode=null;AUTH.user=null;profile={name:'',xp:0,cases:{}};S=freshRun();
  showGate('choose');
}

/* ===== 내 기록 화면 ===== */
const REC={tab:'cases',list:null,detail:null,ask:null};
const optLabel=(k,v)=>{const o=(COPT[k]||[]).find(x=>x[0]===String(v));return o?o[1]:String(v)};
const fmtT=t=>String(t||'').replace('T',' ').slice(0,16);
async function openRecord(){
  $('pRec').classList.add('on');REC.detail=null;REC.ask=null;
  if(AUTH.mode!=='user'){
    $('recBody').innerHTML=`<p>로그인 없이 쓰는 중이라 <b>기록이 남지 않아요.</b></p><p class="muted">로그인하고 쓰면 해결한 사건과 받은 여행 코스가 내 계정에 저장되고, 여기서 다시 볼 수 있어요.</p><p><button class="btn red" onclick="closeP('pRec');showGate('form')">로그인하러 가기</button></p>`;
    return;
  }
  $('recBody').innerHTML='<p class="muted">불러오는 중…</p>';
  await reloadRecs();
}
async function reloadRecs(){
  const r=await api('GET','/api/records');
  if(!r.ok){if(r.status===401){authLost();closeP('pRec');return}$('recBody').innerHTML=`<p>${esc(r.message||'기록을 불러오지 못했어요.')}</p>`;return}
  REC.list=r;renderRecList();
}
function renderRecList(){
  const L=REC.list,rows=REC.tab==='cases'?L.cases:L.courses;
  const tab=(k,t,n)=>`<button class="rtab ${REC.tab===k?'on':''}" onclick="REC.tab='${k}';REC.ask=null;renderRecList()">${t} <b>${n}</b></button>`;
  const row=r=>{
    const ask=REC.ask===r.id;
    const title=REC.tab==='cases'
      ?`<span class="gr g${esc(r.grade)}">${esc(r.grade)}</span><span class="rmain"><b>제${(CASES[r.caseId]||{}).no||'?'}호 「${esc(r.caseTitle)}」</b><small>${fmtT(r.solvedAt)} · 헛짚기 ${r.mistakes}회 · 힌트 ${r.hints}회 · 경험치 ${r.xp} · ${r.minutes}분</small></span>`
      :`<span class="gr gc">🧭</span><span class="rmain"><b>「${esc(r.caseTitle)}」 뒤에 받은 코스</b><small>${fmtT(r.createdAt)} · ${r.source==='AI'?'AI 추천':'규칙 추천'} · ${r.dayCount}일 · 장소 ${r.stopCount}곳${r.wordCount?` · 단어 ${r.wordCount}개`:''}</small></span>`;
    const btns=ask?`<span class="rask">정말 지울까요?</span><button class="btn red" onclick="delRec('${r.id}')">지우기</button><button class="btn" onclick="REC.ask=null;renderRecList()">취소</button>`
      :`<button class="btn" onclick="openRec('${r.id}')">열어 보기</button><button class="btn" onclick="REC.ask='${r.id}';renderRecList()">지우기</button>`;
    return `<li class="rrow">${title}<span class="rbtn">${btns}</span></li>`;
  };
  $('recBody').innerHTML=`<p><b>${esc(AUTH.user)}</b> 조사관 · 경험치 ${profile.xp}</p>
  <div class="rtabs">${tab('cases','🗂️ 사건 풀이',L.cases.length)}${tab('courses','🧭 여행 코스',L.courses.length)}</div>
  ${rows.length?`<ul class="rlist">${rows.map(row).join('')}</ul>`:`<p class="muted rempty">${REC.tab==='cases'?'아직 해결한 사건이 없어요. 사건을 끝까지 풀면 여기에 쌓여요.':'아직 받은 코스가 없어요. 결과 화면에서 추천을 받으면 여기에 쌓여요.'}</p>`}
  <p class="muted lt">내 계정에 저장된 기록이에요. 지운 기록은 되돌릴 수 없어요. (사건 ${L.cases.length}/50 · 코스 ${L.courses.length}/30건, 넘치면 오래된 것부터 지워져요)</p>`;
}
async function delRec(id){
  const r=await api('DELETE','/api/records/'+REC.tab+'/'+id);
  REC.ask=null;toast(r.ok?'기록을 지웠어요.':(r.message||'지우지 못했어요.'));
  if(REC.detail){REC.detail=null}
  await reloadRecs();
}
async function openRec(id){
  const r=await api('GET','/api/records/'+REC.tab+'/'+id);
  if(!r.ok){toast(r.message||'기록을 열지 못했어요.');return}
  REC.detail={kind:REC.tab,rec:r.record};renderRecDetail();
}
function renderRecDetail(){
  const {kind,rec}=REC.detail,C=CASES[rec.caseId]||{},EVs=C.EV||{},nm=id=>(EVs[id]&&EVs[id].t)||id;
  const back=`<p><button class="btn" onclick="REC.detail=null;REC.ask=null;renderRecList()">← 목록으로</button> <button class="btn" onclick="REC.ask='d';renderRecDetail()" ${REC.ask==='d'?'style="display:none"':''}>이 기록 지우기</button>${REC.ask==='d'?` <span class="rask">정말 지울까요? 되돌릴 수 없어요.</span> <button class="btn red" onclick="delRec('${rec.id}')">지우기</button> <button class="btn" onclick="REC.ask=null;renderRecDetail()">취소</button>`:''}</p>`;
  let h='';
  if(kind==='cases'){
    const lk=(C.LINKS||[]);
    h=`<h3>제${C.no||'?'}호 「${esc(rec.caseTitle)}」</h3><p class="muted">${fmtT(rec.solvedAt)} 해결</p>
    <div class="rstat"><span class="gr g${esc(rec.grade)}">${esc(rec.grade)}</span><span>헛짚기 <b>${rec.mistakes}</b>회</span><span>힌트 <b>${rec.hints}</b>회</span><span>경험치 <b>${rec.xp}</b></span><span>걸린 시간 <b>${rec.minutes}</b>분</span></div>
    <h4>모은 단서 ${rec.clues.length}장</h4><div class="rchips">${rec.clues.map(c=>`<span>${esc(nm(c))}</span>`).join('')||'<small>없음</small>'}</div>
    <h4>이은 연결 (이은 순서)</h4><ol class="rlinks">${rec.links.map(id=>{const l=lk.find(x=>x.id===id);return `<li>${l?`${esc(nm(l.a))} <b>↔</b> ${esc(nm(l.b))}`:esc(id)}</li>`}).join('')||'<li><small>없음</small></li>'}</ol>`;
  }else{
    const c=rec.conditions||{};
    h=`<h3>🧭 「${esc(rec.caseTitle)}」 뒤에 받은 코스</h3><p class="muted">${fmtT(rec.createdAt)} · ${rec.source==='AI'?'AI 추천':'규칙 추천'}</p>
    <div class="rchips">${['days','who','move','walk','theme'].map(k=>`<span>${esc(optLabel(k,c[k]))}</span>`).join('')}${(c.tags||[]).map(t=>`<span>${esc(optLabel('tags',t))}</span>`).join('')}${c.start?`<span>📅 ${esc(c.start)}</span>`:''}</div>`;
    if(rec.course){
      h+=`<p><b>${esc(rec.course.intro)}</b></p>`+rec.course.days.map(d=>`<div class="rday"><b>DAY ${d.day}</b><ul>${d.stops.map(s=>`<li><b>${esc(s.name)}</b>${s.why?` — ${esc(s.why)}`:''}</li>`).join('')}</ul></div>`).join('')+(rec.course.notes||[]).map(n=>`<div class="warn2">⚠️ ${esc(n)}</div>`).join('');
    }
    if(rec.words&&rec.words.length)h+=`<h4>📖 낯선 단어</h4><dl class="rwords">${rec.words.map(w=>`<dt>${esc(w.term)}</dt><dd>${w.meaning?esc(w.meaning):'아직 뜻을 확인하지 못했어요.'}</dd>`).join('')}</dl>`;
    h+=`<p class="muted lt">장소 정보는 참고용이에요. 가기 전에 공식 안내를 확인하세요.</p>`;
  }
  $('recBody').innerHTML=back+h;
}

/* ===== 감귤 아바타(UI용 SVG) ===== */
const GAV='<svg viewBox="0 0 100 100" width="100%" height="100%"><ellipse cx="50" cy="60" rx="34" ry="31" fill="#f59b1f"/><path d="M52 29q10-12 22-8q-6 12-22 8z" fill="#3f9a3f"/><rect x="49" y="26" width="4" height="8" fill="#4a6a2a"/><circle cx="39" cy="58" r="5.5" fill="#fff"/><circle cx="61" cy="58" r="5.5" fill="#fff"/><circle cx="40" cy="59" r="3" fill="#111"/><circle cx="62" cy="59" r="3" fill="#111"/><path d="M42 70q8 7 16 0" stroke="#7a2a10" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="31" cy="68" rx="5" ry="3" fill="#ff7a5a"/><ellipse cx="69" cy="68" rx="5" ry="3" fill="#ff7a5a"/><path d="M24 40q26-30 52 0z" fill="#7a5a36"/><rect x="20" y="38" width="38" height="5" rx="2" fill="#5e4426"/><rect x="44" y="30" width="8" height="7" fill="#d9a94a"/></svg>';
document.querySelectorAll('.gav').forEach(e=>e.innerHTML=GAV);

/* ===== 여행 코스 추천 (규칙 기반. 나중에 서버 AI가 자유 조건을 받아 같은 형식으로 생성) ===== */
const STOPS={
 hamdeok:{n:'함덕 해변',r:'N',o:1,easy:1,tags:['sea','photo','walk'],e:'🏖️',g:'#4fb3c4,#1f6f86',say:'에메랄드빛 바다가 예뻐서 일단 가면 기분 좋아지는 곳! 관곶 가기 전후에 잠깐 쉬어 가기 딱이야.',tip:'해 질 녘에 가면 사진이 제일 잘 나와'},
 gwangot:{n:'조천 관곶',r:'N',o:2,easy:1,core:1,tags:['sea','myth','photo'],e:'🌊',g:'#3d6a73,#1d3a40',say:'우리 사건의 첫 현장! 설문대할망이 속옷 한 통이 모자라 다리를 못 놓았다는 바로 그 바닷가야.',tip:'바다 쪽 바위를 보며 이야기를 떠올려 봐'},
 stone:{n:'제주돌문화공원',r:'N',o:3,easy:1,core:1,tags:['myth','walk','nature'],e:'🗿',g:'#8a8f94,#4a4f54',say:'설문대할망 이야기가 통째로 전시돼 있어! 지금까지 모은 단서를 여기서 한 번에 정리할 수 있어.',tip:'걷는 곳이 넓으니 편한 신발은 필수'},
 jeolmul:{n:'절물자연휴양림',r:'N',o:4,easy:1,tags:['nature','walk'],e:'🌲',g:'#5f8f4f,#2b5230',say:'쭉쭉 뻗은 숲길을 천천히 걷는 코스야. 물장오리 가기 전에 숲 분위기에 먼저 젖어 보자.',tip:'여름에도 시원해서 아이랑 가기 좋아'},
 mul:{n:'물장오리오름',r:'N',o:5,easy:0,core:1,tags:['myth','nature'],e:'💧',g:'#4f6b49,#26391f',say:'밑이 없다는 신비한 못 이야기가 전해지는 오름이야. 할망의 마지막 이야기가 여기서 끝나.',warn:'탐방 가능 구간과 통제 여부를 방문 전 공식 안내에서 꼭 확인하세요.',tip:'오르기 전에 날씨부터 확인!'},
 youngsil:{n:'한라산 영실',r:'S',o:1,easy:0,core:1,tags:['myth','nature','photo'],e:'⛰️',g:'#6b6a79,#33323f',say:'오백 명의 아들이 바위가 됐다는 오백장군 기암이 쭉 늘어선 곳! 풍경이 진짜 압도적이야.',warn:'입산 시간·통제 정보를 확인하고, 산행 준비를 갖춰 가세요.',tip:'아침 일찍 출발하면 여유로워'},
 sanbang:{n:'산방산 · 산방굴사',r:'S',o:2,easy:1,core:1,tags:['myth','photo','nature'],e:'🏔️',g:'#9a6a3e,#53361a',say:'한라산 봉우리가 뽑혀 날아와서 산방산이 됐다는 이야기! 눈앞에서 보면 정말 그럴듯해.',tip:'굴사 안에서 바라보는 바다 뷰가 숨은 포인트'},
 yongmeori:{n:'용머리해안',r:'S',o:3,easy:1,tags:['sea','photo','walk'],e:'🐉',g:'#c28f4a,#7a4f22',say:'산방산 바로 아래 절벽 해안길이야. 켜켜이 쌓인 바위 결이 정말 멋있어.',warn:'기상·물때에 따라 탐방이 제한될 수 있으니 확인하세요.',tip:'산방산이랑 묶어서 한 번에 돌자'}
};
/* 장소별 보강 정보 — 프로토타입 샘플 값(대략). 공개 전에 공식 안내로 확인해 날짜와 출처를 채워야 한다.
   wk: 걷기 난이도 1 쉬움 / 2 보통 / 3 힘듦,  min: 둘러보는 시간(분),  rain: in 실내 / part 일부 실내 / out 야외 */
const STOPX={
 hamdeok:{wk:1,min:40,rain:'out',walkTxt:'해변 산책로, 평지'},
 gwangot:{wk:1,min:30,rain:'out',walkTxt:'해안 평지, 짧게 걸어요'},
 stone:{wk:2,min:90,rain:'part',walkTxt:'공원이 넓어 걷는 거리가 길어요 (전시관은 실내)'},
 jeolmul:{wk:2,min:70,rain:'out',walkTxt:'숲길 산책, 길이를 골라 걸을 수 있어요'},
 mul:{wk:3,min:90,rain:'out',walkTxt:'오름 탐방로, 오르막 있음'},
 youngsil:{wk:3,min:150,rain:'out',walkTxt:'산길 구간이 있어 체력이 필요해요'},
 sanbang:{wk:2,min:60,rain:'out',walkTxt:'굴사까지 계단 오르막이 있어요'},
 yongmeori:{wk:2,min:60,rain:'out',walkTxt:'해안 절벽길, 약 1km 안팎 (확인 필요)'}
};
Object.keys(STOPX).forEach(k=>Object.assign(STOPS[k],STOPX[k]));
Object.assign(STOPS,{
 museum:{n:'국립제주박물관',r:'N',o:2.5,easy:1,tags:['myth','walk'],e:'🏛️',g:'#8a7a5a,#4a3f2a',wk:1,min:70,rain:'in',walkTxt:'실내 관람, 평지',say:'제주의 역사와 생활, 신앙 이야기를 실내에서 천천히 볼 수 있어. 비 오는 날 첫 번째 후보야!',tip:'비 오는 날이나 더운 낮에 쉬어 가기 좋아',alt:1},
 natural:{n:'제주민속자연사박물관',r:'N',o:2.6,easy:1,tags:['myth','nature'],e:'🐚',g:'#6a8a8a,#2f4a4a',wk:1,min:60,rain:'in',walkTxt:'실내 관람, 평지',say:'제주 사람들의 옛 살림과 자연 이야기가 한곳에 모여 있어. 설화 속 장면을 상상하기 좋아.',tip:'아이랑 가도 부담 없는 전시',alt:1}
});
Object.assign(STOPS,{
 bokdeok:{n:'귀덕 복덕개 포구',r:'N',o:1.2,easy:1,tags:['sea','myth','photo'],e:'⚓',g:'#4a7f8f,#1f4a5a',wk:1,min:40,rain:'out',walkTxt:'포구 주변 평지, 짧게 걸어요',say:'영등할망이 들어온다고 전하는 포구야. 우리 두 번째 사건이 시작된 바닷가지!',tip:'바람이 센 날엔 방풍 외투가 필요해'},
 haenyeo:{n:'제주해녀박물관',r:'N',o:5.5,easy:1,tags:['myth','sea','walk'],e:'🐚',g:'#4f7f8a,#274a55',wk:1,min:70,rain:'part',walkTxt:'전시관은 실내, 주변은 평지',say:'바다 밭을 일구던 해녀들의 삶과 영등굿 이야기를 만날 수 있어. 사건 속 단서들을 정리하기 좋아!',tip:'비 오는 날에도 전시관은 편하게 볼 수 있어'},
 udo:{n:'우도',r:'N',o:6,easy:0,tags:['sea','photo','walk','myth'],e:'⛵',g:'#5a9aa8,#2a5a68',wk:2,min:180,rain:'out',walkTxt:'섬 안 이동 수단에 따라 걷는 양이 달라요 (배 시간 별도)',say:'영등할망이 제주를 떠나 향한다고 전하는 섬이야. 사건의 마지막 장면도 여기서 끝나!',warn:'배 운항 시간과 기상 상황을 출발 전에 꼭 확인하세요.',tip:'첫 배를 타면 시간이 넉넉해'}
});
/* 결과 화면 그림: images 폴더의 AI 생성 이미지. 없는 장소는 프로젝트 색 기본 그림 */
const STOP_IMG={hamdeok:'hamdeok-beach',gwangot:'gwangot',stone:'stone-culture-park',jeolmul:'jeolmul-forest',mul:'muljangori-oreum',youngsil:'youngsil',sanbang:'sanbang-gulsa',yongmeori:'yongmeori-coast',bokdeok:'bokdeok-gae',haenyeo:'haenyeo-museum',udo:'udo'};
STOP_IMG.museum='national-museum';STOP_IMG.natural='folk-natural-museum';
Object.keys(STOP_IMG).forEach(k=>{if(STOPS[k])STOPS[k].img='images/'+STOP_IMG[k]+'.png'});
const SRC_NOTE='프로토타입 샘플 정보 · 공식 확인 전';
let CP={start:'',days:'2',who:'friend',move:'car',walk:'mid',tags:['myth'],theme:'story'};
const COPT={
 days:[['1','☀️ 당일'],['2','🌙 1박 2일'],['3','🌙🌙 2박 3일']],
 who:[['solo','🚶 혼자'],['friend','👫 친구·연인'],['kid','🧒 아이와 함께'],['parent','👪 부모님과'],['slow','🐢 이동이 불편한 가족과']],
 move:[['car','🚗 렌터카·자차'],['bus','🚌 버스'],['taxi','🚕 택시·투어']],
 walk:[['high','👟 많이 걸어도 좋아'],['mid','🙂 보통이면 돼'],['low','🪑 조금만 걸을래']],
 theme:[['story','🕵️ 사건 따라가기 (추천)'],['free','🧭 내 취향대로']],
 tags:[['myth','📜 신화·이야기'],['nature','🌿 자연·숲'],['sea','🌊 바다·해안'],['photo','📷 풍경·사진'],['walk','👟 가벼운 산책']]
};
function courseView(v){
  const r=v==='result',sh=document.querySelector('#pCourse .sheet');
  $('courseForm').style.display=r?'none':'';$('courseBtns').style.display=r?'none':'';$('courseNav').style.display=r?'flex':'none';
  sh.classList.toggle('wide',r);sh.scrollTop=0;
}
function courseBack(){$('courseOut').innerHTML='';courseView('form')}
function openCourse(){renderCourseForm();$('courseOut').innerHTML='';courseView('form');$('pCourse').classList.add('on')}
function renderCourseForm(){
  const row=(k,t,multi)=>`<div class="crow"><b>${t}</b><div class="chips">${COPT[k].map(([v,l])=>{const on=multi?CP.tags.includes(v):CP[k]===v;return `<button class="chip ${on?'on':''}" onclick="setC('${k}','${v}')">${l}</button>`}).join('')}</div></div>`;
  $('courseForm').innerHTML=`<div class="say"><span class="gav"></span><p>사건 해결 고생했어! 🍊 여행 조건을 골라 주면 맞춤 코스를 짜 줄게!</p></div>
  <div class="crow"><b>테마</b><div class="chips">${COPT.theme.map(([v,l])=>`<button class="chip ${CP.theme===v?'on':''}" onclick="setC('theme','${v}')">${l}</button>`).join('')}</div></div>
  <div class="cthm">${CP.theme==='story'?`🕵️ 「${CASE.title}」의 단서를 찾던 곳을 사건 순서대로 돌아요 · <b>${CASE.courseTheme}</b>`:'사건과 상관없이 고른 취향에 맞춰 짜요.'}</div>
  <div class="crow"><b>출발일</b><div class="chips"><input type="date" id="cStart" class="dateIn" value="${CP.start}" onchange="CP.start=this.value"><small class="muted">안 정해도 돼</small></div></div>
  ${row('days','일정')}${row('who','동행')}${row('move','이동')}${row('walk','걷기')}${CP.theme==='free'?row('tags','취향',true):''}`;
  document.querySelectorAll('#courseForm .gav').forEach(e=>e.innerHTML=GAV);
}
function setC(k,v){
  if(k==='tags'){const i=CP.tags.indexOf(v);if(i>=0){if(CP.tags.length>1)CP.tags.splice(i,1)}else CP.tags.push(v)}
  else{CP[k]=v;if(k==='who'&&v==='slow')CP.walk='low'}
  if(k==='theme'&&CP.tags.length===0)CP.tags=['myth'];
  renderCourseForm();
}
function clueOf(id){
  const L=LOCS[id];if(!L)return null;
  const es=L.hot.map(h=>h.e).filter(Boolean);
  return es.length?es.map(e=>EV[e].t):null;
}
const WKB={1:['쉬움','#4a8a4a'],2:['보통','#c28a2a'],3:['힘듦','#b0442e']};
function seasonNote(d){
  if(!d)return '';
  const m=new Date(d).getMonth()+1;
  if(isNaN(m))return '';
  if(m===6||m===7)return '장마철일 수 있어요. 비 오는 날 대안 코스를 꼭 챙겨 두세요.';
  if(m===8||m===9)return '무더위와 태풍 영향이 있을 수 있어요. 야외 장소는 이른 시간에 돌고, 출발 전 기상 특보를 확인하세요.';
  if(m>=12||m<=2)return '바람이 강하고 눈이 오면 산길이 통제될 수 있어요. 한라산 쪽은 출발 전 통제 정보를 꼭 확인하세요.';
  return '일교차와 안개가 있을 수 있어요. 오름·산 쪽은 아침 날씨를 확인하고 가세요.';
}
function makeCourse(){
  const n=+CP.days,slow=CP.who==='slow',story=CP.theme==='story',ROUTE=CASE.route||[];
  const maxWk=slow||CP.walk==='low'?1:(CP.who==='kid'||CP.who==='parent'||CP.walk==='mid')?2:3;
  const maxMin={low:240,mid:360,high:480}[slow?'low':CP.walk];
  const maxN=slow||CP.move==='bus'?2:CP.move==='taxi'?3:4;
  const other=new Set(story?Object.values(CASES).filter(c=>c!==CASE&&c.route).flatMap(c=>c.route).filter(id=>!ROUTE.includes(id)):[]); // 사건 따라가기에서는 다른 사건 전용 장소를 섞지 않는다
  const all=Object.entries(STOPS).filter(([id,s])=>!s.alt&&!other.has(id)).map(([id,s])=>({id,...s,sc:s.tags.filter(t=>CP.tags.includes(t)).length+(s.core?1.2:0)+(story&&CASE.route.includes(id)?5-CASE.route.indexOf(id)*.1:0)}));
  const pool=all.filter(s=>s.wk<=maxWk),skipped=all.filter(s=>s.wk>maxWk);
  const used=new Set();
  const pick=(region,cap)=>{
    const c=pool.filter(s=>!used.has(s.id)&&(region==='*'||s.r===region)).sort((a,b)=>b.sc-a.sc);
    const out=[];let t=0;
    for(const s of c){if(out.length>=cap)break;if(t+s.min+(out.length?30:0)>maxMin)continue;t+=s.min+(out.length?30:0);out.push(s)}
    out.forEach(s=>used.add(s.id));return out.sort((a,b)=>{if(a.r!==b.r)return a.r<b.r?-1:1;if(story){const x=ROUTE.indexOf(a.id),y=ROUTE.indexOf(b.id);if(x>=0&&y>=0)return x-y;if(x>=0)return -1;if(y>=0)return 1}return a.o-b.o});
  };
  const sum=r=>pool.filter(s=>s.r===r).reduce((a,s)=>a+s.sc,0);
  const plan=[];
  if(n===1)plan.push(pick(sum('N')>=sum('S')?'N':'S',maxN));
  if(n>=2){plan.push(pick('N',Math.min(maxN,3)));plan.push(pick('S',Math.min(maxN,3)))}
  if(n===3)plan.push(pick('*',Math.min(maxN,3)));
  const dayNames=['DAY 1','DAY 2','DAY 3'];
  const desc={N:'제주시 · 북동쪽 이야기 길 🧭','S':'서귀포 · 남서쪽 이야기 길 🧭','*':'여유롭게 즐기는 날 ☕'};
  const whoTxt={solo:'혼자서도 충분히 재밌을 거야!',friend:'친구랑 가면 사진 찍을 곳이 가득해!',kid:'아이랑 걷기 편한 곳 위주로 골랐어!',parent:'부모님 모시고 무리 없는 곳 위주로 골랐어!',slow:'천천히, 힘들지 않게 다닐 수 있는 곳만 골랐어!'}[CP.who];
  const label=k=>COPT[k].find(x=>x[0]===CP[k])[1];
  let h=`<div class="say"><span class="gav"></span><p>짜잔! 🎉 ${whoTxt} 사건에서 만난 이야기 순서대로 돌아보면 더 재밌어.</p></div>
  <div class="cond">${CP.start?`<span>📅 ${CP.start}</span>`:''}<span>${label('days')}</span><span>${label('who')}</span><span>${label('move')}</span><span>${label('walk')}</span></div>`;
  if(story){
    const inPlan=new Set(plan.flat().map(s=>s.id));
    const strip=ROUTE.map((id,i)=>{const s=STOPS[id],ok=inPlan.has(id);return `<span class="rt ${ok?'ok':'no'}">${i+1}. ${s.e} ${s.n}${ok?'':' <small>(이번엔 제외)</small>'}</span>`}).join('<span class="arr">➜</span>');
    h+=`<div class="stbox"><b>🕵️ ${CASE.courseTheme} · 「${CASE.title}」 따라가기</b><p>${CASE.courseIntro}</p><div class="route">${strip}</div>${ROUTE.some(id=>!inPlan.has(id))?'<small class="muted">제외된 곳은 걷기 부담·일정·이동 수단 때문에 뺐어. 조건을 바꾸면 다시 들어올 수 있어!</small>':''}</div>`;
  }
  const sn=seasonNote(CP.start);if(sn)h+=`<div class="warn2">🌦️ ${sn}</div>`;
  if(CP.move==='bus')h+=`<div class="warn2">🚌 버스는 노선과 배차 간격에 따라 이동이 오래 걸릴 수 있어서 하루 장소를 줄였어. 가기 전에 노선과 시간표를 꼭 확인해 줘.</div>`;
  const altPool=Object.entries(STOPS).filter(([,s])=>s.alt&&s.wk<=maxWk).map(([id,s])=>({id,...s}));
  plan.forEach((d,i)=>{
    if(!d.length)return;
    const reg=i===2&&n===3?'*':d[0].r;
    const vis=d.reduce((a,s)=>a+s.min,0),tm=vis+(d.length-1)*30,hh=Math.floor(tm/60),mm=tm%60;
    const outdoor=d.filter(s=>s.rain==='out');
    const alt=altPool.slice(0,2);
    h+=`<div class="day2"><div class="dhead"><span class="dbadge">${n===1?'DAY':dayNames[i]}</span><b>${story?CASE.courseTheme+' · ':''}${desc[reg]}</b><small class="muted">머무는 시간 약 ${hh?hh+'시간 ':''}${mm?mm+'분':''} (이동 시간 별도)</small></div>
    <div class="route">${d.map((s,j)=>`${j?'<span class="arr">➜</span>':''}<span class="rs">${s.e} ${s.n}</span>`).join('')}</div>
    <div class="cards">${d.map((s,j)=>{const cl=clueOf(s.id),wb=WKB[s.wk],si=story?ROUTE.indexOf(s.id):-1;
      return `<div class="scard"><div class="simg${s.img?'':' noimg'}" style="background:linear-gradient(150deg,${s.g.split(',')[0]},${s.g.split(',')[1]})"><span class="big-e">${s.e}</span>${s.img?`<img src="${s.img}" alt="${esc(s.n)}" loading="lazy" onerror="this.parentNode.classList.add('noimg')">`:''}<span class="num">${j+1}</span><i class="ai">AI로 만든 이미지</i><i class="df">기본 그림</i></div><div class="sbody"><b>${s.n}</b>
      <div class="badges">${si>=0?`<span class="stp">🕵️ 사건 ${si+1}/${ROUTE.length}단계</span>`:''}<span class="wkb" style="background:${wb[1]}">걷기 ${wb[0]}</span><span class="tmb">약 ${s.min}분</span>${s.rain==='in'?'<span class="rnb">☔ 실내</span>':s.rain==='part'?'<span class="rnb">☔ 일부 실내</span>':''}</div>
      <p>${s.say}</p><div class="walkt">👟 ${s.walkTxt}</div>${cl?`<div class="cluet">🧩 사건 단서와 연결: ${cl.join(' · ')}</div>`:''}<div class="tip">💡 ${s.tip}</div>${s.warn?`<div class="warn2">⚠️ ${s.warn}</div>`:''}</div></div>`}).join('')}</div>
    ${outdoor.length&&alt.length?`<div class="rainbox">☔ <b>비 오는 날 대안</b> — ${outdoor.map(s=>s.n).join('·')} 대신 ${alt.map(s=>`${s.e} ${s.n}`).join(' 또는 ')}. 이동 거리는 지도 앱으로 확인해 줘.</div>`:''}</div>`;
  });
  const got=plan.filter(d=>d.length).length;
  if(got<n)h+=`<div class="warn2">🐢 걷는 부담이 적은 장소가 아직 부족해서 ${got}일 코스만 만들었어. 남는 날은 숙소 근처에서 쉬거나, 장소 데이터가 늘어나면 다시 짜 줄게!</div>`;
  if(skipped.length)h+=`<div class="say"><span class="gav"></span><p>${skipped.map(s=>s.n).join('·')}은(는) 걷는 부담이 커서 이번엔 뺐어. 대신 이야기는 국립제주박물관이나 제주돌문화공원 전시관에서 편하게 만날 수 있어!</p></div>`;
  h+=`<p class="muted lt">※ ${SRC_NOTE}. 걷는 거리·소요 시간·운영 시간·입장 정보는 대략적인 값이고 바뀔 수 있으니 가기 전에 꼭 공식 안내를 확인해 줘. 지금은 규칙 기반 추천이고, 이후 AI 에이전트가 더 자유로운 조건을 반영할 예정이야.</p>`;
  saveCourseRec('규칙',{intro:story?CASE.courseTheme+' · 「'+CASE.title+'」 따라가기':'맞춤 여행 코스',days:plan.map((d,i)=>({day:i+1,stops:d.map(s=>({id:s.id,why:s.say}))})).filter(d=>d.stops.length),notes:sn?[sn]:[]},[]);
  h+=`<p class="cbtns"><button class="cback" onclick="courseBack()">↩ 첫 페이지로</button></p>`;
  $('courseOut').innerHTML=h;courseView('result');
  document.querySelectorAll('#courseOut .gav').forEach(e=>e.innerHTML=GAV);
}


/* =====================================================================
   결과 화면 AI 추천 — 연결 설정은 config.js, 고정 지시는 prompts/system-prompt.md
   흐름: 요청 만들기 → (연결돼 있으면) 중계 서버 호출 → 답 검사 → 통과 못 하면 규칙 추천
   ===================================================================== */
const AICFG=(window.TAMRA_CONFIG&&window.TAMRA_CONFIG.ai)||{enabled:false};
/* 낯선 단어 사전(규칙 추천용). 일반적인 뜻풀이만 담는다. 설화 내용 자체의 사실 확인은 공개 전에 따로 한다. */
const GLOSS={
 '명주':'누에고치에서 뽑은 실로 짠 부드러운 천이에요.','치마폭':'치마의 넓이, 또는 치마를 펼친 자락이에요.','오름':'한라산 둘레에 솟은 작은 산(기생화산)을 제주에서 부르는 말이에요.',
 '이본':'같은 이야기가 사람과 지역에 따라 조금씩 다르게 전해질 때, 그 다른 판본을 말해요.','전승':'이야기나 풍습이 대대로 이어져 전해 내려오는 것을 말해요.','구전':'글이 아니라 입으로 전해 내려오는 것을 말해요.',
 '기암':'모양이 기이하게 생긴 바위를 말해요.','도록':'전시된 작품이나 자료를 모아 보여 주는 책이에요.','교정쇄':'책을 찍기 전에 틀린 곳을 고치려고 먼저 뽑아 보는 시험 인쇄본이에요.',
 '해설사':'관광지나 전시에서 이야기를 설명해 주는 사람이에요.','설화':'옛날부터 전해 오는 이야기를 통틀어 말해요. 신화·전설·민담이 여기에 들어요.',
 '입도':'섬에 들어온다는 뜻이에요.','출도':'섬에서 나간다는 뜻으로 쓰였어요.','영등바람':'영등할망이 머무는 철(음력 2월 무렵)에 분다고 하는 거센 바람이에요.',
 '굿':'신에게 소원을 빌거나 감사하는 전통 의례예요.','제기':'제사나 굿에 쓰는 그릇이에요.','당집':'마을을 지키는 신을 모셔 둔 집이에요.','포구':'배가 드나드는 바닷가 어귀예요.',
 '물질':'해녀가 바닷속에 들어가 해산물을 캐는 일이에요.','복덕개':'게임 속 영등할망이 들어온다고 전하는 포구의 이름이에요.','흥정':'물건의 값을 서로 깎고 올리며 정하는 일이에요.'
};
const esc=t=>String(t==null?'':t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let AIS={words:true,course:true,busy:false};
/* 지금 사건의 단서 글에서 사전에 있는 낯선 단어를 찾는다 */
function findWords(){
  const out=[];
  Object.entries(EV).forEach(([id,e])=>{
    const txt=e.t+' '+e.x;
    Object.keys(GLOSS).forEach(w=>{
      if(out.length<AICFG.maxWords&&txt.includes(w)&&!out.some(o=>o.term===w)){
        const i=txt.indexOf(w);out.push({term:w,from:e.t,context:txt.slice(Math.max(0,i-12),i+w.length+12)});
      }
    });
  });
  return out.slice(0,AICFG.maxWords||5);
}
/* AI에게 보낼 요청 (prompts/system-prompt.md 4장 형식). 이름·연락처 같은 개인정보는 넣지 않는다 */
function buildAIRequest(tasks){
  return {schemaVersion:AICFG.schemaVersion||1,tasks,case:{id:CASE.id,title:CASE.title},
    words:tasks.includes('words')?findWords():[],clues:Object.values(EV).map(e=>e.t),
    conditions:{start:CP.start||'',days:+CP.days,who:CP.who,move:CP.move,walk:CP.walk,tags:CP.tags.slice()},
    theme:CP.theme,storyRoute:CP.theme==='story'?(CASE.route||[]):[],
    allowedStops:Object.entries(STOPS).map(([id,s])=>({id,name:s.n,walk:s.wk,rain:s.rain}))};
}
/* 규칙 추천: 연결이 없거나 AI 답이 쓸 수 없을 때 대신 보여 준다 */
function ruleRecommend(req){
  const words=req.words.map(w=>({term:w.term,meaning:GLOSS[w.term],confidence:'high'}));
  const ids=Object.keys(LOCS).filter(k=>STOPS[k]).sort((a,b)=>STOPS[a].o-STOPS[b].o);
  const course=req.tasks.includes('course')?{intro:ids.length?'사건에서 다녀온 곳을 순서대로 돌아보는 코스야!':'이번 사건의 장소는 코스 수첩에 아직 없어. 조건을 골라 맞춤 코스를 만들어 봐!',
    days:ids.length?[{day:1,stops:ids.map(id=>({id,why:STOPS[id].say}))}]:[],notes:['출발 전 공식 안내에서 통제·날씨를 꼭 확인해 줘.']}:null;
  return {schemaVersion:1,words,course,closing:''};
}
/* AI 답 검사: 요청에 없던 단어·장소, 너무 긴 글, 형식 오류는 모두 거절(→ 규칙 추천) */
function validateAI(res,req){
  if(!res||typeof res!=='object'||res.error||res.schemaVersion!==req.schemaVersion)return null;
  const okTxt=(t,n)=>typeof t==='string'&&t.length<=n;
  const terms=req.words.map(w=>w.term),out={schemaVersion:1,words:[],course:null,closing:''};
  if(req.tasks.includes('words')){
    if(!Array.isArray(res.words))return null;
    for(const w of res.words){
      if(!w||!terms.includes(w.term))return null;
      if(w.meaning!==null&&!okTxt(w.meaning,100))return null;
      out.words.push({term:w.term,meaning:w.meaning,confidence:w.confidence==='low'?'low':'high'});
    }
    /* AI가 빠뜨린 단어는 규칙 사전의 풀이로 채운다 */
    terms.forEach(t=>{if(!out.words.some(w=>w.term===t))out.words.push({term:t,meaning:GLOSS[t]||null,confidence:'high'})});
  }
  if(req.tasks.includes('course')&&res.course){
    const c=res.course,ids=req.allowedStops.map(s=>s.id),seen=new Set();
    if(!okTxt(c.intro,80)||!Array.isArray(c.days)||c.days.length>req.conditions.days)return null;
    const maxWk=req.conditions.who==='slow'||req.conditions.walk==='low'?1:(req.conditions.who==='kid'||req.conditions.who==='parent')?2:3;
    const days=[];
    for(const d of c.days){
      if(!d||!Array.isArray(d.stops)||d.stops.length>(req.conditions.move==='bus'?2:3))return null;
      const stops=[];
      for(const s of d.stops){
        if(!s||!ids.includes(s.id)||seen.has(s.id)||!okTxt(s.why,80))return null;
        if(req.allowedStops.find(a=>a.id===s.id).walk>maxWk)return null;
        seen.add(s.id);stops.push({id:s.id,why:s.why});
      }
      days.push({day:d.day,stops});
    }
    const route=(req.storyRoute||[]).filter(id=>ids.includes(id)&&req.allowedStops.find(a=>a.id===id).walk<=maxWk);
    if(route.length&&!route.some(id=>seen.has(id)))return null; // 사건 따라가기인데 사건 장소를 하나도 안 넣었다
    out.course={intro:c.intro,days,notes:(Array.isArray(c.notes)?c.notes:[]).filter(n=>okTxt(n,80)).slice(0,3)};
  }
  if(okTxt(res.closing||'',40))out.closing=res.closing||'';
  return out;
}
/* 중계 서버 호출. 어떤 문제든(연결 안 함·시간 초과·오류·형식 불일치) null 을 돌려주면 규칙 추천으로 넘어간다 */
async function callAI(req){
  if(!AICFG.enabled||!AICFG.endpoint)return null;
  const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),AICFG.timeoutMs||8000);
  try{
    const r=await fetch(AICFG.endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(req),signal:ctl.signal});
    if(!r.ok)return null;
    let d=await r.json();
    if(typeof d==='string'){d=JSON.parse(d.replace(/^\s*```(?:json)?|```\s*$/g,''))}
    return validateAI(d,req);
  }catch(e){return null}finally{clearTimeout(tm)}
}
function renderAIBox(){
  const b=$('aiBox');if(!b)return;
  const ch=(k,l)=>`<button class="chip ${AIS[k]?'on':''}" onclick="AIS.${k}=!AIS.${k};renderAIBox()">${l}</button>`;
  b.innerHTML=`<h4>🍊 감귤 AI 추천</h4><p class="muted lt" style="margin:.2em 0">받고 싶은 것을 고르고 눌러 주세요. 연결이 안 되어 있어도 규칙 추천으로 알려 드려요.</p>
  <div class="row">${ch('words','📖 낯선 단어 풀이')}${ch('course','🧭 코스 안내')}</div>
  <button class="btn red" id="aiGo" onclick="runAI()" ${AIS.busy?'disabled':''}>${AIS.busy?'생각 중…':'추천 받기'}</button><div id="aiOut"></div>`;
}
async function runAI(){
  const tasks=['words','course'].filter(k=>AIS[k]);
  if(!tasks.length){toast('받고 싶은 것을 하나 이상 골라 주세요.');return}
  AIS.busy=true;renderAIBox();
  const req=buildAIRequest(tasks);
  const ai=await callAI(req);
  AIS.busy=false;renderAIBox();
  const res=ai||ruleRecommend(req);
  showAI(res,!!ai);saveCourseRec(ai?'AI':'규칙',res.course,res.words);
}
function thumb(src){return src?`<img class="thumb" src="${src}" alt="" onerror="this.remove()" title="AI로 만든 이미지">`:''}
function termImg(t){const C=window.TAMRA_CHAT;if(!C)return '';const x=C.terms.find(e=>e.img&&e.keys.some(k=>k===t||t.includes(k)));return x?x.img:''}
function showAI(r,fromAI){
  const lowNote=w=>w.confidence==='low'?' <small class="low">(확실하지 않아요. 확인해 보세요)</small>':'';
  let h=`<span class="src ${fromAI?'':'rule'}">${fromAI?'AI 추천':'규칙 추천 (AI 연결 안 함 또는 답을 쓸 수 없음)'}</span>`;
  if(r.words.length)h+=`<dl>${r.words.map(w=>`<dt>${thumb(termImg(w.term))}📖 ${esc(w.term)}</dt><dd>${w.meaning?esc(w.meaning):'아직 뜻을 확인하지 못했어요.'}${lowNote(w)}</dd>`).join('')}</dl>`;
  else if(AIS.words)h+=`<p>이번 사건 단서에서 풀이가 필요한 낯선 단어를 찾지 못했어요.</p>`;
  if(r.course){
    h+=`<p><b>🧭 ${esc(r.course.intro)}</b></p>`;
    if(r.course.days.length)h+=`<ol class="crs">${r.course.days.map(d=>`<li><b>DAY ${esc(d.day)}</b><br>${d.stops.map(s=>`${thumb(STOPS[s.id].img)}${STOPS[s.id].e} ${esc(STOPS[s.id].n)} — ${esc(s.why)}`).join('<br>')}</li>`).join('')}</ol>`;
    h+=(r.course.notes||[]).map(n=>`<div class="warn2">⚠️ ${esc(n)}</div>`).join('');
    h+=`<p><button class="btn dark" onclick="openCourse()">조건을 골라 맞춤 코스 만들기</button></p>`;
  }
  if(r.closing)h+=`<p>${esc(r.closing)}</p>`;
  h+=`<p class="muted lt">${SRC_NOTE}. 뜻풀이와 코스 정보는 참고용이니 중요한 내용은 공식 안내로 확인하세요.</p>`;
  $('aiOut').innerHTML=h;
}

/* ===== 첫 화면: 사건 카드를 고른 뒤부터 감귤 조수가 무작위로 인사한다 (규칙 대사. 말소리도 함께 난다) ===== */
const GREET=['오늘은 어떤 사건을 맡게 될까?','안녕하세요, 탐정님!','저는 감귤 조수예요.','필요하신 일이 있으면 맡겨 주세요.',
  '사건 파일을 천천히 골라 보세요.','단서는 꼼꼼하게, 추리는 차분하게!','오늘도 같이 힘내 봐요, 탐정님!','막히면 언제든 저를 불러 주세요.'];
let greetLast=-1,greetNext=0,greetHideAt=0,greetTyper=null;
function greetStop(){clearInterval(greetTyper);greetTyper=null;$('greet').classList.remove('on')}
function greetShow(){
  const o=WORLDS.office;if(!o||!o.gam)return;
  let i;do{i=Math.floor(Math.random()*GREET.length)}while(i===greetLast&&GREET.length>1);greetLast=i;
  const text=GREET[i],el=$('greet'),tx=$('greetTxt');
  tx.innerHTML=`<span class="typed"></span><span class="rest">${esc(text)}</span>`;
  el.style.left='0px';el.style.bottom='0px';el.classList.add('on');
  // 감귤 머리 위에 말풍선을 놓는다 (카메라 기준으로 화면 위치를 계산)
  const cv=renderer.domElement.getBoundingClientRect(),par=el.offsetParent.getBoundingClientRect();
  const v=o.gam.position.clone();v.y+=o.gam.scale.y*.9;v.project(o.cam);
  const x=cv.left-par.left+(v.x*.5+.5)*cv.width,y=cv.top-par.top+(-v.y*.5+.5)*cv.height;
  const w=el.offsetWidth,left=Math.max(10,Math.min(x-26,par.width-w-10));
  el.style.left=left+'px';el.style.bottom=Math.max(8,par.height-y+8)+'px';el.style.setProperty('--tail',Math.max(20,Math.min(x-left,w-20))+'px');
  let n=0;const typed=tx.querySelector('.typed'),rest=tx.querySelector('.rest');
  clearInterval(greetTyper);
  greetTyper=setInterval(()=>{n++;typed.textContent=text.slice(0,n);rest.textContent=text.slice(n);blip(text[n-1],'감귤 조수',n);if(n>=text.length){clearInterval(greetTyper);greetTyper=null}},55);
  greetHideAt=Date.now()+text.length*55+3200;
}
setInterval(()=>{
  const el=$('greet'),now=Date.now();
  const on=$('title').classList.contains('on')&&CASE_PICKED&&!document.querySelector('.panel.on')&&!document.hidden&&CUR===WORLDS.office;
  if(!on){if(el.classList.contains('on'))greetStop();greetNext=now+1500;return}
  if(el.classList.contains('on')){if(now>greetHideAt){greetStop();greetNext=now+2500+Math.random()*2500}return}
  if(now>=greetNext)greetShow();
},400);

/* ===== 시작 ===== */
buildOffice();buildMap();mapBuilt=true;
WORLDS.office.onPick=null;
initTitle();
try{localStorage.removeItem('tamra_save_v4')}catch(e){} // 예전 버전이 브라우저에 남긴 기록은 정리한다 (이제 기록은 서버에만)
showUi(['gate']);gateStep('choose');
(async()=>{ // 서버가 켜져 있고 로그인이 남아 있으면 바로 이어서, 아니면 선택 화면
  const r=await api('GET','/api/me');AUTH.server=r.ok&&('user' in r);
  if(AUTH.server&&r.user){AUTH.mode='user';AUTH.user=r.user;await afterLogin()}else gateStep('choose');
})();
setInterval(()=>{if(S&&S.intro&&!S.solved&&!document.hidden)S.sec=(S.sec||0)+1},1000); // 걸린 시간(초)
requestAnimationFrame(loop);
resize();

$('dlg').addEventListener('click',e=>{if(!e.target.closest('button'))finishTyping()});
$('exTxt').addEventListener('click',finishExTyping);
