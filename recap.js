/* =====================================================================
   사건 경위 화면 (가벼운 2D 애니메이션)
   사건의 실마리가 모두 풀리면, 결과 화면 전에 "사건이 어떻게 된 건지"를 장면별로 보여 준다.
   - 그림은 이모지와 CSS 움직임으로만 그린다(이미지 파일 없음).
   - 내용은 각 사건의 연결 풀이·정답 해설(LINKS, ACCUSE)에 이미 있는 것만 쓴다.
   - 사건 속 인물과 이야기는 가상이고, 전승 부분은 공식 확인 전이다.(docs/사실확인표.md)
   장면 {bg:[위색,아래색], wave:바다물결, text:설명, a:[배우...]}
   배우 {e:이모지 | txt:글자, x,y:위치(%), s:크기(em), at:나타날 때(ms), to:[x,y]:움직여 갈 곳, dur:움직임 시간(ms), lab:이름표, bob:둥실둥실}
   ===================================================================== */
const Recap=(function(){
const FOOT='※ 사건 속 인물과 이야기는 가상이에요. 전승 부분은 공식 확인 전이에요.';
const DATA={
 c1:[
  {bg:['#bfe3f0','#7fb6c9'],wave:1,text:'전승에 따르면 설문대할망의 속옷을 지으려면 명주 백 통이 필요했어요. 아흔아홉 통만 모였고, 한 통이 모자라 다리는 끝내 놓이지 못했어요.',
   a:[{e:'🧵',x:14,y:72,s:2.4,at:0},{e:'🧵',x:24,y:72,s:2.4,at:300},{e:'🧵',x:34,y:72,s:2.4,at:600},{txt:'99 / 100',x:24,y:48,s:1.6,at:1000,lab:''},{e:'🌉',x:76,y:58,s:4.4,at:1300},{e:'❌',x:76,y:58,s:3.4,at:2600}]},
  {bg:['#f6ecd0','#dcc690'],text:'그런데 전시 도록에는 "열 통이면 충분해서 다리가 완성됐다"고 적혀 있었어요. 이야기가 일부러 바뀐 거예요.',
   a:[{e:'📖',x:50,y:56,s:6,at:0},{txt:'백 통',x:50,y:30,s:1.8,at:600},{e:'✏️',x:30,y:30,s:3,at:1200,to:[62,30],dur:1500},{txt:'→ 열 통',x:70,y:30,s:1.8,at:2800}]},
  {bg:['#d4cfe6','#9a92b8'],text:'후원사는 시원한 결말을 바랐어요. 도록을 최종 승인하는 민 이사는 전시를 띄우려고 이야기를 고치게 했어요.',
   a:[{e:'🏢',x:16,y:58,s:5,at:0,lab:'후원사'},{e:'🧑‍💼',x:50,y:60,s:4.4,at:900,lab:'민 이사',bob:1},{e:'💬',x:34,y:36,s:2.6,at:1600},{e:'📖',x:84,y:60,s:4,at:2400,lab:'고친 도록'}]},
  {bg:['#d6e8d0','#9bc49a'],text:'한 해설사는 도록을 읽다가 달라진 곳을 알아챘어요. 물장오리의 위치, 오름의 수, 오백장군 바위가 있는 곳까지 모두 바뀌어 있었어요.',
   a:[{e:'🧑‍🏫',x:14,y:64,s:4.4,at:0,lab:'한 해설사',bob:1},{e:'⛰️',x:44,y:56,s:4,at:800,lab:'물장오리'},{e:'🌋',x:62,y:56,s:4,at:1500,lab:'오름 수'},{e:'🪨',x:80,y:60,s:3.6,at:2200,lab:'오백장군'},{e:'❗',x:46,y:30,s:2.4,at:1100},{e:'❗',x:64,y:30,s:2.4,at:1800},{e:'❗',x:82,y:30,s:2.4,at:2500}]},
  {bg:['#c8dfee','#ecdcb8'],wave:1,text:'한 해설사는 교정쇄 원본을 들고 영실에서 바다 쪽으로 내려와, 산방산 아래 해녀 쉼터에 맡겼어요. 원본 끝 장에는 고친 사람의 서명 "민"이 남아 있었어요.',
   a:[{e:'🧑‍🏫',x:12,y:62,s:4.2,at:0,to:[48,66],dur:3200,lab:'한 해설사'},{e:'📄',x:18,y:50,s:2.6,at:0,to:[56,54],dur:3200},{e:'🛖',x:76,y:54,s:5,at:300,lab:'해녀 쉼터'},{e:'👵',x:92,y:50,s:3.2,at:3200,bob:1},{txt:'서명 "민"',x:50,y:30,s:1.5,at:3600}]},
  {bg:['#fdeab8','#f6c870'],text:'이야기를 바꾼 사람이 밝혀지고, 전시 문구는 전승 그대로 되돌려졌어요. 이본이 여럿이라는 것도 함께 소개하기로 했어요.',
   a:[{e:'📖',x:36,y:58,s:5,at:0},{e:'✅',x:36,y:30,s:3,at:900},{e:'🧑‍🏫',x:66,y:62,s:4.4,at:600,lab:'한 해설사',bob:1},{e:'✨',x:50,y:24,s:3,at:1400,bob:1}]}
 ],
 c2:[
  {bg:['#a9d3e8','#4f86a8'],wave:1,text:'귀덕 마을은 해마다 영등할망을 맞는 영등굿을 열어요. 굿에 쓰는 소라 제기는 마을이 백 년 넘게 써 온 물건이에요.',
   a:[{e:'🏘️',x:20,y:58,s:5,at:0,lab:'귀덕 마을'},{e:'🌬️',x:62,y:34,s:3.4,at:700,bob:1},{e:'🐚',x:60,y:62,s:4.4,at:1400,lab:'소라 제기',bob:1},{e:'👵',x:82,y:64,s:3.8,at:2000}]},
  {bg:['#d3dde0','#8fa6ac'],text:'굿 준비를 돕겠다던 서 대표는 이장에게 당집 열쇠를 빌려 당집을 드나들었어요.',
   a:[{e:'👴',x:16,y:62,s:3.8,at:0,lab:'이장'},{e:'🔑',x:22,y:46,s:2.4,at:700,to:[48,46],dur:1400},{e:'🧑‍💼',x:46,y:62,s:4,at:1400,lab:'서 대표',to:[66,62],dur:1800},{e:'🛖',x:82,y:58,s:5,at:300,lab:'당집'}]},
  {bg:['#cfc2de','#8a78a8'],text:'서 대표는 제기를 사진으로 찍어, 서울의 수집가 강 선생에게 보내 값을 흥정했어요.',
   a:[{e:'📸',x:16,y:58,s:3.6,at:0},{e:'🐚',x:30,y:58,s:3.4,at:300},{e:'📱',x:48,y:38,s:3,at:1000,to:[68,38],dur:1500},{e:'🧐',x:82,y:60,s:4.2,at:1800,lab:'강 선생(수집가)',bob:1},{e:'💰',x:82,y:34,s:2.6,at:3000}]},
  {bg:['#efdfb8','#cfae70'],text:'계획은 진품은 수집가에게 팔고, 축제에는 모조품을 쓰는 것이었어요. 비어 있던 상자에는 "바람은 지나가도 값은 남는다"는 메모만 남았어요.',
   a:[{e:'🐚',x:22,y:58,s:4.4,at:0,lab:'진품'},{e:'🔁',x:44,y:50,s:2.6,at:900},{e:'🐚',x:66,y:58,s:4.4,at:1200,lab:'모조품'},{e:'📝',x:50,y:26,s:2.6,at:2200,bob:1}]},
  {bg:['#f6cba6','#5f86aa'],wave:1,text:'서 대표는 새벽 첫 배에 상자를 싣고 우도로 건너가, 우도 항 바로 옆 창고에 숨겼어요.',
   a:[{e:'⛵',x:10,y:66,s:5,at:0,to:[62,66],dur:4200},{e:'📦',x:10,y:56,s:2.4,at:0,to:[62,56],dur:4200},{e:'🏚️',x:84,y:60,s:5,at:2600,lab:'창고'},{e:'🌅',x:50,y:22,s:3.6,at:200}]},
  {bg:['#fdeab8','#f6c870'],text:'조사관의 추리로 상자가 창고에서 발견됐어요. 제기는 마을로 돌아와 영등굿에 다시 쓰이게 되었어요.',
   a:[{e:'🐚',x:40,y:58,s:5,at:0,bob:1},{e:'✨',x:40,y:30,s:3,at:700,bob:1},{e:'👩',x:66,y:62,s:4,at:900,lab:'은비'},{e:'👵',x:82,y:64,s:3.8,at:1400}]}
 ],
 c3:[
  {bg:['#bfe0b8','#6f9a6a'],text:'탐라의 처음 사람인 세 신인이 삼성혈 구멍에서 솟아났다고 전해요. 이 이야기의 땅에서 해마다 씨앗 나눔 행사가 열려요.',
   a:[{e:'🌳',x:14,y:60,s:4.6,at:0},{e:'🕳️',x:40,y:70,s:3,at:600},{e:'🕳️',x:50,y:74,s:3,at:900},{e:'🕳️',x:60,y:70,s:3,at:1200},{e:'🧑',x:40,y:50,s:3,at:1600,bob:1},{e:'🧑',x:50,y:44,s:3,at:1900,bob:1},{e:'🧑',x:60,y:50,s:3,at:2200,bob:1},{e:'🌳',x:86,y:60,s:4.6,at:300}]},
  {bg:['#d8ecc8','#9ac47a'],text:'마을마다 대대로 받아 심어 온 토종 씨앗은 한번 사라지면 되돌릴 수 없어요. 그런데 행사를 열흘 앞두고 종자 보관함이 비었어요.',
   a:[{e:'🌾',x:24,y:56,s:4,at:0,lab:'토종 씨앗'},{e:'🗄️',x:62,y:58,s:5,at:700,lab:'종자 보관함'},{e:'🔒',x:62,y:34,s:2.6,at:1500},{e:'❓',x:80,y:36,s:3,at:2300,bob:1}]},
  {bg:['#d6dcc8','#9aa87a'],text:'열쇠를 가진 사람은 우 회장과 곽 소장 둘뿐이에요. 곽 소장은 행사 준비를 핑계로 보관함 주변을 맴돌며 씨앗 봉투를 사진으로 찍었어요.',
   a:[{e:'🧑‍🔬',x:20,y:62,s:4.4,at:0,lab:'곽 소장',bob:1},{e:'🗝️',x:46,y:34,s:2.6,at:900,to:[20,46],dur:1500},{e:'📸',x:34,y:42,s:3,at:1800},{e:'🗄️',x:76,y:60,s:4.6,at:600}]},
  {bg:['#f2d8b4','#d49a6a'],text:'전승에서 씨앗은 나무 상자에 담겨 바닷가에 닿았고, 세 신인은 그 씨앗을 나눠 심으며 농사를 시작했어요. 씨앗은 한 사람의 것이 아니에요.',
   a:[{e:'🌊',x:20,y:68,s:4,at:0},{e:'📦',x:16,y:62,s:3.6,at:300,to:[56,64],dur:3000,lab:'나무 상자'},{e:'🌱',x:70,y:50,s:3.4,at:3200,bob:1},{e:'🏝️',x:84,y:62,s:4,at:0}]},
  {bg:['#c8e0e8','#9cc0c8'],text:'곽 소장은 사진을 해외 종자 회사에 보내 품종 등록과 독점을 흥정했어요. 행사에는 시중 씨앗을 쓰면 모른다고 했어요.',
   a:[{e:'🧑‍🔬',x:18,y:62,s:4.2,at:0,lab:'곽 소장'},{e:'📸',x:36,y:36,s:2.6,at:800,to:[72,36],dur:2000},{e:'🏢',x:80,y:58,s:5,at:300,lab:'해외 종자 회사'},{e:'💰',x:60,y:68,s:2.8,at:2600,bob:1}]},
  {bg:['#fdeab8','#f6c870'],text:'조사관의 추리로 씨앗이 혼인지 옆 비닐하우스에서 발견됐어요. 씨앗은 약속대로 이웃끼리 나눠 심기로 했어요.',
   a:[{e:'🌾',x:40,y:58,s:5,at:0,bob:1},{e:'✨',x:40,y:30,s:3,at:700,bob:1},{e:'👩',x:66,y:62,s:4,at:900,lab:'다영'},{e:'🧑‍🌾',x:82,y:64,s:3.8,at:1400}]}
 ]
};

const $=id=>document.getElementById(id);
let i=0,sc=null,done=null,timer=null,acts=[];
/* ---------------------------------------------------------------------
   3D 장면 (Three.js · 로우폴리). game.js의 사람·상자·원기둥 같은 도구를 그대로 쓴다.
   WebGL을 못 쓰거나 도구가 없으면 위의 2D 장면으로 대신 보여 준다.
   장면 함수는 (W)를 받아 물체를 W.g에 넣고, 시간(t초)마다 움직이는 함수를 돌려준다.
   --------------------------------------------------------------------- */
const sm=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
const lerp3=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];
function appear(o,t,t0,s){const k=sm((t-t0)/.45);o.visible=t>=t0;if(!o.userData._s)o.userData._s=o.scale.clone();o.scale.copy(o.userData._s).multiplyScalar(Math.max(.001,k*(s||1)))}
function fly(o,a,b,t,t0,d,arc){const k=sm((t-t0)/d),p=lerp3(a,b,k);p[1]+=Math.sin(k*Math.PI)*(arc||0);o.position.set(p[0],p[1],p[2])}
function lab(W,text,x,y,z,sc){const s=labelSprite(text,(sc||2.6)*1.45);s.position.set(x,y,z);W.g.add(s);return s}
function gnd(W,col,w,d,x,z,y){const b=box(w,.3,d,col,x||0,(y===undefined?-.15:y),z||0);b.castShadow=false;W.g.add(b);return b}
function sea(W,col){return ocean(W,-.05,70,50,col||0x3f86a8)}
function hut(W,x,z,wall,roof,s){const g=new THREE.Group();s=s||1;g.add(box(2*s,1.3*s,1.8*s,wall||0xd9c9a0,0,.65*s,0));const r=cone(1.7*s,1*s,roof||0x8a5a3a,0,1.8*s,0,4);r.rotation.y=Math.PI/4;g.add(r);g.position.set(x,0,z);W.g.add(g);return g}
function shell(c,s){const g=new THREE.Group();g.add(sph(.5,c,0,.5,0,1,1,1,{flatShading:false},2));const t=cone(.42,1.1,c,0,.6,-.7,9);t.rotation.x=-Math.PI/2;g.add(t);g.add(sph(.3,0x7a4a4a,0,.5,.38,1,1,.6,{flatShading:false},1));g.scale.setScalar(s||1);return g}
function spark(W,n,cx,cy,cz,r){const a=[];for(let i=0;i<n;i++){const o=mesh(new THREE.OctahedronGeometry(.12),new THREE.MeshStandardMaterial({color:0xffe28a,emissive:0xffb52a,emissiveIntensity:.9,flatShading:true}),0,0,0);o.castShadow=false;W.g.add(o);a.push(o)}
  return t=>a.forEach((o,i)=>{const an=t*.8+i*6.28/n,rr=r*(.6+.4*Math.sin(i*2.1));o.position.set(cx+Math.cos(an)*rr,cy+((t*.5+i*.37)%2.2),cz+Math.sin(an)*rr*.5);o.rotation.y=t*2+i;o.scale.setScalar(.6+.4*Math.sin(t*3+i))})}
function wind(W,y,z){const a=[0,1].map(i=>{const m=mesh(new THREE.TorusGeometry(.8+i*.5,.04,6,24),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.55}),0,0,0);m.castShadow=false;W.g.add(m);return m});
  return t=>a.forEach((m,i)=>{m.position.set(-4+((t*1.6+i*4)%12),y+Math.sin(t*2+i)*.3,z);m.rotation.set(Math.PI/2,0,t*3+i)})}
