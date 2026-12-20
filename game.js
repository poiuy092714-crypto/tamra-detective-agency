'use strict';
/* =====================================================================
   탐라 수사국 – 3D 추리 웹게임 프로토타입 (Three.js r149, 전역 THREE)
   ===================================================================== */
const $=id=>document.getElementById(id);
const V3=(x,y,z)=>new THREE.Vector3(x,y,z);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function rng(seed){let a=seed;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

/* ===== 저장 서비스: 지금은 localStorage, 나중에 로그인·서버 저장으로 교체 ===== */
const SaveService={
  key:'tamra_save_v3',
  async load(){try{return JSON.parse(localStorage.getItem(this.key))}catch(e){return null}},
  async save(d){try{localStorage.setItem(this.key,JSON.stringify(d));return true}catch(e){return false}}
};

/* ===== 소리 (간단한 합성음) ===== */
let AC=null;
function sfx(type){
  try{
    AC=AC||new (window.AudioContext||window.webkitAudioContext)();
    const tone=(f,t0,d,v,ty)=>{const o=AC.createOscillator(),g=AC.createGain();o.type=ty||'sine';o.frequency.value=f;
      g.gain.setValueAtTime(0,AC.currentTime+t0);g.gain.linearRampToValueAtTime(v,AC.currentTime+t0+.02);g.gain.exponentialRampToValueAtTime(.0001,AC.currentTime+t0+d);
      o.connect(g);g.connect(AC.destination);o.start(AC.currentTime+t0);o.stop(AC.currentTime+t0+d+.05)};
    if(type==='bell'){tone(1318,0,1.2,.18);tone(1760,.12,1.4,.12)}
    if(type==='ding'){tone(880,0,.35,.15);tone(1320,.08,.45,.12)}
    if(type==='hit'){tone(110,0,.5,.3,'sawtooth');tone(660,.02,.3,.15,'square')}
    if(type==='bad'){tone(160,0,.45,.2,'triangle');tone(120,.12,.5,.2,'triangle')}
    if(type==='ok'){tone(523,0,.3,.14);tone(659,.12,.3,.14);tone(784,.24,.5,.14)}
  }catch(e){}
}

/* =====================================================================
   게임 데이터
   ===================================================================== */
const EV={
 E1:{t:'명주 백 통의 속옷',x:'할망의 속옷을 짓는 데는 명주 백 통이 필요했으나 아흔아홉 통만 모였고, 다리는 끝내 놓이지 못했다.',s:'구전 설화(속옷·다리 이야기)'},
 E2:{t:'치마폭의 흙',x:'할망이 치마폭에 흙을 담아 나르다 터진 구멍으로 흙이 새어 오름이 되었다고 전한다.',s:'구전 설화(창조 이야기)'},
 E2b:{t:'오름의 수는 전승마다 다르다',x:'삼백예순여덟 개라는 이야기가 널리 알려져 있으나, 오름의 수는 이본마다 다르게 전한다.',s:'구전 설화 비교 정리'},
 E3:{t:'물장오리의 위치',x:'물장오리는 한라산 북쪽, 제주시 쪽에 있는 산정의 못이다. 밑 없는 못이라는 전승이 있다.',s:'구전 설화·지명 자료'},
 E4:{t:'영실의 오백장군',x:'오백장군 바위는 한라산 영실의 기암 지대에 있다고 전한다.',s:'구전 설화(오백장군 전승)'},
 E5:{t:'산방산의 유래',x:'할망이 한라산 봉우리를 뽑아 던져 산방산이 되었다는 이야기. 이본에 따라 주인공이 다르기도 하다.',s:'구전 설화(산방산 유래)'}
};

/* 장소: base=기본 카메라, hot=조사 지점(3D 좌표) */
const LOCS={
 gwangot:{name:'조천 관곶',w:'fish',map:[7.6,-5.2],npc:[2.4,0,2.4],
   cam:{pos:[0,2.5,10],look:[0,1.4,0]},
   hot:[{kind:'float',p:[6,2.2,-14],t:'수평선 너머',d:'맑은 날에는 바다 건너 먼 땅이 아련히 보인다고들 한다. 할망이 놓으려던 다리는 저 너머를 향했을까.'},
        {kind:'sign',p:[-3.4,0,2.6],t:'옛이야기 안내판',d:'바닷가 바위 곁에 낡은 안내판이 서 있다. 속옷과 다리 이야기가 적혀 있다.',e:'E1',txt:'속옷과 다리\n이야기'}]},
 mul:{name:'물장오리오름',w:'elder',map:[3.6,-3.9],npc:[2.8,0,0.8],
   cam:{pos:[0,2.7,10],look:[0,1.3,0]},
   hot:[{kind:'sign',p:[4.8,0,3.4],t:'오름 능선 해설판',d:'능선 아래 해설판이 있다. 오름이 어떻게 생겼는지 전하는 이야기가 적혀 있다.',e:'E2',txt:'오름은\n어떻게 생겼나'},
        {kind:'float',p:[9,3,-9],t:'멀리 이어진 오름들',d:'능선 너머로 크고 작은 오름이 겹겹이 이어진다. 해설판 한 귀퉁이에는 오름의 수에 관한 설명이 적혀 있다.',e:'E2b'},
        {kind:'stone',p:[-0.6,0,2.2],t:'못가의 표지석',d:'고요한 못 곁에 표지석이 있다. 이곳의 위치와 전승이 새겨져 있다.',e:'E3',txt:'물장오리'}]},
 youngsil:{name:'한라산 영실',w:'oh',map:[-3.4,1.6],npc:[1.8,0,1.2],
   cam:{pos:[0,2.7,10],look:[0,2,0]},
   hot:[{kind:'sign',p:[-4.8,0,3.4],t:'기암 군락 안내문',d:'우뚝한 바위들 앞에 안내문이 서 있다. 오백장군 바위의 내력이 적혀 있다.',e:'E4',txt:'영실 기암\n오백장군'},
        {kind:'float',p:[7,2.4,-3],t:'안개',d:'안개가 바위 사이로 흘러든다. 금세 바위들이 움직이는 듯하다.'}]},
 sanbang:{name:'산방산',w:'sea',map:[-8.6,4.3],npc:[1.6,0,1.8],
   cam:{pos:[0,2.5,10.5],look:[0,2.4,0]},
   hot:[{kind:'sign',p:[-3.2,0,3.4],t:'절벽 아래 설명판',d:'깎아지른 절벽 아래 설명판이 있다. 산의 유래 이야기가 적혀 있다.',e:'E5',txt:'산방산의\n유래'},
        {kind:'float',p:[6,1.4,3.6],t:'해안 바위',d:'바닷바람이 짠 내를 실어 온다. 산 아래 바다에는 오늘도 파도가 친다.'}]}
};

/* type: T 사실 · F 거짓(ev로 반박) · N 이본 차이(모순 아님) */
const WIT={
 fish:{name:'조천 바닷가 어부',role:'관곶 앞바다에서 평생 일한 어부',loc:'gwangot',st:[
  {ty:'T',t:'할망은 제주를 만든 거인 여신이라오. 한라산을 베개 삼아 누웠다고도 하지.',p:'산이 워낙 크니, 그걸 베고 누울 만한 분이라고 옛사람들이 상상한 게지.'},
  {ty:'F',ev:'E1',t:'속옷을 지어 주면 다리를 놓아 준다기에, 열 통이면 족할 명주를 다 못 모아 다리를 못 놓았수다.',p:'어… 열 통이었나, 스무 통이었나. 아무튼 그쯤이었수다.',fix:'열 통이 아니라 백 통이 필요했수다. 아흔아홉 통까지 모았는데 한 통이 모자랐지.'},
  {ty:'F',ev:'E1',t:'그래도 다리는 끝내 완성되었소. 지금도 그 다리로 육지까지 건너다닌다오.',p:'아, 그게… 어릴 적 그렇게 들었는데 말이오.',fix:'아니, 다리는 끝내 놓이지 못했소. 내가 말이 앞섰구려.'},
  {ty:'N',t:'할망의 최후는 물장오리가 아니라 죽솥이라고 하는 이도 있소.',p:'이야기가 여러 갈래로 전해지니 그런 게요. 이 사람 저 사람 다르게 들었지.'}]},
 elder:{name:'오름 지킴이 노인',role:'물장오리 아래 마을의 안내인',loc:'mul',st:[
  {ty:'F',ev:'E2',t:'오름은 할망이 한라산 흙을 삽으로 퍼서 일부러 쌓아 만든 것이오.',p:'삽이었나, 곡괭이였나… 뭐, 그렇게 열심히 쌓았다 이 말이오.',fix:'치마폭에 흙을 담아 나르다 치마가 해져 구멍이 났소. 그 구멍으로 흘러 오름이 되었다고들 하오.'},
  {ty:'F',ev:'E3',t:'물장오리는 한라산 남쪽 서귀포 쪽에 있는 못이오.',p:'남쪽… 이었던가? 하도 오래돼서 방향이 헷갈리오.',fix:'북쪽, 제주시 쪽이오. 내가 방향을 헷갈렸구려.'},
  {ty:'T',t:'그 못은 밑이 없다고 전하지. 깊이를 재려 들어간 할망이 나오지 못했다는 이야기라오.',p:'그래서 물장오리를 밑 없는 못이라 부르는 것이오.'},
  {ty:'F',ev:'E2b',t:'오름은 정확히 삼백예순여덟 개이고, 어느 전승이든 그 수는 똑같소.',p:'어느 마을에서든 다 그렇게 말한다오. 틀림없소.',fix:'수는 전승마다 다르게 전하오. 삼백예순여덟이라는 얘기가 널리 퍼졌을 뿐이오.'}]},
 oh:{name:'영실 탐방 해설사',role:'영실 탐방로에서 일하는 해설사',loc:'youngsil',st:[
  {ty:'T',t:'오백 형제가 있었다고 하오. 흉년이 든 해에 어머니는 형제들을 먹이려 죽을 끓였지요.',p:'그 어머니의 마음을 생각하면 지금도 짠하답니다.'},
  {ty:'N',t:'그 어머니를 설문대할망이라 전하는 이도 있습니다.',p:'그렇게 전하는 이도, 아닌 이도 있어요. 이야기란 입에서 입으로 다르게 가는 법이니까요.'},
  {ty:'T',t:'솥에 빠진 어머니를 모르고 죽을 먹은 형제들이 나중에 알고 통곡하다 바위가 되었다고 합니다.',p:'지금 영실에 줄지어 선 기암들이 그 형제들이라고 전하지요.'}]},
 sea:{name:'산방산 아래 해녀 할머니',role:'평생 이 바다에서 물질한 해녀',loc:'sanbang',st:[
  {ty:'T',t:'산방산은 할망이 한라산 꼭대기를 뽑아 던진 것이 떨어진 산이라 하오.',p:'이야기마다 주인공이 달라지기도 하지만, 한라산 봉우리라는 건 같소.'},
  {ty:'F',ev:'E5',t:'그때 뽑아 던진 봉우리가 떨어져 성산 일출봉이 되었다오.',p:'일출봉도 모양이 비슷하지 않소? 아무튼 그렇소.',fix:'…산방산이지. 말이 헛나갔소.'},
  {ty:'F',ev:'E4',t:'영실의 오백장군 바위는 이 산방산 바로 옆에 줄지어 서 있소.',p:'오백 개나 되니 가까이 모여 있어야 어울리지 않겠소?',fix:'영실은 한라산 쪽 기암 지대요. 여기가 아니오.'},
  {ty:'T',t:'오백장군은 할망의 아들들이라고도 하오. 어머니를 잃고 바위가 되었다는 얘기가 있지.',p:'이 이야기도 전하는 이마다 조금씩 다르오.'}]}
};
const TOTAL_F=Object.values(WIT).reduce((a,w)=>a+w.st.filter(s=>s.ty==='F').length,0);
const FACTS=[
 '설문대할망은 제주를 만든 거인 여신으로 전해집니다.',
 '치마폭에 담아 나르던 흙이 터진 구멍으로 새어 오름이 되었다고 합니다. 오름의 수는 전승마다 다릅니다.',
 '속옷에 명주 백 통이 필요했는데 한 통이 모자라, 육지로 가는 다리는 끝내 놓이지 못했습니다.',
 '할망의 최후는 한라산 북쪽 물장오리의 못 이야기, 그리고 오백장군의 죽솥 이야기 등 이본이 여럿입니다.',
 '한라산 봉우리를 뽑아 던진 것이 산방산이 되었다고 전합니다.',
 '오백장군 바위는 한라산 영실의 기암 지대에 있다고 전합니다.'
];

/* 의뢰 도입부 대사: who='나'는 플레이어(조사관) */
const INTRO=[
 {who:'지아',t:'저… 여기가 탐라 수사국 맞나요? 비가 와서 문이 닫혀 있을까 봐 걱정했어요.',btn:'어서 오세요. 무슨 일이시죠?'},
 {who:'지아',t:'저는 지아라고 해요. 제 조카 하준이가 이번 방학 숙제로 「제주의 신화」 발표를 해야 하거든요. 주제는 설문대할망이에요.',btn:'설문대할망이요?'},
 {who:'지아',t:'제주를 만든 거인 여신 이야기예요. 한라산을 베고 누울 만큼 커서, 오름도 만들고 산도 옮겼다고 해요. 하준이가 그 이야기에 푹 빠졌어요.',btn:'그런데 무엇이 문제인가요?'},
 {who:'지아',t:'숙제를 도우려고 제주에 사는 어르신 네 분께 이야기를 들었어요. 그런데 이상해요. 숫자도, 장소도, 심지어 같은 이야기의 결말까지 서로 달라요.',btn:'어느 쪽이 맞는지 가려 달라는 말씀이군요.'},
 {who:'지아',t:'네! 틀린 이야기를 그대로 발표하면 하준이가 속상할 거예요. 한 번만 확인해 주실래요?',btn:'맡겠습니다. 다만 먼저 알아 두세요.'},
 {who:'나',t:'이야기에는 두 종류가 있습니다. 하나는 자료와 어긋나는 \'틀린 말\', 다른 하나는 전하는 사람마다 조금씩 다른 \'이본\'이에요. 이본은 틀린 게 아닙니다.',btn:'(고개를 끄덕인다)'},
 {who:'감귤 조수',t:'안녕하세요, 조사관님! 조수 감귤이에요. 막히면 언제든 저를 불러 주세요. 힌트는 드리지만, 정답은 조사관님이 직접 찾으셔야 해요. 힌트를 쓴 횟수는 기록에 남는답니다!',btn:'든든하군. 잘 부탁해.'},
 {who:'지아',t:'다르게 전해지는 것과 틀린 건 다르다는 거죠? 아하! 그럼 믿고 맡길게요. 제주 곳곳을 돌아보고, 증거로 하나하나 확인해 주세요.',btn:'수사를 시작한다'}
];
const OUTRO=[
 {who:'지아',t:'정말 고마워요! 어르신들 이야기 속 틀린 부분이 이렇게 많았다니… 이제 하준이에게 제대로 알려 줄 수 있겠어요.',btn:'정리한 내용을 발표 자료로 드리겠습니다.'},
 {who:'지아',t:'그리고 이야기를 알고 나니까 직접 가 보고 싶어졌어요. 하준이랑 이야기 속 장소들을 돌아봐야겠어요!',btn:'발표 자료와 여행 코스를 받는다'}
];

/* =====================================================================
   상태
   ===================================================================== */
let S,profile;
function freshRun(){return {ev:[],lives:4,fixed:{},hints:0,mistakes:0,hot:{},hl:{},loc:null,solved:false,intro:false}}
S=freshRun();profile={name:'',xp:0,cases:{}};
function persist(){return SaveService.save({profile,run:S})}
function fixedCount(){return Object.values(S.fixed).reduce((a,b)=>a+b.length,0)}
function hasF(w){return WIT[w].st.some(s=>s.ty==='F')}
function witDone(w){return (S.fixed[w]||[]).length>=WIT[w].st.filter(s=>s.ty==='F').length}

/* =====================================================================
   3D 기반: 렌더러, 월드, 카메라 리그, 피킹
   ===================================================================== */
const root=$('game');
const renderer=new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
root.insertBefore(renderer.domElement,root.firstChild);
const canvas=renderer.domElement;
function resize(){const w=root.clientWidth,h=root.clientHeight;renderer.setSize(w,h,false);Object.values(WORLDS).forEach(x=>{x.cam.aspect=w/h;x.cam.updateProjectionMatrix()})}
window.addEventListener('resize',resize);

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
let last=performance.now();
function loop(now){
  requestAnimationFrame(loop);
  const dt=Math.min(.05,(now-last)/1000);last=now;const t=now/1000;
  runTweens(dt);
  if(CUR){updateWorld(CUR,t,dt);renderer.render(CUR.scene,CUR.cam)}
}
function showWorld(id,snap){CUR=WORLDS[id];if(snap){CUR.cp.copy(CUR.base.pos);CUR.cl.copy(CUR.base.look)}resize()}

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
canvas.addEventListener('pointerdown',e=>{pointer.down=true;pointer.moved=false;pointer.sx=pointer.lx=pointer.x=e.clientX;pointer.sy=pointer.ly=pointer.y=e.clientY;canvas.setPointerCapture(e.pointerId)});
canvas.addEventListener('pointermove',e=>{
  if(pointer.down&&CUR&&CUR.drag){
    const dx=e.clientX-pointer.sx,dy=e.clientY-pointer.sy;
    if(Math.abs(dx)+Math.abs(dy)>5)pointer.moved=true;
    if(CUR.orbit){
      // 지도: 놓아도 그대로 유지되는 넓은 회전 (좌우 약 ±90°, 위아래 틸트)
      if(pointer.moved){CUR.tyaw=clamp(CUR.tyaw-(e.clientX-pointer.lx)*.008,-6.4,6.4);CUR.tpit=clamp(CUR.tpit+(e.clientY-pointer.ly)*.005,-.5,.45);canvas.style.cursor='grabbing'}
    }else{CUR.tyaw=clamp(-dx*.004,-.6,.6);CUR.tpit=clamp(dy*.003,-.25,.25)}
    pointer.lx=e.clientX;pointer.ly=e.clientY;
  }else if(!pointer.down){const pk=pickAt(e.clientX,e.clientY);canvas.style.cursor=(pk&&pk.type!=='ground')?'pointer':(CUR&&CUR.orbit?'grab':'default')}
});
canvas.addEventListener('wheel',e=>{
  if(!CUR||!CUR.orbit)return;e.preventDefault();
  CUR.zoom=clamp((CUR.zoom||1)*(e.deltaY>0?1.08:.92),.5,1.3);
},{passive:false});
canvas.addEventListener('pointerup',e=>{
  pointer.down=false;if(CUR&&CUR.orbit)canvas.style.cursor='grab';
  if(!pointer.moved){const p=pickAt(e.clientX,e.clientY);if(p&&CUR&&CUR.onPick)CUR.onPick(p)}
});

/* =====================================================================
   3D 빌더 (로우폴리)
   ===================================================================== */
function M(c,o){return new THREE.MeshStandardMaterial(Object.assign({color:c,flatShading:true,roughness:.92,metalness:0},o||{}))}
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
  hg.add(sph(.3,skin,0,0,0,1,1.08,1));
  [-.11,.11].forEach(x=>hg.add(sph(.035,0x1a1a1a,x,.03,.27,1,1.3,1,{},0)));
  hg.add(box(.13,.018,.02,0x8a4a3a,0,-.11,.28));
  const hat=o.hat;
  if(hat==='straw'){hg.add(cyl(.62,.62,.05,0xc9a665,0,.22,0,14));hg.add(cyl(.28,.32,.2,0xd8b878,0,.33,0,10))}
  if(hat==='white'){hg.add(sph(.3,0xf2f2f2,0,.16,-.1,1.02,.72,1.0));hg.add(box(.16,.12,.06,0xf2f2f2,0,-.2,.24))}
  if(hat==='scarf'){hg.add(sph(.32,0x1d3a66,0,.1,-.03,1.03,.8,1.03));hg.add(sph(.1,0x1d3a66,0,.1,-.36,1,1,1))}
  if(hat==='cap'){hg.add(sph(.32,0x3f6b3a,0,.1,-.02,1.03,.75,1.03));hg.add(box(.4,.04,.28,0x3f6b3a,0,.06,.3))}
  if(hat==='hair'){hg.add(sph(.33,0x1c1714,0,.06,-.06,1.05,1,1.05));hg.add(box(.42,.65,.2,0x1c1714,0,-.3,-.25))}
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

/* 조사 지점(핫스팟) */
function addHotspot(w,key,h){
  const g=new THREE.Group();g.position.set(...h.p);
  const hasBody=h.kind==='sign'||h.kind==='stone';
  let top=1.9;
  if(h.kind==='sign'){
    g.add(box(.12,1.6,.12,0x5a3d22,0,.8,0));
    const board=box(1.5,.95,.08,0x8a6a40,0,1.65,0);g.add(board);
    const face=new THREE.Mesh(new THREE.PlaneGeometry(1.4,.85),new THREE.MeshBasicMaterial({map:textTex(h.txt||h.t,512,300,'#7a5a36','#f6ecd2',48)}));
    face.position.set(0,1.65,.05);g.add(face);top=2.6;
  }
  if(h.kind==='stone'){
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
  w.scene.add(g);w.pick.push(g);w.hots=w.hots||{};w.hots[key]=g;
  return g;
}
function markHotDone(g){
  g.userData.dia.material.color.set(0x7fe0a0);g.userData.dia.material.emissive.set(0x2fa05a);g.userData.ring.visible=false;
}

/* ===== 감귤 조수 캐릭터 (조수 모자) ===== */
function gamModel(){
  const g=new THREE.Group();
  g.add(sph(.4,0xf59b1f,0,.44,0,1.05,.92,1.05,{roughness:.5},2));
  const stem=cyl(.025,.03,.1,0x4a6a2a,0,.83,0,5);g.add(stem);
  const leaf=cone(.1,.34,0x3f9a3f,.1,.9,0,5);leaf.rotation.z=-.9;g.add(leaf);
  [-.14,.14].forEach(x=>{g.add(sph(.06,0xffffff,x,.5,.33,1,1.2,.6,{},0));g.add(sph(.032,0x111111,x,.5,.37,1,1.2,.6,{},0))});
  const sm=new THREE.Mesh(new THREE.TorusGeometry(.09,.017,6,12,Math.PI),M(0x7a2a10));sm.position.set(0,.4,.37);sm.rotation.z=Math.PI;g.add(sm);
  [-.2,.2].forEach(x=>g.add(sph(.05,0xff7a5a,x,.4,.34,1,.7,.4,{},0)));
  // 조수 모자(탐정 캡)
  const hat=new THREE.Group();hat.position.set(0,.74,0);hat.rotation.z=.12;
  hat.add(sph(.3,0x7a5a36,0,.04,0,1.05,.55,1.05));hat.add(box(.38,.035,.22,0x5e4426,0,-.01,.28));hat.add(cyl(.31,.31,.05,0x3a2a18,0,-.02,0,12));
  hat.add(box(.09,.09,.02,0xd9a94a,0,.02,.32));g.add(hat);
  g.add(sph(.09,0x7a4a20,-.16,.03,.14,1,.6,1.3,{},0));g.add(sph(.09,0x7a4a20,.16,.03,.14,1,.6,1.3,{},0));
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
  const pl=new THREE.PointLight(0xffc98a,1.35,9);pl.position.set(-1,1.45,-.1);pl.castShadow=true;pl.shadow.mapSize.set(1024,1024);s.add(pl);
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
  const peak=3.1*Math.exp(-(x*x*.035+z*z*.075))*clamp(base*3,0,1);
  const n=(Math.sin(x*1.3)*Math.cos(z*1.1)+Math.sin(x*.5+z*.8)*.6)*.12*clamp(base*3,0,1);
  return Math.max(-.55,base*2.1-.5)+peak+n;
}
function buildMap(){
  const w=mkWorld('map',gradTex('#0d2b3d','#6fb8c8'),[0x6fb8c8,26,70]);
  const s=w.scene;lights(w,{sky:0xbfe4ff,ground:0x3a5a40,hemi:.75,sun:0xfff0d0,sunI:.9,sunPos:[10,18,8]});
  const geo=new THREE.PlaneGeometry(34,19,130,76);geo.rotateX(-Math.PI/2);
  const p=geo.attributes.position,col=new Float32Array(p.count*3),r=rng(7);
  for(let i=0;i<p.count;i++){
    const x=p.array[i*3],z=p.array[i*3+2],h=hf(x,z);p.array[i*3+1]=h;
    let c;if(h<.02)c=[.78,.7,.48];else if(h<1.4)c=[.36+r()*.06,.6+r()*.06,.3];else if(h<2.5)c=[.28,.46+r()*.05,.28];else if(h<4.1)c=[.45,.43,.4];else c=[.78,.78,.76];
    col.set(c,i*3);
  }
  geo.setAttribute('color',new THREE.BufferAttribute(col,3));geo.computeVertexNormals();
  const terr=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.95}));terr.receiveShadow=true;terr.castShadow=true;s.add(terr);
  // 바다
  const sea=ocean(w,0,90,60,0x2a7d9c);
  // 오름 소품: 작은 봉우리와 나무
  const tr=rng(14);for(let i=0;i<70;i++){const x=(tr()-.5)*28,z=(tr()-.5)*14,h=hf(x,z);if(h>.35&&h<2.4){const t=tree(x,z,.28+tr()*.12);t.position.y=h-.03;s.add(t)}}
  // 한라산 이름표
  const hl=labelSprite('한라산',2.4);hl.position.set(0,4.6,0);s.add(hl);
  // 구름·배
  const cl1=cloud(-10,7,-4,1.2),cl2=cloud(9,8,2,1.5);s.add(cl1,cl2);
  w.upd.push((t)=>{cl1.position.x=((t*.5+20)%44)-22;cl2.position.x=((t*.35+32)%44)-22});
  const boat=new THREE.Group();boat.add(box(1.2,.25,.5,0x8a5a32,0,.1,0));boat.add(cyl(.03,.03,1.2,0x4a3a22,0,.8,0,5));boat.add(box(.02,.8,.6,0xf4eee0,.04,.9,.1));boat.position.set(-13,0,-5);s.add(boat);
  w.upd.push(t=>{boat.position.y=.05+Math.sin(t*1.3)*.07;boat.rotation.z=Math.sin(t*1.1)*.06});
  // 핀(깃발)
  w.pins={};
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
    w.upd.push(t=>{flag.rotation.y=Math.sin(t*2+x)*.25;ring.scale.setScalar(1+((t*.8+x)%1)*.8);ring.material.opacity=.8*(1-((t*.8+x)%1));
      if(beam.visible){beam.material.opacity=.28+Math.sin(t*3+x)*.1;gem.position.y=3.1+Math.sin(t*2.4+x)*.15;gem.rotation.y=t*1.6;sp.rotation.y=t*.6;sp.position.y=Math.sin(t*2+x)*.1}});
    s.add(g);w.pick.push(g);w.pins[k]=g;
  });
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
  hg.add(sph(.28,skin,0,0,0,1,1.08,1));
  [-.1,.1].forEach(x=>hg.add(sph(.035,0x1a1a1a,x,.03,.26,1,1.3,1,{},0)));
  hg.add(box(.13,.018,.02,0x8a4a3a,0,-.11,.27));
  hg.add(cyl(.52,.52,.04,0x3a2a1c,0,.2,0,14));hg.add(cyl(.27,.31,.26,0x4a3626,0,.34,0,12));hg.add(cyl(.315,.315,.06,0x1a120a,0,.25,0,12));
  const mkArm=x=>{const p=new THREE.Group();p.position.set(x,1.62,0);p.add(box(.14,.62,.14,coat,0,-.28,0));p.add(sph(.08,skin,0,-.62,0,1,1,1,{},0));g.add(p);return p};
  g.userData.armL=mkArm(-.44);g.userData.armR=mkArm(.44);g.userData.head=hg;
  g.traverse(m=>{if(m.isMesh)m.castShadow=true});
  return g;
}
const WALK={minX:-9,maxX:9,minZ:-2.2,maxZ:7.5};
function walkActive(){
  return !!(CUR&&LOCS[CUR.id]&&!EX&&$('sceneUi').classList.contains('on')&&!$('dlg').classList.contains('on')&&!document.querySelector('.panel.on')&&!traveling&&!$('fade').classList.contains('on'));
}
function interactNear(){
  if(!walkActive()||!CUR.near)return;
  const a=CUR.near;CUR.go=null;
  if(a.kind==='hot')examine(CUR.id,a.i);else if(a.kind==='npc')meet(CUR.id);
}
addEventListener('keydown',e=>{
  if(e.target&&e.target.tagName==='INPUT')return;
  const k=e.key.toLowerCase();
  const dlgOn=$('dlg').classList.contains('on');
  if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k)&&(walkActive()||dlgOn))e.preventDefault();
  if(document.activeElement&&document.activeElement.tagName==='BUTTON'&&(k===' '||k==='enter')&&(walkActive()||dlgOn)){document.activeElement.blur()}
  keys.add(k);
  if(e.repeat)return;
  if(k===' '||k==='e'||k==='enter'){
    if(dlgOn){const b=$('dCh').querySelector('button');if(b)b.click()}
    else interactNear();
  }
  if(k==='escape'&&dlgOn&&!EX)closeDlg();
  if(k==='h'&&CUR&&LOCS[CUR.id]&&!dlgOn&&!document.querySelector('.panel.on'))hint();
});
addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
addEventListener('blur',()=>keys.clear());

