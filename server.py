#!/usr/bin/env python3
"""탐라 수사국 테스트 서버: 게임 파일 보내 주기 (파이썬 표준 라이브러리만 사용)

실행:  python server.py          → http://127.0.0.1:8765/game.html
       python server.py 9000     → 포트 바꾸기
가입·로그인·기록 저장은 Supabase 가 맡는다. (supa.js, supabase/schema.sql)
"""
import json, os, secrets, sys, tempfile, time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(ROOT, 'data')
MAX_BODY = 64 * 1024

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


# ---------------------------------------------------------------- 입력 오류
class Bad(Exception):
    def __init__(self, code, msg, status=400):
        self.code, self.msg, self.status = code, msg, status


# ---------------------------------------------------------------- 서버
class Handler(SimpleHTTPRequestHandler):
    server_version = 'TamraServer'

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    # ---- 공통 응답
    def send_json(self, status, obj):
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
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
        if path == '/api/chat-ai' and method == 'POST' and AI_TEST:
            return self.chat_ai()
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

    def log_message(self, fmt, *args):  # 요청 줄만 남긴다 (본문은 남기지 않음)
        sys.stderr.write('%s %s\n' % (self.address_string(), fmt % args))


def main():
    nums = [a for a in sys.argv[1:] if not a.startswith('--')]
    port = int(nums[0] if nums else os.environ.get('PORT', 8765))  # PORT: 미리보기 도구가 정해 주는 포트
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
