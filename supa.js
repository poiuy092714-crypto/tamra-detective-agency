/* =====================================================================
   계정·기록 저장: Supabase 연결
   - game.js 가 쓰는 api(method, path, body) 를 여기서 만든다. 답의 모양은 {ok, status, ...} 이다.
   - 여기서 쓰는 키는 브라우저에 보여도 되는 "공개용 키"뿐이다.
     남의 기록을 막는 일은 DB 접근 규칙(supabase/schema.sql)이 한다.
   - 아이디는 안에서 "아이디@emailDomain" 이라는 가짜 이메일로 바꿔 Supabase 가입 기능을 쓴다.
     비밀번호는 Supabase 가 되돌릴 수 없는 해시(bcrypt)로 저장한다.
   - 로그인 없이 쓰면 Supabase 에 아무것도 보내지 않는다.
   ===================================================================== */
(function(){
  'use strict';
  const CFG=(window.TAMRA_CONFIG||{}).supabase||{};
  const KEY='tamra_session';
  const ID_RE=/^[a-z0-9_]{4,16}$/;

  const fail=(status,error,message)=>({ok:false,status,error,message});
  const offline=()=>fail(0,'network','서버에 연결할 수 없어요.');
  const needLogin=()=>fail(401,'login_required','로그인이 필요해요.');

  /* ---- 로그인 상태 (이 브라우저에 보관, 로그아웃하면 지운다) ---- */
  const readSession=()=>{try{return JSON.parse(localStorage.getItem(KEY))}catch(e){return null}};
  function keepSession(j){
    const s={access:j.access_token,refresh:j.refresh_token,exp:Date.now()+(j.expires_in||3600)*1000,uid:j.user.id,name:String(j.user.email).split('@')[0]};
    try{localStorage.setItem(KEY,JSON.stringify(s))}catch(e){}
    memory=s;return s;
  }
  function dropSession(){memory=null;try{localStorage.removeItem(KEY)}catch(e){}}
  let memory=readSession(),refreshing=null;

  async function call(url,method,{token,body,prefer}={}){
    const headers={apikey:CFG.publishableKey};
    if(token)headers.Authorization='Bearer '+token;
    if(body!==undefined)headers['Content-Type']='application/json';
    if(prefer)headers.Prefer=prefer;
    const r=await fetch(CFG.url+url,{method,headers,body:body!==undefined?JSON.stringify(body):undefined});
    const j=await r.json().catch(()=>null);
    return {ok:r.ok,status:r.status,json:j};
  }

  /* 만료가 가까우면 새로 받는다. 로그인이 끝났으면 null. 인터넷이 끊겼으면 오류를 던진다. */
  async function session(){
    let s=readSession()||memory;
    if(!s)return null;
    if(s.exp-Date.now()>60000)return s;
    refreshing=refreshing||(async()=>{
      const r=await call('/auth/v1/token?grant_type=refresh_token','POST',{body:{refresh_token:s.refresh}});
      if(r.ok&&r.json&&r.json.access_token)return keepSession(r.json);
      if(r.status>=400&&r.status<500&&r.status!==429){dropSession();return null}
      throw new Error('refresh failed');
    })().finally(()=>{refreshing=null});
    return refreshing;
  }

  /* ---- 가입 · 로그인 ---- */
  async function auth(kind,body){
    const id=String((body&&body.id)||'').toLowerCase(),pw=String((body&&body.pw)||'');
    if(kind==='signup'){
      if(!ID_RE.test(id))return fail(400,'bad_id','아이디는 영문 소문자·숫자·_ 4~16자로 만들어 주세요.');
      if(pw.length<8||pw.length>64)return fail(400,'bad_pw','비밀번호는 8~64자로 만들어 주세요.');
    }else if(!ID_RE.test(id))return fail(401,'bad_login','아이디 또는 비밀번호가 올바르지 않아요.');
    const r=await call(kind==='signup'?'/auth/v1/signup':'/auth/v1/token?grant_type=password','POST',{body:{email:id+'@'+CFG.emailDomain,password:pw}});
    const j=r.json||{};
    if(r.ok&&j.access_token){keepSession(j);return {ok:true,status:200,user:id}}
    const code=j.error_code||j.code;
    if(r.status===429)return fail(429,'rate','시도가 너무 많아요. 잠시 후에 다시 해 주세요.');
    if(code==='user_already_exists'||code==='email_exists')return fail(409,'taken','이미 있는 아이디예요.');
    if(code==='weak_password')return fail(400,'bad_pw','더 어려운 비밀번호를 써 주세요.');
    if(code==='invalid_credentials')return fail(401,'bad_login','아이디 또는 비밀번호가 올바르지 않아요.');
    return fail(r.status,'server',(kind==='signup'?'가입':'로그인')+'하지 못했어요. ('+(code||r.status)+')');
  }

  /* ---- 기록 ---- */
  const localTime=t=>{const d=new Date(t);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,19)};
  const caseOut=r=>({id:r.id,caseId:r.case_id,caseTitle:r.case_title,grade:r.grade,mistakes:r.mistakes,hints:r.hints,xp:r.xp,minutes:r.minutes,clues:r.clues,links:r.links,solvedAt:localTime(r.solved_at)});
  const courseOut=r=>({id:r.id,caseId:r.case_id,caseTitle:r.case_title,source:r.source,conditions:r.conditions,course:r.course,words:r.words,createdAt:localTime(r.created_at)});
  const courseRow=r=>{
    const days=(r.course&&r.course.days)||[];
    return {id:r.id,createdAt:localTime(r.created_at),caseId:r.case_id,caseTitle:r.case_title,source:r.source,
      dayCount:days.length,stopCount:days.reduce((n,d)=>n+((d.stops||[]).length),0),wordCount:(r.words||[]).length};
  };
  const KINDS={
    cases:{table:'case_records',order:'solved_at.desc',out:caseOut,row:caseOut,
      in:b=>({case_id:b.caseId,case_title:b.caseTitle,grade:b.grade,mistakes:b.mistakes,hints:b.hints,xp:b.xp,minutes:b.minutes,clues:b.clues,links:b.links})},
    courses:{table:'course_records',order:'created_at.desc',out:courseOut,row:courseRow,
      in:b=>({case_id:b.caseId,case_title:b.caseTitle,source:b.source,conditions:b.conditions,course:b.course,words:b.words})}
  };

  async function data(s,method,parts,body){
    const rest=(url,m,opt)=>call('/rest/v1/'+url,m,Object.assign({token:s.access},opt));
    const bad=r=>{if(r.status===401){dropSession();return needLogin()}return fail(r.status,'server','저장소에서 처리하지 못했어요.')};
    const done={ok:true,status:200};

    if(parts[0]==='run'){
      if(method==='GET'){const r=await rest('game_runs?select=run','GET');return r.ok?{ok:true,status:200,run:r.json[0]?r.json[0].run:null}:bad(r)}
      if(method==='PUT'){const r=await rest('game_runs?on_conflict=user_id','POST',{body:{user_id:s.uid,run:body,updated_at:new Date().toISOString()},prefer:'resolution=merge-duplicates,return=minimal'});return r.ok?done:bad(r)}
      if(method==='DELETE'){const r=await rest('game_runs?user_id=eq.'+s.uid,'DELETE');return r.ok?done:bad(r)}
    }

    if(parts[0]==='records'){
      if(parts.length===1&&method==='GET'){
        const [a,b]=await Promise.all(['cases','courses'].map(k=>rest(KINDS[k].table+'?select=*&order='+KINDS[k].order,'GET')));
        if(!a.ok||!b.ok)return bad(a.ok?b:a);
        return {ok:true,status:200,cases:a.json.map(KINDS.cases.row),courses:b.json.map(KINDS.courses.row)};
      }
      const K=KINDS[parts[1]];
      if(K&&parts.length===2&&method==='POST'){
        const r=await rest(K.table,'POST',{body:K.in(body),prefer:'return=representation'});
        return r.ok?{ok:true,status:200,id:r.json[0].id}:bad(r);
      }
      if(K&&parts.length===3){
        const one=K.table+'?id=eq.'+encodeURIComponent(parts[2]);
        const none=fail(404,'not_found','기록을 찾을 수 없어요.');
        if(method==='GET'){const r=await rest(one+'&select=*','GET');return r.ok?(r.json[0]?{ok:true,status:200,record:K.out(r.json[0])}:none):bad(r)}
        if(method==='DELETE'){const r=await rest(one,'DELETE',{prefer:'return=representation'});return r.ok?(r.json.length?done:none):bad(r)}
      }
    }
    return fail(404,'not_found','없는 주소예요.');
  }

  window.api=async function(method,path,body){
    if(!CFG.url||!CFG.publishableKey)return offline();
    const parts=path.split('/').filter(Boolean).slice(1); // 'api' 제거
    try{
      if(parts[0]==='signup'||parts[0]==='login')return await auth(parts[0],body);
      if(parts[0]==='logout'){
        const s=memory;dropSession();
        if(s)await call('/auth/v1/logout?scope=local','POST',{token:s.access}).catch(()=>{});
        return {ok:true,status:200};
      }
      const s=await session();
      if(parts[0]==='me')return {ok:true,status:200,user:s?s.name:null};
      if(!s)return needLogin();
      return await data(s,method,parts,body);
    }catch(e){return offline()}
  };
})();