function setupWalk(w,k){
  const L=LOCS[k];
  const p=hero();p.position.set(0,0,5);p.rotation.y=Math.PI;w.scene.add(p);w.player=p;
  w.pp={x:0,z:5,face:Math.PI,ph:0};w.go=null;w.follow=true;w.near=null;
  const gh=new THREE.Mesh(new THREE.PlaneGeometry(90,70),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));
  gh.rotation.x=-Math.PI/2;gh.position.set(0,.02,0);gh.userData.pick={type:'ground'};w.scene.add(gh);w.pick.push(gh);
  const obs=[];L.hot.forEach(h=>{if(h.kind==='sign'||h.kind==='stone')obs.push([h.p[0],h.p[2],.65])});obs.push([L.npc[0],L.npc[2],.95]);
  w.acts=L.hot.map((h,i)=>({kind:'hot',i,x:clamp(h.p[0],WALK.minX,WALK.maxX),z:clamp(h.p[2],WALK.minZ,WALK.maxZ),r:h.kind==='float'?2.8:2.1,rad:h.kind==='float'?0:1.5,label:h.t+' 살펴보기'}));
  w.acts.push({kind:'npc',x:L.npc[0],z:L.npc[2],r:2.5,rad:1.9,label:WIT[L.w].name+'의 이야기 듣기'});
  w.followCam=snap=>{const pp=w.pp;setCam(w,[pp.x*.9,L.cam.pos[1]+1.6,pp.z+8.2],[pp.x*.9,L.cam.look[1]-.1,pp.z-2.4],snap)};
  w.followCam(true);
  w.upd.push((t,dt)=>{
    const pp=w.pp;let dx=0,dz=0;
    if(CUR===w&&walkActive()){
      if(keys.has('arrowleft')||keys.has('a'))dx-=1;
      if(keys.has('arrowright')||keys.has('d'))dx+=1;
      if(keys.has('arrowup')||keys.has('w'))dz-=1;
      if(keys.has('arrowdown')||keys.has('s'))dz+=1;
      if(dx||dz)w.go=null;
      else if(w.go){
        w.go.t+=dt;const ax=w.go.x-pp.x,az=w.go.z-pp.z,d=Math.hypot(ax,az);
        if(d<.25||w.go.t>7){const act=d<.6?w.go.act:null;w.go=null;if(act)act()}else{dx=ax/d;dz=az/d}
      }
    }
    const moving=!!(dx||dz);
    if(moving){
      const l=Math.hypot(dx,dz);dx/=l;dz/=l;
      let nx=clamp(pp.x+dx*3.4*dt,WALK.minX,WALK.maxX),nz=clamp(pp.z+dz*3.4*dt,WALK.minZ,WALK.maxZ);
      obs.forEach(o=>{const ox=nx-o[0],oz=nz-o[1],d=Math.hypot(ox,oz),m=o[2]+.35;if(d<m&&d>0){nx=o[0]+ox/d*m;nz=o[1]+oz/d*m}});
      pp.x=nx;pp.z=nz;
      let df=Math.atan2(dx,dz)-pp.face;df=Math.atan2(Math.sin(df),Math.cos(df));pp.face+=df*Math.min(1,dt*12);
      pp.ph+=dt*10;
    }
    const sw=moving?Math.sin(pp.ph):0,u=p.userData;
    u.legL.rotation.x=sw*.8;u.legR.rotation.x=-sw*.8;u.armL.rotation.x=-sw*.6;u.armR.rotation.x=sw*.6;
    p.position.set(pp.x,moving?Math.abs(Math.cos(pp.ph))*.06:0,pp.z);p.rotation.y=pp.face;
    u.head.position.y=1.98+Math.sin(t*1.8)*.01;
    // 감귤이 뒤따라온다
    const g=w.gam;
    if(g&&g.visible){const k2=Math.min(1,dt*2.6);g.position.x+=(pp.x-1.2-g.position.x)*k2;g.position.z+=(pp.z+1.0-g.position.z)*k2}
    // 가까운 조사 대상 찾기
    let best=null,bd=1e9;
    if(CUR===w&&walkActive())w.acts.forEach(a=>{const d=Math.hypot(a.x-pp.x,a.z-pp.z);if(d<=a.r&&d<bd){bd=d;best=a}});
    w.near=best;
    const pr=$('prompt');
    if(CUR===w){if(best){pr.innerHTML=`<b>Space</b> / <b>E</b> &nbsp;${best.label}`;pr.classList.add('on')}else pr.classList.remove('on')}
    if(w.follow)w.followCam(false);
  });
  w.onPick=pk=>{
    if(!walkActive())return;
    const go=(x,z,rad,act)=>{
      const dx=w.pp.x-x,dz=w.pp.z-z,d=Math.hypot(dx,dz)||1;
      w.go={x:clamp(x+dx/d*Math.min(d,rad),WALK.minX,WALK.maxX),z:clamp(z+dz/d*Math.min(d,rad),WALK.minZ,WALK.maxZ),act,t:0};
    };
    if(pk.type==='ground'){w.go={x:clamp(pk.point.x,WALK.minX,WALK.maxX),z:clamp(pk.point.z,WALK.minZ,WALK.maxZ),act:null,t:0}}
    else if(pk.type==='hot'||pk.type==='npc'){
      const a=pk.type==='hot'?w.acts[pk.i]:w.acts[w.acts.length-1];
      const act=()=>a.kind==='hot'?examine(k,a.i):meet(k);
      if(Math.hypot(a.x-w.pp.x,a.z-w.pp.z)<=a.r)act();else go(a.x,a.z,a.rad,act);
    }
    else if(pk.type==='gam')hint();
  };
}

