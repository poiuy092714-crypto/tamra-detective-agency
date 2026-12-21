#!/usr/bin/env python3
"""탐라 수사국 테스트 서버: 게임 파일 보내 주기 + 가입/로그인 + 기록 저장 (파이썬 표준 라이브러리만 사용)

실행:  python server.py          → http://127.0.0.1:8765/game.html
       python server.py 9000     → 포트 바꾸기
저장:  data/users.json (가입자·비밀번호 해시), data/saves.json (사람별 기록). 둘 다 .gitignore 로 GitHub 에 올라가지 않는다.
"""
import base64, hashlib, hmac, json, os, re, secrets, sys, tempfile, threading, time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(ROOT, 'data')
USERS_F = os.path.join(DATA, 'users.json')
SAVES_F = os.path.join(DATA, 'saves.json')
LOCK = threading.RLock()

ID_RE = re.compile(r'^[a-z0-9_]{4,16}$')
SESSION_TTL = 12 * 3600
MAX_BODY = 64 * 1024
MAX_CASES, MAX_COURSES = 50, 30
SCRYPT_N, SCRYPT_R, SCRYPT_P = 2 ** 14, 8, 1

SESSIONS = {}   # 토큰 → {uid, exp}   (서버를 다시 켜면 로그인이 풀린다)
FAILS = {}      # 로그인 실패 기록: 키 → {n, until}
SIGNUPS = {}    # IP별 가입 횟수 제한

# ---- AI 응답 테스트 모드: python server.py --ai-test
# 대화창 질문을 data/ai-queue/ 폴더에 요청 파일로 남기고, 그 폴더에 res-<번호>.json 이 생기면 돌려준다.
# (하위 에이전트가 prompts/system-prompt.md 를 지시로 받아 AI 역할을 맡아 res 파일을 만든다.)
# 실제 서비스에서는 쓰지 않는다. 켜지 않으면 /api/chat-ai 는 없는 주소다.
AI_TEST = '--ai-test' in sys.argv
QUEUE = os.path.join(DATA, 'ai-queue')
AI_WAIT = 40            # 초
AI_PENDING_MAX = 5


# ---------------------------------------------------------------- 파일 읽기/쓰기
def read_json(path, default):
    try:
        with open(path, 'r', encoding='utf-8') as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def write_json(path, obj):
    """임시 파일에 쓴 뒤 바꿔치기: 쓰는 도중에 꺼져도 기존 파일이 깨지지 않는다."""
    os.makedirs(DATA, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=DATA, suffix='.tmp')
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            json.dump(obj, f, ensure_ascii=False, indent=1)
        os.replace(tmp, path)
    except Exception:
        try:
            os.remove(tmp)
        except OSError:
            pass
        raise


# ---------------------------------------------------------------- 비밀번호 (되돌릴 수 없는 해시)
def b64(b):
    return base64.b64encode(b).decode('ascii')


def hash_pw(pw):
    salt = os.urandom(16)  # 사용자마다 다른 소금값
    h = hashlib.scrypt(pw.encode('utf-8'), salt=salt, n=SCRYPT_N, r=SCRYPT_R, p=SCRYPT_P, dklen=32)
    return 'scrypt$%d$%d$%d$%s$%s' % (SCRYPT_N, SCRYPT_R, SCRYPT_P, b64(salt), b64(h))


def check_pw(pw, stored):
    try:
        _, n, r, p, salt, h = stored.split('$')
        calc = hashlib.scrypt(pw.encode('utf-8'), salt=base64.b64decode(salt), n=int(n), r=int(r), p=int(p), dklen=32)
        return hmac.compare_digest(calc, base64.b64decode(h))
    except Exception:
        return False


DUMMY_HASH = hash_pw('dummy-password-for-timing')  # 없는 아이디도 같은 시간이 걸리게 한다


# ---------------------------------------------------------------- 입력 검사
class Bad(Exception):
    def __init__(self, code, msg, status=400):
        self.code, self.msg, self.status = code, msg, status


def s(v, n, pat=None, allow_empty=False):
    if not isinstance(v, str) or len(v) > n or (not v and not allow_empty):
        raise Bad('invalid', '입력 형식이 올바르지 않아요.')
    if pat and not re.fullmatch(pat, v):
        raise Bad('invalid', '입력 형식이 올바르지 않아요.')
    return v


def i(v, lo, hi):
    if isinstance(v, bool) or not isinstance(v, int) or not lo <= v <= hi:
        raise Bad('invalid', '입력 형식이 올바르지 않아요.')
    return v