function pageTex(txt,bg){return textTex(txt,512,360,bg||'#f6ecd0','#2a1f16',58)}
function face(p,rot){p.rotation.y=rot;return p}

const S3={
c1:[
 function(W){W.sky(0xbfe3f0);W.cam([0,3.4,9.5],[0,1,0]);sea(W);
  gnd(W,0xcdb27c,5.4,3.4,-4.6,0,.2);const sp=[];
  for(let l=0;l<3;l++)for(let j=0;j<3;j++)for(let i=0;i<11;i++){const g=new THREE.Group();g.add(cyl(.17,.17,.3,0xf1ecdc,0,0,0,8));g.add(cyl(.2,.2,.04,0x4a7aa8,0,.15,0,8));g.add(cyl(.2,.2,.04,0x4a7aa8,0,-.15,0,8));
   const n=l*33+j*11+i;g.userData={x:-6.9+i*.42,y:.55+l*.34,z:-1+j*.9,t0:n*.03};g.position.set(g.userData.x,5,g.userData.z);W.g.add(g);sp.push(g)}
  const seg=[],ghost=[];for(let i=0;i<10;i++){const y=.7+Math.sin(i/9*Math.PI)*.9,x=-1.2+i*.95;
   if(i===5||i===6){const b=box(.9,.25,1.6,0xd44a3a,x,y,0,{transparent:true,opacity:.4});b.castShadow=false;W.g.add(b);ghost.push(b)}
   else{const b=box(.9,.25,1.6,0x9a9488,x,y,0);W.g.add(b);seg.push(b)}}
  const l1=lab(W,'99 / 100',-4.6,2.9,0,2.2),l2=lab(W,'한 통이 모자라요',3.2,3.4,0,3.2);
  return t=>{sp.forEach(g=>{const k=sm((t-g.userData.t0)/.5);g.position.y=g.userData.y+(1-k)*4;g.visible=t>=g.userData.t0});
   seg.forEach((b,i)=>appear(b,t,.6+i*.25));appear(l1,t,3.4);ghost.forEach(b=>{b.visible=t>3.6;b.material.opacity=.3+.2*Math.sin(t*4)});appear(l2,t,4.2);
   W.cp[0]=Math.sin(t*.25)*1.4}},
 function(W){W.sky(0xf0e4c4);W.cam([0,6,5.2],[0,0,.3]);
  W.g.add(box(10,.4,6,0x8a6440,0,-.2,0));W.g.add(box(2.5,.12,3.4,0xf6ecd0,-1.3,.1,0));W.g.add(box(2.5,.12,3.4,0xf6ecd0,1.3,.1,0));W.g.add(box(.18,.2,3.4,0x8a5a3a,0,.1,0));
  const mat=new THREE.MeshBasicMaterial({map:pageTex('명주 백 통이 필요했고\n다리는 놓이지 못했다')}),pg=new THREE.Mesh(new THREE.PlaneGeometry(2.3,1.6),mat);pg.rotation.x=-Math.PI/2;pg.position.set(1.3,.18,0);W.g.add(pg);
  const strike=box(2,.03,.07,0xc0392b,1.3,.2,-.11);W.g.add(strike);strike.scale.x=.001;
  const pen=new THREE.Group();pen.add(cyl(.05,.05,1.3,0x2a2a2a,0,.65,0,8));pen.add(cone(.05,.22,0xd9a94a,0,-.11,0,8));pen.rotation.z=.5;W.g.add(pen);let swapped=false;
  const q=lab(W,'이야기가 바뀌었어요',0,2.2,-1.8,3.2);
  return t=>{const k=sm((t-1.2)/1.6);strike.scale.x=Math.max(.001,k);strike.position.x=.3+k*1;pen.position.set(.9+k*2,.5+Math.abs(Math.sin(t*10))*.04,-.11);
   if(t>3.3&&!swapped){swapped=true;mat.map=pageTex('열 통이면 족했고\n다리가 완성됐다');mat.needsUpdate=true;strike.visible=false}
   if(t>3.3)pen.position.set(3.3,.9,.9);appear(q,t,3.6)}},
 function(W){W.sky(0xd4cfe6);W.cam([0,2.8,8.2],[0,1.4,0]);gnd(W,0xb9b3cf,26,10,0,1);
  const b=new THREE.Group();b.add(box(3,3.8,2.2,0x7a8aa8,0,1.9,0));for(let r=0;r<4;r++)for(let c=0;c<3;c++)b.add(box(.5,.5,.06,0xffe28a,-.9+c*.9,.7+r*.8,1.13));b.position.set(-5.2,0,0);W.g.add(b);
  const ceo=person({body:0x2f3a55,legs:0x1c2030,hat:'hair'});ceo.position.set(0,0,0);W.g.add(ceo);
  const bk=new THREE.Group();bk.add(box(1.8,.2,2.3,0xc9a96a,0,.1,0));bk.add(box(1.4,.03,.12,0xc0392b,0,.23,-.4));bk.add(box(1.4,.03,.12,0xc0392b,0,.23,.2));bk.position.set(5,.3,.3);bk.rotation.z=.15;W.g.add(bk);
  const coins=[0,1,2,3,4].map(i=>{const c=cyl(.2,.2,.06,0xffc83a,0,0,0,10,{emissive:0xb88a10,emissiveIntensity:.4});c.rotation.x=Math.PI/2;W.g.add(c);return c});
  const l1=lab(W,'후원사',-5.2,4.5,0,2.2),l2=lab(W,'민 이사',0,3,0,2.2),l3=lab(W,'시원한 결말!',0,3.7,0,3),l4=lab(W,'고친 도록',5,1.5,0,2.4);
  return t=>{animPerson(ceo,t,t>2.4);coins.forEach((c,i)=>{const t0=.8+i*.45;c.visible=t>=t0&&t<t0+1.6;fly(c,[-3.4,2,.5],[-.5,1.6,.3],t,t0,1.4,1.2);c.rotation.z=t*5});appear(l1,t,.2);appear(l2,t,.4);appear(l3,t,2.6);appear(bk,t,3.6);appear(l4,t,3.8)}},
 function(W){W.sky(0xd6e8d0);W.cam([-1,3,10],[0,1.5,-1]);gnd(W,0x7fb36a,40,16,0,-2);
  const h=person({body:0x6a8f5a,hat:'white'});face(h,Math.PI/2);h.position.set(-4.6,0,2);W.g.add(h);
  const mt=cone(2.4,3.6,0x6f8f6a,-2,1.8,-3,9);W.g.add(mt);W.g.add(cyl(.55,.55,.1,0x4aa0c0,-2,3.62,-3,12));
  const hills=[0,1,2,3].map(i=>{const c=cone(.9,1.3,0x8fbf72,1.6+i*1.1,.65,-1+(i%2)*-1.2,8);W.g.add(c);return c});
  const rocks=[0,1,2,3,4,5].map(i=>{const r=cyl(.28,.4,1.4+(i%3)*.4,0x77746c,6.4+(i%3)*.7,.9,-1+Math.floor(i/3)*1.4,6);W.g.add(r);return r});
  const mk=[[-2,5.2,-3],[3,3.2,-1.5],[7,3.6,-1]].map(p=>{const o=mesh(new THREE.OctahedronGeometry(.28),new THREE.MeshStandardMaterial({color:0xe74c3c,emissive:0xc0392b,emissiveIntensity:.8,flatShading:true}),p[0],p[1],p[2]);W.g.add(o);return o});
  const ls=[lab(W,'물장오리',-2,6.1,-3,2.4),lab(W,'오름 수',3,4.1,-1.5,2.2),lab(W,'오백장군',7,4.5,-1,2.4)];const lh=lab(W,'한 해설사',-4.6,3.2,2,2.4);
  return t=>{animPerson(h,t,false);h.rotation.y=Math.PI/2-.4*sm((t-3)/2);
   mk.forEach((o,i)=>{if(o.userData.y0===undefined)o.userData.y0=o.position.y;appear(o,t,1+i*1.1);o.rotation.y=t*2;o.position.y=o.userData.y0+Math.sin(t*3+i)*.12});ls.forEach((l,i)=>appear(l,t,1.2+i*1.1));
   W.cp[0]=-1+Math.min(t,6)*.5;W.cl[0]=Math.min(t,6)*.6}},
 function(W){W.sky(0xc8dfee);W.cam([0,3.4,10.5],[1,1.2,0]);sea(W,0x4a8fb0);gnd(W,0xe8dcc0,26,7,0,2.6,-.1);
  W.g.add(cone(3,4,0x7d9a78,-9,2,-6,8));
  const h=person({body:0x6a8f5a,hat:'white'});h.position.set(-6,0,2.4);W.g.add(h);
  const pap=box(.5,.05,.7,0xffffff,.45,.9,.45);pap.rotation.z=.3;h.add(pap);
  const hu=hut(W,5.6,1,0xd9c9a0,0x8a5a3a,1.2);const g2=person({body:0x2a5a7a,hat:'scarf'});g2.position.set(8,0,2);W.g.add(g2);
  const l1=lab(W,'해녀 쉼터',5.6,3.2,1,2.8),l2=lab(W,'한 해설사',-6,3.2,2.4,2.4),l3=lab(W,'서명 "민"',3.6,2.8,2.6,2.4);
  return t=>{const k=sm((t-.3)/4.2),x=-6+k*9.4;h.position.x=x;h.rotation.y=Math.PI/2*(t<4.6?1:.4);h.position.y=t<4.5?Math.abs(Math.sin(t*6))*.07:0;l2.position.x=x;
   appear(l1,t,.5);appear(g2,t,4.4);animPerson(g2,t,t>4.6);appear(l3,t,5.2);W.cp[0]=Math.min(t,5)*.3}},
 function(W){W.sky(0xfdeab8);W.cam([0,2.8,8],[0,1.5,0]);gnd(W,0xf3d9a0,16,9,0,0);
  const bk=new THREE.Group();bk.add(box(2.2,2.8,.3,0xc9a96a,0,0,0));const f=new THREE.Mesh(new THREE.PlaneGeometry(1.9,2.3),new THREE.MeshBasicMaterial({map:textTex('전승 그대로\n이본까지\n함께 소개',320,400,'#f6ecd0','#2a1f16',46)}));f.position.z=.16;bk.add(f);bk.position.set(-1.6,1.7,0);W.g.add(bk);
  const ck=new THREE.Group();const a=box(.28,.9,.2,0x2fa05a,0,0,0),b2=box(.28,1.7,.2,0x2fa05a,0,0,0);a.rotation.z=.8;a.position.set(-.45,-.15,0);b2.rotation.z=-.7;b2.position.set(.15,.15,0);ck.add(a);ck.add(b2);ck.position.set(-1.6,3.9,0);W.g.add(ck);
  const h=person({body:0x6a8f5a,hat:'white'});h.position.set(1.8,0,0);W.g.add(h);const sp=spark(W,14,0,.5,0,3.4);const l=lab(W,'한 해설사',1.8,3.1,0,2.4);
  return t=>{appear(bk,t,0);appear(ck,t,1,1);ck.rotation.y=Math.sin(t*2)*.2;animPerson(h,t,t>1.4);sp(t);appear(l,t,.6)}}
],
c2:[
 function(W){W.sky(0xa9d3e8);W.cam([0,3.2,10],[0,1.3,0]);sea(W,0x3f86a8);gnd(W,0xe8dcc0,26,6,0,1.5,-.1);
  [-5,-2.6,5.4].forEach((x,i)=>hut(W,x,-.4+(i%2)*.7,0xd9c9a0,0x7a4a3a,.9));
  const ped=cyl(.8,1,.8,0x8a8a8a,0,.4,2.2,10);W.g.add(ped);const sh=shell(0xf2e6d6,1.4);sh.position.set(0,.8,2.2);W.g.add(sh);
  const gm=person({body:0x6a7a8a,hat:'scarf'});gm.position.set(3,0,2.6);W.g.add(gm);const w=wind(W,3.4,0);
  const l1=lab(W,'귀덕 마을',-3.8,3,0,2.6),l2=lab(W,'소라 제기',0,3.3,2.2,2.6);
  return t=>{sh.rotation.y=t*.8;sh.position.y=.8+Math.sin(t*2)*.05;animPerson(gm,t,false);w(t);appear(l1,t,.4);appear(l2,t,1.2);W.cp[0]=Math.sin(t*.3)*1.2}},
 function(W){W.sky(0xd3dde0);W.cam([0,3.4,10],[1,1.3,0]);gnd(W,0xb7c4a0,28,10,0,1);
  const dh=hut(W,6,-.5,0xc8b890,0x6a4a3a,1.3);const door=new THREE.Group();door.position.set(5.35,0,.5);const dp=box(.7,1.5,.1,0x5a3d22,.35,.75,0);door.add(dp);W.g.add(door);
  const el=person({body:0x7a6a4a,hat:'cap'});face(el,Math.PI/2);el.position.set(-5,0,1.5);W.g.add(el);
  const so=person({body:0x2f3a55,legs:0x1c2030,hat:'hair'});so.position.set(-2.4,0,2.4);W.g.add(so);
  const key=new THREE.Group();key.add(sph(.14,0xffc83a,0,0,0,1,1,1,{},1));key.add(box(.5,.07,.07,0xffc83a,.3,0,0));W.g.add(key);
  const l1=lab(W,'이장',-5,3.2,1.5,2),l2=lab(W,'서 대표',-2.4,3.2,2.4,2.2),l3=lab(W,'당집',6,3.2,-.5,2);
  return t=>{animPerson(el,t,false);el.rotation.y=Math.PI/2;fly(key,[-4.6,1.4,1.6],[-2.5,1.5,2.5],t,.8,1.4,.8);if(t>2.4)key.position.set(so.position.x+.4,1.4,so.position.z);
   const k=sm((t-2.4)/2.4);so.position.x=-2.4+k*6.6;so.rotation.y=Math.PI/2*(t>2.4&&t<4.9?1:0);so.position.y=(t>2.4&&t<4.8)?Math.abs(Math.sin(t*6))*.07:0;l2.position.x=so.position.x;
   door.rotation.y=-sm((t-4.8)/1)*1.6;appear(l1,t,.2);appear(l2,t,.4);appear(l3,t,.6)}},
 function(W){W.sky(0xcfc2de);W.cam([0,3.2,10.5],[0,1.3,0]);gnd(W,0x9a8fb0,28,10,0,1);
  const tb=box(2,.9,1.4,0x8a6440,-4.6,.45,1);W.g.add(tb);const sh=shell(0xf2e6d6,1);sh.position.set(-4.6,.9,1);W.g.add(sh);
  const so=person({body:0x2f3a55,legs:0x1c2030,hat:'hair'});so.position.set(-2.2,0,2.4);W.g.add(so);
  const cam=new THREE.Group();cam.add(box(.5,.35,.3,0x222222,0,0,0));cam.add(cyl(.12,.12,.2,0x888888,0,0,.22,8)).rotation.x=0;cam.position.set(-1.9,1.35,2.9);W.g.add(cam);
  const fl=new THREE.Sprite(new THREE.SpriteMaterial({color:0xffffff,transparent:true,opacity:0,depthTest:false}));fl.scale.set(2.4,2.4,1);fl.position.set(-2.4,1.5,3.3);W.g.add(fl);
  const photo=box(.5,.04,.4,0xffffff,0,0,0);W.g.add(photo);
  const co=new THREE.Group();[0,1,2].forEach(i=>{const c=cyl(.22,.22,.07,0xffc83a,0,i*.08,0,10,{emissive:0xb88a10,emissiveIntensity:.4});co.add(c)});co.position.set(5.4,3.2,0);W.g.add(co);
  const ko=person({body:0x7a4a5a,legs:0x3a2a30,hat:'hair'});ko.position.set(5.2,0,1);W.g.add(ko);
  const l1=lab(W,'서 대표',-2.2,3.2,2.4,2.2),l2=lab(W,'강 선생(수집가)',5.2,3.2,1,3.4),l3=lab(W,'소라 제기',-4.6,2.4,1,2.2);
  return t=>{animPerson(so,t,false);animPerson(ko,t,t>4.6);sh.rotation.y=t*.7;
   fl.material.opacity=(t>1&&t<1.25)||(t>1.8&&t<2.05)?.9:0;
   photo.visible=t>2.2&&t<5;fly(photo,[-1.9,1.5,3],[5,1.9,1.4],t,2.4,2.4,1.6);photo.rotation.y=t*4;
   appear(co,t,4.8);co.rotation.y=t*2;appear(l1,t,.2);appear(l2,t,.5);appear(l3,t,.4)}},
 function(W){W.sky(0xe8d9b0);W.cam([0,4.2,9],[0,1,.8]);gnd(W,0xc9a96a,28,10,0,1);
  W.g.add(box(9,.5,3.4,0x8a6440,0,.25,1.2));
  const a=shell(0xf2e6d6,1.3);a.position.set(-2.6,.5,1.2);W.g.add(a);const b=shell(0xc2ab92,1.3);b.position.set(2.6,.5,1.2);W.g.add(b);
  const ring=mesh(new THREE.TorusGeometry(.9,.07,6,28,Math.PI*1.6),new THREE.MeshBasicMaterial({color:0xd9a94a}),0,1.7,1.2);ring.castShadow=false;W.g.add(ring);
  const np=new THREE.Mesh(new THREE.PlaneGeometry(2.6,1.7),new THREE.MeshBasicMaterial({map:textTex('바람은 지나가도\n값은 남는다',420,280,'#f6ecd0','#7a1f16',52),side:THREE.DoubleSide}));np.position.set(0,3.8,2.2);np.rotation.x=-.15;W.g.add(np);
  const l1=lab(W,'진품',-2.6,2.6,1.2,1.8),l2=lab(W,'모조품',2.6,2.6,1.2,2);
  return t=>{a.rotation.y=t*.8;b.rotation.y=-t*.8;ring.rotation.z=t*1.5;appear(l1,t,.3);appear(l2,t,.9);appear(ring,t,1.2);appear(np,t,2.4);W.cp[0]=Math.sin(t*.3)*.8}},
 function(W){W.sky(0xf6cba6);W.cam([2,3.4,10],[2,1.2,0]);sea(W,0x4f7aa0);
  const sun=mesh(new THREE.SphereGeometry(1.4,16,12),new THREE.MeshBasicMaterial({color:0xfff0b0}),-3,-1,-10);sun.castShadow=false;W.g.add(sun);
  const bt=new THREE.Group();bt.add(box(2.8,.5,1.1,0x7a4a2a,0,.1,0));bt.add(cyl(.05,.05,2.4,0x5a3d22,0,1.4,0,6));bt.add(box(1.5,1.6,.05,0xf4f0e4,.5,1.5,0));const cr=box(.7,.6,.7,0xb08a5a,-.5,.65,0);bt.add(cr);W.g.add(bt);
  const isl=gnd(W,0xc9b27a,7,5,8.2,0,.2);const wh=new THREE.Group();wh.add(box(2.4,1.5,2,0xa08a6a,0,.75,0));const r=box(2.7,.2,2.3,0x6a4a3a,0,1.6,0);wh.add(r);wh.position.set(8.8,.35,-.4);W.g.add(wh);
  const cr2=box(.7,.6,.7,0xb08a5a,0,0,0);cr2.visible=false;W.g.add(cr2);
  const l1=lab(W,'새벽 첫 배',-4,3,0,2.6),l2=lab(W,'우도 창고',8.6,3.4,-.4,2.6);
  return t=>{sun.position.y=-1+sm(t/6)*4.5;const k=sm((t-.2)/4.4),x=-8+k*10.5;bt.position.set(x,Math.sin(t*2)*.08,1.5);bt.rotation.z=Math.sin(t*1.7)*.03;l1.position.x=x;
   if(t>5){cr.visible=false;cr2.visible=true;fly(cr2,[2.2,.9,1.5],[8.8,1,.3],t,5,1.8,1.6);if(t>7)cr2.visible=false}
   appear(l2,t,.6);W.cp[0]=2+Math.min(t,5)*.15}},
 function(W){W.sky(0xfdeab8);W.cam([0,2.8,8.5],[0,1.4,0]);gnd(W,0xf3d9a0,16,9,0,0);
  const ped=cyl(.9,1.1,.9,0x8a8a8a,0,.45,0,10);W.g.add(ped);const sh=shell(0xf2e6d6,1.6);sh.position.set(0,.9,0);W.g.add(sh);
  const eb=person({body:0xd9728a,hat:'hair'});eb.position.set(-3,0,.8);W.g.add(eb);const gm=person({body:0x6a7a8a,hat:'scarf'});gm.position.set(3,0,.8);W.g.add(gm);
  const sp=spark(W,16,0,.6,0,3.2),w=wind(W,3.2,-1);const l1=lab(W,'은비',-3,3.1,.8,1.8),l2=lab(W,'소라 제기',0,3.2,0,2.6);
  return t=>{sh.rotation.y=t;sh.position.y=.9+Math.sin(t*2)*.06;animPerson(eb,t,t>1);animPerson(gm,t,false);sp(t);w(t);appear(l1,t,.5);appear(l2,t,1)}}
],
c3:[
 function(W){W.sky(0xbfe0b8);W.cam([0,3.4,9.5],[0,1.2,0]);gnd(W,0x6f9a5a,28,12,0,0);
  [-3,0,3].forEach(x=>{W.g.add(cyl(1,1,.1,0x7a766a,x,.04,0,16));W.g.add(cyl(.78,.78,.12,0x14100a,x,.07,0,16))});
  [-7,7].forEach(x=>{const t=tree(x,-3,1.8);W.g.add(t)});
  const cols=[0x6a5a8a,0x8a5a4a,0x4a7a6a];const hs=[-3,0,3].map((x,i)=>{const h=person({body:cols[i],hat:i===1?'white':'hair'});h.position.set(x,-2.6,0);W.g.add(h);return h});
  const ls=[lab(W,'고을나',-3,3.4,0,2.2),lab(W,'양을나',0,3.4,0,2.2),lab(W,'부을나',3,3.4,0,2.2)];const sp=spark(W,14,0,.4,0,4);
  return t=>{hs.forEach((h,i)=>{const k=sm((t-.6-i*1.1)/1.6);h.position.y=-2.6+k*2.6;animPerson(h,t,false)});ls.forEach((l,i)=>appear(l,t,2.2+i*1.1));sp(t);W.cp[0]=Math.sin(t*.25)*1.2}},
 function(W){W.sky(0xd8ecc8);W.cam([0,3.4,9.5],[0,1.3,0]);gnd(W,0x8ab870,28,12,0,0);
  const bx=new THREE.Group();bx.add(box(2.2,2.6,1.4,0x9a8a6a,0,1.3,0));bx.add(box(2.4,.2,1.6,0x6a5a3a,0,2.7,0));const dr=box(1.0,2,.1,0x4a3a22,0,1.1,.76);bx.add(dr);bx.position.set(3.2,0,0);W.g.add(bx);
  const sd=[0,1,2,3,4].map(i=>{const s=sph(.2,[0xd8b048,0xc27a3a,0x8a6a3a,0xe8d080,0xa0804a][i],0,0,0,1,.7,1);s.visible=false;W.g.add(s);return s});
  const q=lab(W,'열쇠로 열린 보관함',3.2,3.9,0,3.4),qq=lab(W,'토종 씨앗',-3.4,2.4,0,2.4);
  const bag=new THREE.Group();[0xd8b048,0xc27a3a,0xe8d080].forEach((c,i)=>bag.add(box(.55,.7,.2,c,-.4+i*.45,.35,0)));bag.position.set(-3.4,.1,.6);W.g.add(bag);
  return t=>{dr.rotation.y=-sm((t-.8)/.8)*1.6;dr.position.x=-.5+Math.cos(dr.rotation.y)*.5;dr.position.z=.76-Math.sin(dr.rotation.y)*.5;
   sd.forEach((s,i)=>{const t0=1.8+i*.35;s.visible=t>t0&&t<t0+3;const k=sm((t-t0)/2.4);s.position.set(2.6-k*5.6,1.1+Math.sin(k*3.14)*1.6,.8)});
   appear(q,t,.8);appear(qq,t,2.4);bag.visible=t>3.2;bag.rotation.y=Math.sin(t*2)*.1}},
 function(W){W.sky(0xd6dcc8);W.cam([0,3.2,10],[0,1.3,0]);gnd(W,0x9aa87a,30,12,0,0);
  const ho=new THREE.Group();ho.add(box(2.4,2.6,1.4,0x9a8a6a,0,1.3,0));ho.position.set(5.4,0,-.4);W.g.add(ho);
  const kw=person({body:0xe8e4da,legs:0x2a2a30,hat:'hair'});kw.position.set(-4.4,0,2.2);W.g.add(kw);
  const ck=new THREE.Group();ck.add(sph(.14,0xffc83a,0,0,0,1,1,1,{},1));ck.add(box(.5,.07,.07,0xffc83a,.3,0,0));W.g.add(ck);
  const cam=new THREE.Group();cam.add(box(.5,.35,.3,0x222222,0,0,0));cam.position.set(-3.7,1.4,2.6);W.g.add(cam);
  const fl=new THREE.Sprite(new THREE.SpriteMaterial({color:0xffffff,transparent:true,opacity:0,depthTest:false}));fl.scale.set(2.4,2.4,1);fl.position.set(-3.2,1.6,3.2);W.g.add(fl);
  const l1=lab(W,'곽 소장',-4.4,3.2,2.2,2.2),l2=lab(W,'보관함',5.4,3.6,-.4,2.4),l3=lab(W,'열쇠는 둘뿐',0,3.6,0,3);
  return t=>{animPerson(kw,t,false);const k=sm((t-.4)/3.2);kw.position.x=-4.4+k*5.2;kw.rotation.y=Math.PI/2*(t<3.8?1:.2);l1.position.x=kw.position.x;
   ck.position.set(kw.position.x+.5,1.4,kw.position.z);fl.material.opacity=(t>4&&t<4.25)||(t>4.8&&t<5.05)?.9:0;appear(l2,t,.3);appear(l3,t,2)}},
 function(W){W.sky(0xf2d8b4);W.cam([2,3.2,10],[2,1.2,0]);sea(W,0xc27a70);gnd(W,0xe0c690,18,5,8,1,-.05);
  const sun=mesh(new THREE.SphereGeometry(1.4,16,12),new THREE.MeshBasicMaterial({color:0xffe0a0}),-3,2,-10);sun.castShadow=false;W.g.add(sun);
  const cr=new THREE.Group();cr.add(box(1.2,.8,.9,0x9a6a3a,0,.4,0));const lid=box(1.26,.1,.96,0x7a4f28,0,.85,0);cr.add(lid);W.g.add(cr);
  const sp=spark(W,12,6.4,1.2,1,2.4);const s2=[0,1,2].map(i=>{const p=person({body:[0x6a5a8a,0x8a5a4a,0x4a7a6a][i],hat:'hair'});p.scale.setScalar(.6);p.position.set(5+i*.8,0,2.6);p.visible=false;W.g.add(p);return p});
  const l1=lab(W,'나무 상자',-3,2.6,1.5,2.4),l2=lab(W,'오곡 씨앗',6.4,3.2,1,2.4),l3=lab(W,'나눠 심기',6.4,4.2,1,2.4);
  return t=>{const k=sm((t-.2)/3.6),x=-4.5+k*10.5;cr.position.set(x,k<1?Math.sin(t*2)*.08:0,1.5);l1.position.x=x;lid.rotation.x=-sm((t-4)/1)*1.2;lid.position.y=.85+sm((t-4)/1)*.2;
   s2.forEach((p,i)=>{p.visible=t>5+i*.5;animPerson(p,t,false)});if(t>4.4)sp(t);appear(l2,t,4.4);appear(l3,t,5.6);W.cp[0]=2+Math.min(t,5)*.2}},
 function(W){W.sky(0xc8e0e8);W.cam([0,3.2,10],[0,1.3,0]);gnd(W,0x9cc0a0,30,12,0,0);
  const kw=person({body:0xe8e4da,legs:0x2a2a30,hat:'hair'});kw.position.set(-4,0,2);W.g.add(kw);
  const bd=new THREE.Group();bd.add(box(3,4,2.2,0x7a8aa8,0,2,0));for(let r=0;r<4;r++)for(let c=0;c<3;c++)bd.add(box(.5,.5,.06,0xffe28a,-.9+c*.9,.8+r*.8,1.13));bd.position.set(5.4,0,-1);W.g.add(bd);
  const ph=box(.6,.04,.45,0xffffff,0,0,0);W.g.add(ph);
  const coins=[0,1,2,3].map(i=>{const c=cyl(.2,.2,.06,0xffc83a,0,0,0,10,{emissive:0xb88a10,emissiveIntensity:.4});c.rotation.x=Math.PI/2;W.g.add(c);return c});
  const l1=lab(W,'곽 소장',-4,3.2,2,2.2),l2=lab(W,'해외 종자 회사',5.4,5,-1,3.4),l3=lab(W,'독점하면 큰돈!',0,4,0,3.4);
  return t=>{animPerson(kw,t,t>.4&&t<4);ph.visible=t>.8&&t<4;fly(ph,[-3.4,1.6,2],[5,2.2,0],t,.8,2.4,1.6);ph.rotation.y=t*4;
   coins.forEach((c,i)=>{const t0=3.6+i*.4;c.visible=t>=t0&&t<t0+1.6;fly(c,[4.4,2.4,.6],[-3,1.6,2],t,t0,1.4,1.2);c.rotation.z=t*5});appear(l1,t,.2);appear(l2,t,.6);appear(l3,t,3)}},
 function(W){W.sky(0xfdeab8);W.cam([0,3,9],[0,1.4,0]);gnd(W,0xf3d9a0,18,9,0,0);
  const gh=new THREE.Group();gh.add(box(5,.12,3,0x9aa87a,0,.06,0));[[-2.5,-1.5],[2.5,-1.5],[-2.5,1.5],[2.5,1.5]].forEach(p=>gh.add(box(.08,2,.08,0xd8d8d0,p[0],1,p[1])));gh.add(box(5,.06,3,0xdff2f0,0,2.03,0,{transparent:true,opacity:.35}));gh.position.set(-3,0,0);W.g.add(gh);
  const bag=new THREE.Group();[0xd8b048,0xc27a3a,0xe8d080].forEach((c,i)=>bag.add(box(.55,.7,.2,c,-.5+i*.5,.35,0)));bag.position.set(-3,.2,0);W.g.add(bag);
  const da=person({body:0xd9728a,hat:'hair'});da.position.set(2,0,1);W.g.add(da);const mg=person({body:0x4a6a5a,hat:'cap'});mg.position.set(4.2,0,.6);W.g.add(mg);
  const sp=spark(W,16,-1,.6,0,3.4);const l1=lab(W,'씨앗',-3,2.6,0,1.8),l2=lab(W,'다영',2,3.1,1,1.8);
  return t=>{const k=sm((t-1)/2.6);bag.position.x=-3+k*3.6;bag.position.y=.2+Math.sin(k*3.14)*.8;animPerson(da,t,t>.8);animPerson(mg,t,false);sp(t);appear(l1,t,.3);appear(l2,t,.9)}}
]};