/* =====================================================================
   월드 3: 장소 장면 4개
   ===================================================================== */
function buildLoc(k){
  const L=LOCS[k];let w;
  if(k==='gwangot'){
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
  if(k==='mul'){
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
  if(k==='youngsil'){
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
  if(k==='sanbang'){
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
function showUi(ids){['title','mapUi','sceneUi','examUi'].forEach(i=>$(i).classList.toggle('on',ids.includes(i)))}
function closeP(id){$(id).classList.remove('on')}
function toast(t){const e=$('toast');e.innerHTML=t;e.classList.add('on');clearTimeout(e._t);e._t=setTimeout(()=>e.classList.remove('on'),2600)}
function updHud(){
  document.querySelectorAll('.evN').forEach(e=>e.textContent=S.ev.length);
  const h=[0,1,2,3].map(i=>`<i class="${i<S.lives?'on':''}">♥</i>`).join('');
  ['heartsM','heartsS','heartsE'].forEach(i=>$(i).innerHTML=h);
  $('progM').textContent=`바로잡은 거짓 ${fixedCount()} / ${TOTAL_F}`;
}
function fadeTo(fn,delay){
  $('fade').classList.add('on');
  setTimeout(()=>{fn();setTimeout(()=>$('fade').classList.remove('on'),delay||150)},470);
}
let typer;
function say(who,text,src,choices,me){
  const d=$('dlg');d.classList.add('on');const wh=$('dWho');wh.textContent=who;wh.className='who'+(me?' me':'')+(who==='감귤 조수'?' gam':'');$('dSrc').textContent=src?'출처: '+src:'';
  const el=$('dTxt');el.textContent='';let i=0;clearInterval(typer);
  typer=setInterval(()=>{el.textContent=text.slice(0,++i);if(i>=text.length)clearInterval(typer)},20);
  $('dCh').innerHTML='';
  (choices||[]).forEach(c=>{const b=document.createElement('button');b.textContent=c.l;b.onclick=c.f;$('dCh').appendChild(b)});
}
function closeDlg(){clearInterval(typer);$('dlg').classList.remove('on')}
function runSeq(lines,done,world){
  let i=0;
  const next=()=>{
    if(i>=lines.length){closeDlg();if(world)world.talk=false;done&&done();return}
    const L=lines[i++];if(world)world.talk=(L.who==='지아');
    say(L.who,L.t,'',[{l:L.btn||'다음 ▶',f:next}],L.who==='나');
  };next();
}

/* =====================================================================
   게임 흐름
   ===================================================================== */
function initTitle(){
  showWorld('office',true);showUi(['title']);
  const w=WORLDS.office;w.jia.visible=false;w.door.rotation.y=0;w.doorGlow.intensity=0;
  setCam(w,[-.9,1.75,-3.2],[0,1.4,1.5],true);
}
function beginGame(){
  profile.name=($('nickIn').value.trim()||'이름 없는 조사관');
  S=freshRun();persist();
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
function continueGame(){S=Object.assign(freshRun(),S);goMap(true)}

function goMap(first){
  closeDlg();closeP('pGoals');
  const go=()=>{
    const w=WORLDS.map;showWorld('map',true);showUi(['mapUi']);updHud();refreshPins();
    const l=S.loc&&LOCS[S.loc];if(l){const y=hf(l.map[0],l.map[1]);w.tok.position.set(l.map[0]+.9,y+.6,l.map[1]+.9);w.tok.userData.y0=y+.6}
    setCam(w,[0,11,13.5],[0,.6,.2],true);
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
    const w=WORLDS[k];w.talk=false;w.follow=true;w.go=null;w.player.visible=true;w.gam.visible=true;w.followCam(true);keys.clear();
    showWorld(k,true);showUi(['sceneUi']);$('sceneName').textContent=LOCS[k].name;updHud();closeDlg();
    if(!S.seen)S.seen={};
    if(!S.seen[k]){S.seen[k]=true;gamSay('방향키(WASD)로 걸어 다니다가 반짝이는 것이나 인물 가까이에서 Space를 눌러 조사해요. 클릭으로 이동해도 돼요. 막히면 H키나 저를 눌러 주세요!',[{l:'알겠어',f:gamHide}],12000)}
  });
}
function examine(k,i){
  const h=LOCS[k].hot[i];S.hot[k+i]=true;
  say('조사 · '+h.t,h.d,h.e?EV[h.e].s:'',[{l:'닫기',f:closeDlg}]);
  markHotDone(WORLDS[k].hots[k+i]);
  if(h.e&&!S.ev.includes(h.e)){S.ev.push(h.e);sfx('ding');toast('📁 증거 확보 · 사건 파일에 철했습니다<br>'+EV[h.e].t)}
  persist();updHud();
}
function meet(k){
  const w=LOCS[k].w,W=WIT[w];
  if(hasF(w)&&witDone(w)){say(W.name,'이제 제 이야기는 바로잡혔소. 조사관 덕분이오.','',[{l:'닫기',f:closeDlg}]);return}
  say(W.name,`${W.role}입니다. 설문대할망 이야기라면 제가 좀 알지요. 한번 들어 보시겠소?`,'',[
    {l:'진술을 듣는다 (심문 시작)',f:()=>startExam(w)},{l:'나중에',f:closeDlg}]);
}

/* ===== 증거 파일 / 힌트 ===== */
const EVIC={E1:'🧵',E2:'🧺',E2b:'⛰️',E3:'💧',E4:'🗿',E5:'🏔️'};
const PH={E1:'#a8794a,#6e4a2a',E2:'#7a9a5a,#4a6a3a',E2b:'#6f9a6a,#3f6a4a',E3:'#4a8aa0,#1f4a64',E4:'#8a8f94,#4a4f54',E5:'#9a7a5a,#5a4632'};
function openEvid(){
  const ids=Object.keys(EV);
  $('evCnt').textContent=`(${S.ev.length}/${ids.length} 확보)`;
  $('evidBody').innerHTML=ids.map((id,i)=>{
    const r=((i*37)%7-3)*.9;
    if(!S.ev.includes(id))return `<div class="pola lock" style="--r:${r}deg"><div><div class="q">?</div><div class="no">증거 No.${i+1}</div>미확보</div></div>`;
    const e=EV[id];
    return `<div class="pola" style="--r:${r}deg"><div class="ph" style="background:linear-gradient(135deg,${PH[id].split(',')[0]},${PH[id].split(',')[1]})">${EVIC[id]}</div><div class="no">증거 No.${i+1}</div><b>${e.t}</b><p>${e.x}</p><small>출처: ${e.s}</small></div>`;
  }).join('');
  $('witBody').innerHTML=Object.entries(WIT).map(([k,W])=>{
    const n=W.st.filter(s=>s.ty==='F').length,f=(S.fixed[k]||[]).length;
    let st,cls;
    if(n===0){st=S.heard&&S.heard[k]?'청취 완료':'미면담';cls=S.heard&&S.heard[k]?'ok':'todo'}
    else if(f>=n){st='정정 완료';cls='ok'}
    else if(S.heard&&S.heard[k]){st=`정정 ${f}/${n}`;cls='ing'}
    else{st='미면담';cls='todo'}
    return `<div class="wrow"><span class="nm">${W.name}<small>${W.role}</small></span><span class="st ${cls}">${st}</span></div>`;
  }).join('');
  $('pEvid').classList.add('on');
}
/* ===== 감귤 조수 (지금은 규칙 기반 힌트. 나중에 서버의 AI 응답으로 교체: Assistant.hint) ===== */
const evLoc={};Object.entries(LOCS).forEach(([k,L])=>L.hot.forEach(h=>{if(h.e)evLoc[h.e]=L.name}));
const Assistant={
  /* ctx: 현재 화면과 진행 상태. 반환: {text, key, level}. 정답을 직접 말하지 않고 단계별로만 좁혀 준다. */
  hint(){
    const bump=key=>{S.hl[key]=Math.min(3,(S.hl[key]||0)+1);return S.hl[key]};
    if(EX){
      const W=WIT[EX.w],left=W.st.map((s,i)=>({s,i})).filter(o=>o.s.ty==='F'&&!stmtOk(EX.w,o.i));
      if(!left.length){
        const lv=bump('x'+EX.w);
        return {lv,text:hasF(EX.w)?'이분 이야기는 이제 다 바로잡았어요! 다른 분께 가 봐요.':'이분은 거짓말보다 \'이본\'이 섞인 이야기를 해요. 틀린 게 아니니 증거를 내밀면 신뢰도가 깎여요. 잘 들어 두고 넘어가요!'};
      }
      const o=left[0],key='x'+EX.w+o.i,lv=bump(key);
      if(lv===1)return {lv,text:`이분 진술 중 자료와 어긋나는 게 아직 ${left.length}개 남았어요. 의심스러우면 '추궁한다'로 반응을 봐요!`};
      if(lv===2)return {lv,text:`${o.i+1}번째 진술이 수상해요. 추궁했을 때 얼버무리지 않는지 보세요.`};
      const need=EV[o.s.ev];
      return {lv,text:S.ev.includes(o.s.ev)?`${o.i+1}번째 진술은 '${need.t}' 카드와 비교해 보세요.`:`${o.i+1}번째 진술을 반박할 자료가 아직 없어요. ${evLoc[o.s.ev]}에서 찾을 수 있을 것 같아요.`};
    }
    if(CUR&&LOCS[CUR.id]){
      const k=CUR.id,L=LOCS[k],miss=L.hot.filter(h=>h.e&&!S.ev.includes(h.e));
      if(miss.length){const lv=bump('s'+k);
        return {lv,text:lv===1?'이곳에 아직 못 찾은 자료 카드가 있는 것 같아요. 반짝이는 것을 눌러 봐요!':`'${miss[0].t}'을(를) 살펴보면 좋을 것 같아요.`}}
      if(hasF(L.w)&&!witDone(L.w)){bump('s'+k);return {lv:1,text:`이제 ${WIT[L.w].name}의 이야기를 들어 볼 차례예요. 인물을 눌러 심문해 봐요!`}}
    }
    const miss=Object.values(LOCS).find(l=>l.hot.some(h=>h.e&&!S.ev.includes(h.e)));
    if(miss){const lv=bump('m');return {lv,text:lv===1?'아직 가 보지 않은 곳, 또는 자료를 다 못 찾은 곳이 있어요. 지도를 다시 살펴봐요.':`${miss.name}에 아직 못 찾은 자료가 있어요.`}}
    const rest=Object.keys(WIT).filter(w=>hasF(w)&&!witDone(w));
    return {lv:1,text:rest.length?`자료는 다 모였어요! 아직 바로잡지 못한 분: ${rest.map(w=>WIT[w].name).join(', ')}. 만나서 심문해 봐요.`:'거의 다 끝났어요!'};
  }
};
let gTimer,lastAct=Date.now(),wrongStreak=0;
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
  if(!CUR||CUR.id==='office'||traveling||$('pRes').classList.contains('on')||$('pOver').classList.contains('on'))return;
  if(Date.now()-lastAct<45000||$('gbub').classList.contains('on'))return;
  lastAct=Date.now();
  gamSay(EX?'고민이 깊으세요? 막히셨다면 힌트를 드릴게요!':'한참 가만히 계시네요. 도움이 필요하면 말씀하세요!',[{l:'힌트 받기',f:hint},{l:'괜찮아',f:gamHide}]);
},3000);

/* ===== 심문 (3D 클로즈업) ===== */
let EX=null,etype;
function startExam(w){
  closeDlg();EX={w,i:0};(S.heard=S.heard||{})[w]=true;persist();
  const k=WIT[w].loc,W3=WORLDS[k],L=LOCS[k];
  const np=W3.npc.position;
  EX.k=k;
  // 카메라를 인물 앞으로
  const dir=V3(L.cam.pos[0]-np.x,0,L.cam.pos[2]-np.z).normalize();
  W3.follow=false;W3.go=null;W3.player.visible=false;W3.gam.visible=false;$('prompt').classList.remove('on');
  setCam(W3,[np.x+dir.x*3.1+.3,1.75,np.z+dir.z*3.1],[np.x,1.62,np.z]);
  W3.drag=false;W3.tyaw=0;W3.tpit=0;
  W3.npc.userData.lab.visible=false;
  $('exName').textContent='심문 · '+WIT[w].name;$('exWho').textContent=WIT[w].name;
  showUi(['examUi']);updHud();renderStmt();
}
const stmtOk=(w,i)=>(S.fixed[w]||[]).includes(i);
function typeTxt(text,cls){
  const el=$('exTxt');el.className='stmt '+(cls||'');el.textContent='';let i=0;clearInterval(etype);
  const W3=WORLDS[EX.k];W3.talk=true;
  etype=setInterval(()=>{el.textContent=text.slice(0,++i);if(i>=text.length){clearInterval(etype);W3.talk=false}},18);
}
function renderStmt(){
  const W=WIT[EX.w],s=W.st[EX.i];
  $('exDots').innerHTML=`<span style="font-size:.85em;margin-right:.4em">진술</span>`+W.st.map((x,i)=>`<span class="dot2 ${i===EX.i?'cur':''} ${stmtOk(EX.w,i)?'ok':''}"></span>`).join('');
  if(stmtOk(EX.w,EX.i))typeTxt('✔ 정정: '+s.fix,'fixed');else typeTxt('“'+s.t+'”');
}
function stepS(d){const n=WIT[EX.w].st.length;EX.i=(EX.i+d+n)%n;renderStmt()}
function pressS(){
  const s=WIT[EX.w].st[EX.i];
  if(stmtOk(EX.w,EX.i)){typeTxt('이미 바로잡은 진술이오.','fixed');return}
  typeTxt('(추궁) '+s.p,'press');
}
function cut(txt,bad){
  const c=$('cutin');$('cutTxt').textContent=txt;$('cutTxt').className=bad?'bad':'';c.classList.add('on');
  setTimeout(()=>c.classList.remove('on'),900);
}
function openPresent(){
  if(stmtOk(EX.w,EX.i)){toast('이미 바로잡은 진술입니다.');return}
  if(!S.ev.length){toast('내밀 증거가 없습니다. 먼저 자료를 찾으세요.');return}
  $('presBody').innerHTML=`<p class="muted">“${WIT[EX.w].st[EX.i].t}”</p><div class="egrid">${S.ev.map(id=>`<button class="evc" onclick="present('${id}')"><b>${EV[id].t}</b>${EV[id].x}<br><small>출처: ${EV[id].s}</small></button>`).join('')}</div>`;
  $('pPresent').classList.add('on');
}
function present(id){
  closeP('pPresent');
  const W=WIT[EX.w],s=W.st[EX.i],W3=WORLDS[EX.k];
  if(s.ty==='F'&&s.ev===id){
    (S.fixed[EX.w]=S.fixed[EX.w]||[]).push(EX.i);persist();wrongStreak=0;
    sfx('hit');cut('잠깐!');W3.shake=.18;
    setTimeout(()=>{sfx('ok');renderStmt();checkClear()},950);
    return;
  }
  let why;
  if(s.ty==='T')why='이 진술은 증거와 어긋나지 않습니다. 사실인 이야기에 증거를 들이밀었습니다.';
  else if(s.ty==='N')why='전승이 갈리는 경우는 모순이 아닙니다. 이본의 차이를 거짓으로 몰았습니다.';
  else why='이 증거로는 이 진술의 오류를 밝힐 수 없습니다.';
  S.lives--;S.mistakes++;persist();updHud();
  sfx('bad');cut('이의 기각',true);W3.shake=.35;
  wrongStreak++;
  setTimeout(()=>{toast('신뢰도 −1 · '+why);
    if(S.lives<=0)setTimeout(()=>$('pOver').classList.add('on'),900);
    else if(wrongStreak>=2){wrongStreak=0;setTimeout(()=>gamSay('두 번 연속 빗나갔어요! 잠깐 숨 고르고, 도움이 필요하면 말씀하세요.',[{l:'힌트 받기',f:hint},{l:'괜찮아',f:gamHide}]),1200)}
  },900);
}
function checkClear(){
  const w=EX.w;
  if(witDone(w)){
    if(Object.keys(WIT).every(witDone)){setTimeout(finish,900);return}
    toast(WIT[w].name+'의 이야기를 모두 바로잡았습니다!');
  }
}
function leaveExam(){
  if(!EX)return;const W3=WORLDS[EX.k];clearInterval(etype);W3.talk=false;
  W3.follow=true;W3.player.visible=true;W3.gam.visible=true;W3.drag=true;W3.npc.userData.lab.visible=true;
  EX=null;keys.clear();showUi(['sceneUi']);closeDlg();updHud();
}
function retry(){S.lives=4;persist();closeP('pOver');updHud()}

/* ===== 종결: 사무소로 돌아와 의뢰인에게 보고 ===== */
function finish(){
  S.solved=true;
  const l=S.lives,grade=l>=4?'S':l>=3?'A':'B',xp={S:300,A:200,B:120}[grade];
  const prev=profile.cases.c1;
  if(!prev||xp>(prev.xp||0)){profile.xp+=xp-(prev?prev.xp:0);profile.cases.c1={grade,xp,mistakes:S.mistakes,hints:S.hints,date:new Date().toISOString().slice(0,10)}}
  persist();
  const W3=WORLDS[EX.k];W3.drag=true;W3.npc.userData.lab.visible=true;W3.follow=true;W3.player.visible=true;W3.gam.visible=true;EX=null;closeP('pEvid');
  fadeTo(()=>{
    const w=WORLDS.office;showWorld('office',true);showUi([]);
    w.door.rotation.y=-1.45;w.doorGlow.intensity=0;
    w.jia.visible=true;w.jia.position.set(-.1,0,1.7);w.jia.rotation.y=Math.PI;
    setCam(w,[0,1.62,-2.7],[0,1.45,1.8],true);sfx('ok');
    runSeq(OUTRO,()=>fadeTo(()=>showResult(grade,xp)),w);
  });
}
function showResult(grade,xp){
  $('rTitle').textContent={S:'완벽한 심문',A:'날카로운 지적',B:'사건 해결'}[grade];
  $('rFacts').innerHTML=FACTS.map(f=>`<li>${f}</li>`).join('');
  $('rMeta').textContent=`등급 ${grade} · 오답 ${S.mistakes}회 · 힌트 ${S.hints}회 · 획득 경험치 ${xp}`;
  persist().then(ok=>$('rSave').textContent=ok?'기록이 이 브라우저에 저장되었습니다.':'저장에 실패했습니다.');
  $('pRes').classList.add('on');
}
function toTitle(){closeP('pRes');closeP('pRec');fadeTo(()=>{initTitle();$('btnCont').style.display=S.solved?'none':(S.intro?'':'none')})}
function openRecord(){
  const c=profile.cases.c1;
  $('recBody').innerHTML=`<p><b>${profile.name||'이름 없는 조사관'}</b> 조사관 · 경험치 ${profile.xp}</p><p>${c?`사건 제1호 「하준이의 숙제」 해결 — 등급 <b>${c.grade}</b> · 오답 ${c.mistakes}회 · 힌트 ${c.hints}회 · ${c.date}`:'아직 해결한 사건이 없습니다.'}</p><p class="muted lt">현재는 이 브라우저에만 저장됩니다. 로그인 기능이 생기면 기기와 상관없이 기록이 이어집니다.</p>`;
  $('pRec').classList.add('on');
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
let CP={days:'2',who:'friend',tags:['myth']};
const COPT={
 days:[['1','☀️ 당일'],['2','🌙 1박 2일'],['3','🌙🌙 2박 3일']],
 who:[['solo','🚶 혼자'],['friend','👫 친구·연인'],['kid','🧒 아이와 함께'],['parent','👪 부모님과']],
 tags:[['myth','📜 신화·이야기'],['nature','🌿 자연·숲'],['sea','🌊 바다·해안'],['photo','📷 풍경·사진'],['walk','👟 가벼운 산책']]
};
function openCourse(){renderCourseForm();$('courseOut').innerHTML='';$('pCourse').classList.add('on')}
function renderCourseForm(){
  const row=(k,t,multi)=>`<b>${t}</b><div class="chips">${COPT[k].map(([v,l])=>{const on=multi?CP.tags.includes(v):CP[k]===v;return `<button class="chip ${on?'on':''}" onclick="setC('${k}','${v}')">${l}</button>`}).join('')}</div>`;
  $('courseForm').innerHTML=`<div class="say"><span class="gav"></span><p>사건 해결 고생했어! 🍊 이제 우리가 다녀온 곳, 진짜로 가 볼래? 몇 가지만 골라 주면 내가 코스 짜 줄게!</p></div>${row('days','며칠 갈 거야?')}${row('who','누구랑 가?')}${row('tags','뭐가 끌려? (여러 개 OK)',true)}`;
  document.querySelectorAll('#courseForm .gav').forEach(e=>e.innerHTML=GAV);
}
function setC(k,v){
  if(k==='tags'){const i=CP.tags.indexOf(v);if(i>=0){if(CP.tags.length>1)CP.tags.splice(i,1)}else CP.tags.push(v)}
  else CP[k]=v;
  renderCourseForm();
}
function makeCourse(){
  const kidOnly=CP.who==='kid'||CP.who==='parent',n=+CP.days;
  const all=Object.entries(STOPS).map(([id,s])=>({id,...s,sc:s.tags.filter(t=>CP.tags.includes(t)).length+(s.core?1.2:0)}));
  const pool=all.filter(s=>!(kidOnly&&!s.easy)),skipped=all.filter(s=>kidOnly&&!s.easy);
  const used=new Set();
  const pick=(region,max)=>{
    const c=pool.filter(s=>!used.has(s.id)&&(region==='*'||s.r===region)).sort((a,b)=>b.sc-a.sc).slice(0,max);
    c.forEach(s=>used.add(s.id));return c.sort((a,b)=>a.r===b.r?a.o-b.o:a.r<b.r?-1:1);
  };
  const sum=r=>pool.filter(s=>s.r===r).reduce((a,s)=>a+s.sc,0);
  const plan=[];
  if(n===1)plan.push(pick(sum('N')>=sum('S')?'N':'S',4));
  if(n>=2){plan.push(pick('N',3));plan.push(pick('S',3))}
  if(n===3)plan.push(pick('*',3));
  const dayNames=['DAY 1','DAY 2','DAY 3'];
  const desc={N:'제주시 · 북동쪽 이야기 길 🧭','S':'서귀포 · 남서쪽 이야기 길 🧭','*':'여유롭게 즐기는 날 ☕'};
  const whoTxt={solo:'혼자서도 충분히 재밌을 거야!',friend:'친구랑 가면 사진 찍을 곳이 가득해!',kid:'아이랑 걷기 편한 곳 위주로 골랐어!',parent:'부모님 모시고 무리 없는 곳 위주로 골랐어!'}[CP.who];
  let h=`<div class="say"><span class="gav"></span><p>짜잔! 🎉 ${whoTxt} 사건에서 만난 이야기 순서대로 돌아보면 더 재밌어.</p></div>`;
  plan.forEach((d,i)=>{
    if(!d.length)return;
    const reg=i===2&&n===3?'*':d[0].r;
    h+=`<div class="day2"><div class="dhead"><span class="dbadge">${n===1?'DAY':dayNames[i]}</span><b>${desc[reg]}</b></div>
    <div class="route">${d.map((s,j)=>`${j?'<span class="arr">➜</span>':''}<span class="rs">${s.e} ${s.n}</span>`).join('')}</div>
    <div class="cards">${d.map((s,j)=>`<div class="scard"><div class="simg" style="background:linear-gradient(150deg,${s.g.split(',')[0]},${s.g.split(',')[1]})"><span class="num">${j+1}</span><span class="big-e">${s.e}</span><i>AI 이미지 자리</i></div><div class="sbody"><b>${s.n}</b><p>${s.say}</p><div class="tip">💡 ${s.tip}</div>${s.warn?`<div class="warn2">⚠️ ${s.warn}</div>`:''}</div></div>`).join('')}</div></div>`;
  });
  if(skipped.length)h+=`<div class="say"><span class="gav"></span><p>${skipped.map(s=>s.n).join('·')}은(는) 걷기 힘들 수 있어서 이번엔 뺐어. 대신 이야기는 제주돌문화공원에서 편하게 만나자!</p></div>`;
  h+=`<p class="muted lt">※ 이동 시간·운영 시간·입장 정보는 바뀔 수 있으니 가기 전에 꼭 공식 안내를 확인해 줘. 지금은 규칙 기반 추천이고, 이후 AI 에이전트가 더 자유로운 조건을 반영할 예정이야.</p>`;
  $('courseOut').innerHTML=h;
  document.querySelectorAll('#courseOut .gav').forEach(e=>e.innerHTML=GAV);
  $('courseOut').scrollIntoView({behavior:'smooth',block:'nearest'});
}

/* ===== 시작 ===== */
buildOffice();buildMap();
WORLDS.office.onPick=null;
initTitle();
SaveService.load().then(d=>{if(d&&d.profile){profile=d.profile;if(d.run)S=Object.assign(freshRun(),d.run);$('nickIn').value=profile.name||'';$('btnCont').style.display=d.run&&d.run.intro&&!d.run.solved?'':'none'}});
requestAnimationFrame(loop);
resize();