def lst(v, n):
    if not isinstance(v, list) or len(v) > n:
        raise Bad('invalid', '입력 형식이 올바르지 않아요.')
    return v


def now_iso():
    return time.strftime('%Y-%m-%dT%H:%M:%S', time.localtime())


def clean_case(b):
    return {
        'caseId': s(b.get('caseId'), 8, r'c\d{1,2}'),
        'caseTitle': s(b.get('caseTitle'), 40),
        'grade': s(b.get('grade'), 1, r'[SAB]'),
        'mistakes': i(b.get('mistakes'), 0, 999), 'hints': i(b.get('hints'), 0, 999),
        'xp': i(b.get('xp'), 0, 1000), 'minutes': i(b.get('minutes'), 0, 9999),
        'clues': [s(x, 6, r'[A-Za-z0-9]+') for x in lst(b.get('clues'), 12)],
        'links': [s(x, 4, r'L\d') for x in lst(b.get('links'), 10)],
    }


def clean_course(b):
    cond = b.get('conditions')
    if not isinstance(cond, dict):
        raise Bad('invalid', '입력 형식이 올바르지 않아요.')
    out = {
        'caseId': s(b.get('caseId'), 8, r'c\d{1,2}'),
        'caseTitle': s(b.get('caseTitle'), 40),
        'source': s(b.get('source'), 4, r'(AI|규칙)'),
        'conditions': {
            'days': i(cond.get('days'), 1, 3),
            'who': s(cond.get('who'), 10, r'[a-z]+'), 'move': s(cond.get('move'), 10, r'[a-z]+'),
            'walk': s(cond.get('walk'), 10, r'[a-z]+'), 'theme': s(cond.get('theme'), 10, r'[a-z]+'),
            'tags': [s(x, 10, r'[a-z]+') for x in lst(cond.get('tags', []), 6)],
            'start': s(cond.get('start', ''), 10, r'(\d{4}-\d{2}-\d{2})?', True),
        },
        'course': None,
        'words': [],
    }
    c = b.get('course')
    if c is not None:
        if not isinstance(c, dict):
            raise Bad('invalid', '입력 형식이 올바르지 않아요.')
        days = []
        for d in lst(c.get('days', []), 3):
            stops = []
            for st in lst(d.get('stops', []), 4):
                stops.append({'id': s(st.get('id'), 20, r'[a-z0-9_]+'), 'name': s(st.get('name'), 30),
                              'why': s(st.get('why', ''), 120, None, True)})
            days.append({'day': i(d.get('day'), 1, 3), 'stops': stops})
        out['course'] = {'intro': s(c.get('intro', ''), 120, None, True), 'days': days,
                         'notes': [s(x, 120) for x in lst(c.get('notes', []), 3)]}
    for w in lst(b.get('words', []), 5):
        out['words'].append({'term': s(w.get('term'), 20),
                             'meaning': None if w.get('meaning') is None else s(w.get('meaning'), 120)})
    return out


def check_run(v, depth=0):
    """진행 중 게임 상태: 키 이름과 깊이, 전체 크기를 제한한 JSON."""
    if depth > 6:
        raise Bad('invalid', '입력 형식이 올바르지 않아요.')
    if isinstance(v, dict):
        if len(v) > 60:
            raise Bad('invalid', '입력 형식이 올바르지 않아요.')
        for k, x in v.items():
            if not re.fullmatch(r'[A-Za-z0-9_:.\-]{1,40}', k):
                raise Bad('invalid', '입력 형식이 올바르지 않아요.')
            check_run(x, depth + 1)
    elif isinstance(v, list):
        if len(v) > 60:
            raise Bad('invalid', '입력 형식이 올바르지 않아요.')
        for x in v:
            check_run(x, depth + 1)
    elif isinstance(v, str):
        if len(v) > 200:
            raise Bad('invalid', '입력 형식이 올바르지 않아요.')
    elif not (v is None or isinstance(v, (bool, int, float))):
        raise Bad('invalid', '입력 형식이 올바르지 않아요.')
    return v


def summary(kind, r):
    if kind == 'cases':
        return {k: r.get(k) for k in ('id', 'caseId', 'caseTitle', 'grade', 'xp', 'mistakes', 'hints', 'minutes', 'solvedAt')}
    days = (r.get('course') or {}).get('days') or []
    return {'id': r['id'], 'createdAt': r.get('createdAt'), 'caseId': r.get('caseId'), 'caseTitle': r.get('caseTitle'),
            'source': r.get('source'), 'dayCount': len(days),
            'stopCount': sum(len(d.get('stops', [])) for d in days), 'wordCount': len(r.get('words', []))}