let R=null;                       /* 3D 상태 */
function init3D(){
  try{
    if(typeof THREE==='undefined'||typeof person!=='function'||typeof ocean!=='function')return false;
    const st=$('rcStage'),cv=document.createElement('canvas');cv.className='rc-3d';st.appendChild(cv);
    const rd=new THREE.WebGLRenderer({canvas:cv,antialias:true});
    rd.setPixelRatio(Math.min(window.devicePixelRatio||1,1.25));
    const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(45,1,.1,120);
    scene.add(new THREE.HemisphereLight(0xffffff,0x8a8a7a,.95));
    const d=new THREE.DirectionalLight(0xfff2d8,.85);d.position.set(6,10,8);scene.add(d);
    R={rd,cv,scene,cam,W:null,upd:null,t0:0,raf:0};
    size3D();window.addEventListener('resize',size3D);
    return true;
  }catch(e){R=null;return false}
}
function size3D(){if(!R)return;const st=$('rcStage'),w=st.clientWidth||600,h=st.clientHeight||300;R.rd.setSize(w,h,false);R.cam.aspect=w/h;R.cam.fov=w/h<1.3?62:45;R.cam.updateProjectionMatrix()}
function free(W){if(!W)return;R.scene.remove(W.g);W.g.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){if(o.material.map)o.material.map.dispose();o.material.dispose()}})}
function show3D(idx){
  free(R.W);
  const W={g:new THREE.Group(),upd:[],cp:[0,2,8],cl:[0,1,0],scene:null,
    sky(c){R.scene.background=new THREE.Color(c);R.scene.fog=new THREE.Fog(c,22,60)},
    cam(p,l){W.cp=p.slice();W.cl=l.slice()}};
  W.scene=W.g;R.scene.add(W.g);R.W=W;
  R.upd=S3[R.id][idx](W);R.t0=performance.now();
  if(!R.raf)R.raf=requestAnimationFrame(loop3D);
}
function loop3D(){
  if(!R)return;R.raf=requestAnimationFrame(loop3D);
  if(document.hidden)return;
  const t=(performance.now()-R.t0)/1000*SPEED,W=R.W;
  W.upd.forEach(f=>f(t));if(R.upd)R.upd(t);
  const f=R.cam.aspect<1.8?1.3:1;                      /* 화면이 좁으면 조금 더 멀리서 비춘다 */
  R.cam.position.set(W.cl[0]+(W.cp[0]-W.cl[0])*f,W.cl[1]+(W.cp[1]-W.cl[1])*f,W.cl[2]+(W.cp[2]-W.cl[2])*f);R.cam.lookAt(W.cl[0],W.cl[1],W.cl[2]);
  R.rd.render(R.scene,R.cam);
}
function end3D(){
  if(!R)return;cancelAnimationFrame(R.raf);window.removeEventListener('resize',size3D);
  free(R.W);R.rd.dispose();try{R.rd.forceContextLoss()}catch(e){}R.cv.remove();R=null;
}