# ---------------------------------------------------------------- 서버
class Handler(SimpleHTTPRequestHandler):
    server_version = 'TamraServer'

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    # ---- 공통 응답
    def send_json(self, status, obj, cookie=None):
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        if cookie:
            self.send_header('Set-Cookie', cookie)
        self.end_headers()
        self.wfile.write(body)

    def read_body(self):
        ln = int(self.headers.get('Content-Length') or 0)
        if ln > MAX_BODY:
            raise Bad('too_big', '보내는 내용이 너무 커요.', 413)
        if ln == 0:
            return {}
        if 'application/json' not in (self.headers.get('Content-Type') or ''):
            raise Bad('invalid', '입력 형식이 올바르지 않아요.')
        try:
            v = json.loads(self.rfile.read(ln).decode('utf-8'))
        except Exception:
            raise Bad('invalid', '입력 형식이 올바르지 않아요.')
        if not isinstance(v, dict):
            raise Bad('invalid', '입력 형식이 올바르지 않아요.')
        return v

    def cookie_token(self):
        for part in (self.headers.get('Cookie') or '').split(';'):
            k, _, v = part.strip().partition('=')
            if k == 'tamra_sid':
                return v
        return None

    def current_user(self):
        t = self.cookie_token()
        ss = SESSIONS.get(t) if t else None
        if not ss:
            return None
        if ss['exp'] < time.time():
            SESSIONS.pop(t, None)
            return None
        return ss['uid']

    def need_user(self):
        u = self.current_user()
        if not u:
            raise Bad('login_required', '로그인이 필요해요.', 401)
        return u

    def check_origin(self):
        """다른 사이트가 몰래 보내는 요청 막기: Origin 이 있으면 이 서버 주소와 같아야 한다."""
        o = self.headers.get('Origin')
        if o and urlparse(o).netloc != self.headers.get('Host'):
            raise Bad('forbidden', '허용되지 않은 요청이에요.', 403)

    # ---- 라우팅
    def api(self, method):
        path = urlparse(self.path).path
        try:
            if method != 'GET':
                self.check_origin()
            self.route(method, path)
        except Bad as e:
            self.send_json(e.status, {'error': e.code, 'message': e.msg})
        except Exception as e:  # 예상 못 한 오류도 내용은 감춘다
            sys.stderr.write('서버 오류: %r\n' % (e,))
            self.send_json(500, {'error': 'server', 'message': '서버에 문제가 생겼어요.'})

    def chat_ai(self):
        """테스트용 중계: 질문 요청을 파일로 넘기고 답 파일을 기다린다."""
        b = self.read_body()
        d = b.get('data')
        ok = (b.get('mode') == 'chat' and isinstance(b.get('question'), str) and 0 < len(b['question']) <= 60
              and isinstance(d, list) and len(d) <= 3
              and all(isinstance(x, dict) and isinstance(x.get('id'), str) and isinstance(x.get('a'), str) and len(x['a']) <= 400 for x in d))
        if not ok:
            raise Bad('invalid', '요청 형식이 올바르지 않아요.')
        os.makedirs(QUEUE, exist_ok=True)
        pending = [f for f in os.listdir(QUEUE) if f.startswith('req-')]
        if len(pending) >= AI_PENDING_MAX:
            raise Bad('busy', '처리 중인 요청이 많아요.', 503)
        rid = secrets.token_hex(4)
        req = {'schemaVersion': b.get('schemaVersion', 1), 'mode': 'chat', 'question': b['question'],
               'case': {'id': str((b.get('case') or {}).get('id', 'c1'))[:8]},
               'data': [{'id': x['id'][:20], 'kind': str(x.get('kind', ''))[:10], 'a': x['a'], 'status': str(x.get('status', ''))[:10]} for x in d]}
        rp, sp = os.path.join(QUEUE, 'req-%s.json' % rid), os.path.join(QUEUE, 'res-%s.json' % rid)
        write_json(rp, req)
        try:
            end = time.time() + AI_WAIT
            while time.time() < end:
                if os.path.exists(sp):
                    time.sleep(0.05)
                    out = read_json(sp, None)
                    if out is not None:
                        return self.send_json(200, out)
                time.sleep(0.3)
            raise Bad('timeout', 'AI 응답이 없어요.', 504)
        finally:
            for f in (rp, sp):
                try:
                    os.remove(f)
                except OSError:
                    pass

    def route(self, method, path):
        parts = [p for p in path.split('/') if p][1:]  # 'api' 제거
        ip = self.client_address[0]
        if parts == ['chat-ai'] and method == 'POST' and AI_TEST:
            return self.chat_ai()
        if parts == ['me'] and method == 'GET':
            return self.send_json(200, {'user': self.current_user()})
        if parts == ['signup'] and method == 'POST':
            return self.signup(ip)
        if parts == ['login'] and method == 'POST':
            return self.login(ip)
        if parts == ['logout'] and method == 'POST':
            t = self.cookie_token()
            SESSIONS.pop(t, None)
            return self.send_json(200, {'ok': True}, 'tamra_sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0')
        if parts and parts[0] == 'run':
            return self.run_api(method)
        if parts and parts[0] == 'records':
            return self.records_api(method, parts[1:])
        raise Bad('not_found', '없는 주소예요.', 404)

    def signup(self, ip):
        b = self.read_body()
        uid = s(b.get('id'), 16, None).lower() if isinstance(b.get('id'), str) else ''
        pw = b.get('pw')
        if not ID_RE.match(uid):
            raise Bad('bad_id', '아이디는 영문 소문자·숫자·_ 4~16자로 만들어 주세요.')
        if not isinstance(pw, str) or not 8 <= len(pw) <= 64:
            raise Bad('bad_pw', '비밀번호는 8~64자로 만들어 주세요.')
        with LOCK:
            hour = [t for t in SIGNUPS.get(ip, []) if t > time.time() - 3600]
            if len(hour) >= 10:
                raise Bad('rate', '잠시 후에 다시 시도해 주세요.', 429)
            users = read_json(USERS_F, {'users': {}})
            if uid in users['users']:
                raise Bad('taken', '이미 있는 아이디예요.', 409)
            users['users'][uid] = {'id': uid, 'pwHash': hash_pw(pw), 'createdAt': now_iso()}
            write_json(USERS_F, users)
            saves = read_json(SAVES_F, {})
            saves[uid] = {'cases': [], 'courses': [], 'run': None}
            write_json(SAVES_F, saves)
            SIGNUPS[ip] = hour + [time.time()]
        self.start_session(uid)

    def start_session(self, uid):
        tok = secrets.token_urlsafe(32)
        SESSIONS[tok] = {'uid': uid, 'exp': time.time() + SESSION_TTL}
        self.send_json(200, {'user': uid}, 'tamra_sid=%s; HttpOnly; SameSite=Strict; Path=/; Max-Age=%d' % (tok, SESSION_TTL))

    def login(self, ip):
        b = self.read_body()
        uid = (b.get('id') or '').lower() if isinstance(b.get('id'), str) else ''
        pw = b.get('pw') if isinstance(b.get('pw'), str) else ''
        keys = ['u:' + uid[:16], 'ip:' + ip]
        with LOCK:
            for k in keys:
                f = FAILS.get(k)
                if f and f['until'] > time.time():
                    raise Bad('locked', '로그인을 여러 번 틀렸어요. 1분 뒤에 다시 시도해 주세요.', 429)
            users = read_json(USERS_F, {'users': {}})['users']
        u = users.get(uid)
        ok = check_pw(pw, u['pwHash'] if u else DUMMY_HASH) and u is not None  # 없는 아이디도 같은 시간·같은 문구
        if not ok:
            with LOCK:
                for k in keys:
                    f = FAILS.setdefault(k, {'n': 0, 'until': 0})
                    f['n'] += 1
                    if f['n'] >= (5 if k.startswith('u:') else 20):  # 아이디는 5번, 같은 접속지는 20번 틀리면 1분 잠금
                        f['n'], f['until'] = 0, time.time() + 60
            raise Bad('bad_login', '아이디 또는 비밀번호가 올바르지 않아요.', 401)
        with LOCK:
            FAILS.pop('u:' + uid, None)
        self.start_session(uid)

    def run_api(self, method):
        uid = self.need_user()
        with LOCK:
            saves = read_json(SAVES_F, {})
            mine = saves.setdefault(uid, {'cases': [], 'courses': [], 'run': None})
            if method == 'GET':
                return self.send_json(200, {'run': mine.get('run')})
            if method == 'PUT':
                run = check_run(self.read_body())
                if len(json.dumps(run)) > 40000:
                    raise Bad('too_big', '보내는 내용이 너무 커요.', 413)
                mine['run'] = run
            elif method == 'DELETE':
                mine['run'] = None
            else:
                raise Bad('not_found', '없는 주소예요.', 404)
            write_json(SAVES_F, saves)
        self.send_json(200, {'ok': True})

    def records_api(self, method, parts):
        uid = self.need_user()  # 항상 로그인한 사람 본인의 칸만 연다 (요청에서 아이디를 받지 않는다)
        with LOCK:
            saves = read_json(SAVES_F, {})
            mine = saves.setdefault(uid, {'cases': [], 'courses': [], 'run': None})
            if not parts and method == 'GET':
                return self.send_json(200, {
                    'cases': [summary('cases', r) for r in reversed(mine['cases'])],
                    'courses': [summary('courses', r) for r in reversed(mine['courses'])]})
            if not parts or parts[0] not in ('cases', 'courses'):
                raise Bad('not_found', '없는 주소예요.', 404)
            kind, items = parts[0], mine[parts[0]]
            if len(parts) == 1 and method == 'POST':
                b = self.read_body()
                rec = clean_case(b) if kind == 'cases' else clean_course(b)
                rec['id'] = 'r_' + secrets.token_hex(6)
                rec['solvedAt' if kind == 'cases' else 'createdAt'] = now_iso()
                items.append(rec)
                cap = MAX_CASES if kind == 'cases' else MAX_COURSES
                del items[:max(0, len(items) - cap)]  # 넘치면 오래된 것부터 지운다
                write_json(SAVES_F, saves)
                return self.send_json(200, {'ok': True, 'id': rec['id']})
            if len(parts) == 2:
                rec = next((r for r in items if r['id'] == parts[1]), None)
                if rec is None:
                    raise Bad('not_found', '기록을 찾을 수 없어요.', 404)  # 남의 기록 번호도 똑같이 "없음"
                if method == 'GET':
                    return self.send_json(200, {'record': rec})
                if method == 'DELETE':
                    items.remove(rec)
                    write_json(SAVES_F, saves)
                    return self.send_json(200, {'ok': True})
            raise Bad('not_found', '없는 주소예요.', 404)

    # ---- 정적 파일: 데이터·서버 코드·숨김 폴더는 내려보내지 않는다
    def blocked(self):
        p = urlparse(self.path).path
        segs = [x for x in p.split('/') if x]
        return bool(segs) and (segs[0] in ('data', '.git', '__pycache__') or segs[0].startswith('.') or segs[-1].endswith(('.py', '.pyc')) or '..' in segs)

    def do_GET(self):
        if self.path.startswith('/api/') or self.path == '/api':
            return self.api('GET')
        if self.blocked():
            return self.send_error(404)
        if AI_TEST and urlparse(self.path).path == '/config.js':   # 테스트 모드에서만 설정을 AI 켜짐으로 바꿔 내보낸다(파일은 그대로)
            t = open(os.path.join(ROOT, 'config.js'), encoding='utf-8').read()
            for o, n in (('enabled: false', 'enabled: true'), ("chatEndpoint: ''", "chatEndpoint: '/api/chat-ai'"), ('timeoutMs: 8000', 'timeoutMs: 45000')):
                t = t.replace(o, n)
            body = t.encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/javascript; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            return self.wfile.write(body)
        super().do_GET()

    def do_HEAD(self):
        if self.blocked():
            return self.send_error(404)
        super().do_HEAD()

    def do_POST(self):
        self.api('POST') if self.path.startswith('/api/') else self.send_error(404)

    def do_PUT(self):
        self.api('PUT') if self.path.startswith('/api/') else self.send_error(404)

    def do_DELETE(self):
        self.api('DELETE') if self.path.startswith('/api/') else self.send_error(404)

    def log_message(self, fmt, *args):  # 요청 줄만 남긴다 (본문·쿠키는 남기지 않음)
        sys.stderr.write('%s %s\n' % (self.address_string(), fmt % args))


def main():
    nums = [a for a in sys.argv[1:] if not a.startswith('--')]
    port = int(nums[0]) if nums else 8765
    srv = ThreadingHTTPServer(('127.0.0.1', port), Handler)  # 내 컴퓨터에서만 접속
    print('탐라 수사국 서버: http://127.0.0.1:%d/game.html  (끄기: Ctrl+C)' % port)
    if AI_TEST:
        print('AI 테스트 모드: 대화창 질문이 data/ai-queue/ 로 전달됩니다.')
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print('\n서버를 껐어요.')


if __name__ == '__main__':
    main()