const SPEED=1.3;                  /* 재생 속도 (1 = 예전 속도) */
const AUTO=Math.round(9000/SPEED);

function clearActs(){acts.forEach(t=>clearTimeout(t));acts=[]}
function draw(){
  const S=sc[i],st=$('rcStage');
  clearActs();
  if(R){show3D(i)}
  else{
  st.innerHTML='';
  st.style.background='linear-gradient('+S.bg[0]+','+S.bg[1]+')';
  if(S.wave){const w=document.createElement('div');w.className='rc-wave';st.appendChild(w)}
  S.a.forEach(a=>{
    const el=document.createElement('div');el.className='rc-act';
    el.style.left=a.x+'%';el.style.top=a.y+'%';el.style.fontSize=(a.s||3)+'em';
    const face=document.createElement('span');face.className='rc-face'+(a.bob?' bob':'');
    face.textContent=a.e||a.txt||'';
    if(a.txt){face.classList.add('txt')}
    el.appendChild(face);
    if(a.lab){const l=document.createElement('span');l.className='rc-lab';l.textContent=a.lab;el.appendChild(l)}
    st.appendChild(el);
    acts.push(setTimeout(()=>{
      el.classList.add('in');
      if(a.to){acts.push(setTimeout(()=>{el.style.transitionDuration=Math.round((a.dur||1500)/SPEED)+'ms,'+Math.round((a.dur||1500)/SPEED)+'ms,.4s';el.style.left=a.to[0]+'%';el.style.top=a.to[1]+'%'},350/SPEED))}
    },(a.at||0)/SPEED));
  });
  }
  $('rcText').textContent=S.text;
  $('rcDots').innerHTML='';
  sc.forEach((_,k)=>{const d=document.createElement('span');d.className='rc-dot'+(k===i?' on':k<i?' past':'');$('rcDots').appendChild(d)});
  $('rcPrev').disabled=i===0;
  $('rcNext').textContent=i===sc.length-1?'결과 보기 ▶':'다음 ▶';
  const bar=$('rcBar');bar.style.animation='none';void bar.offsetWidth;
  bar.style.animation=i===sc.length-1?'none':'rcbar '+AUTO+'ms linear forwards';
  if(typeof sfx==='function')sfx('ding');
  clearTimeout(timer);
  if(i<sc.length-1)timer=setTimeout(()=>go(1),AUTO);
}
function go(d){
  const n=i+d;
  if(n<0)return;
  if(n>=sc.length){finish();return}
  i=n;draw();
}
function finish(){
  clearTimeout(timer);clearActs();end3D();
  document.removeEventListener('keydown',key,true);
  $('pRecap').classList.remove('on');
  const f=done;done=null;
  if(typeof sfx==='function')sfx('ok');
  if(f)f();
}
function skip(){finish()}
function key(e){
  if(e.key==='ArrowRight'||e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();go(1)}
  else if(e.key==='ArrowLeft'){e.preventDefault();e.stopPropagation();go(-1)}
  else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();skip()}
}
function play(id,cb){
  if(!DATA[id]){if(cb)cb();return}
  sc=DATA[id];i=0;done=cb||null;
  $('rcFoot').textContent=FOOT;
  $('pRecap').classList.add('on');
  $('rcStage').innerHTML='';
  if(S3[id]&&init3D())R.id=id;
  document.addEventListener('keydown',key,true);
  draw();
}
return {play,go,skip,has:id=>!!DATA[id]};
})();
