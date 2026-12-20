"""
Monkey C(이 프로젝트에서 쓰는 문법 범위) → Python 트랜스파일러.
목적: 손으로 옮긴 모델이 아니라 source/*.mc 를 그대로 실행해서 테스트하기 위함.
지원하지 않는 문법을 만나면 조용히 넘어가지 않고 SyntaxError 로 멈춘다.
"""
import re

TOKEN_RE = re.compile(r"""
 (?P<ws>\s+)
|(?P<com>//[^\n]*|/\*.*?\*/)
|(?P<num>0x[0-9A-Fa-f]+|\d+\.\d+|\d+)
|(?P<str>"(?:\\.|[^"\\])*")
|(?P<sym>:[A-Za-z_]\w*)
|(?P<id>[A-Za-z_$]\w*)
|(?P<op>=>|==|!=|<=|>=|&&|\|\||\+\+|--|\+=|-=|\*=|/=|[{}()\[\];,.?:<>=+\-*/%!|&])
""", re.S | re.X)

KEYWORDS = {"import", "using", "class", "extends", "function", "var", "const", "if", "else", "for",
            "while", "return", "try", "catch", "new", "true", "false", "null", "instanceof", "has",
            "as", "enum", "module", "throw", "break", "continue", "do", "switch", "static", "hidden"}


class Tok:
    __slots__ = ("kind", "val", "line")

    def __init__(self, kind, val, line):
        self.kind, self.val, self.line = kind, val, line

    def __repr__(self):
        return f"{self.kind}:{self.val}@{self.line}"


def tokenize(src, fname):
    toks, pos, line = [], 0, 1
    while pos < len(src):
        m = TOKEN_RE.match(src, pos)
        if not m:
            raise SyntaxError(f"{fname}:{line} 알 수 없는 문자 {src[pos]!r}")
        kind = m.lastgroup
        val = m.group(kind)
        if kind not in ("ws", "com"):
            if kind == "id" and val in KEYWORDS:
                kind = "kw"
            toks.append(Tok(kind, val, line))
        line += val.count("\n")
        pos = m.end()
    toks.append(Tok("eof", None, line))
    return toks


class Parser:
    def __init__(self, toks, fname):
        self.t, self.i, self.f = toks, 0, fname

    # --- 기본 ---
    def peek(self, k=0):
        return self.t[self.i + k]

    def err(self, msg):
        tk = self.peek()
        raise SyntaxError(f"{self.f}:{tk.line} {msg} (토큰 {tk.val!r})")

    def at(self, val, k=0):
        tk = self.peek(k)
        return tk.val == val and tk.kind in ("op", "kw")

    def eat(self, val):
        if not self.at(val):
            self.err(f"'{val}' 가 필요")
        self.i += 1

    def opt(self, val):
        if self.at(val):
            self.i += 1
            return True
        return False

    def ident(self):
        tk = self.peek()
        if tk.kind != "id":
            self.err("식별자가 필요")
        self.i += 1
        return tk.val

    def skip_type(self, stops):
        depth = 0
        while True:
            tk = self.peek()
            if tk.kind == "eof":
                self.err("타입 끝을 찾지 못함")
            if depth == 0 and tk.val in stops and tk.kind == "op":
                return
            if tk.val in ("(", "[", "<", "{") and tk.kind == "op":
                depth += 1
            elif tk.val in (")", "]", ">", "}") and tk.kind == "op":
                depth -= 1
            self.i += 1

    # --- 최상위 ---
    def program(self):
        items = []
        while self.peek().kind != "eof":
            items.append(self.top())
        return items

    def top(self):
        if self.at("import") or self.at("using"):
            while not self.at(";"):
                self.i += 1
            self.eat(";")
            return ("import",)
        if self.at("const") or self.at("var"):
            kind = self.peek().val
            self.i += 1
            name = self.ident()
            if self.opt("as"):
                self.skip_type({"=", ";"})
            e = ("null",)
            if self.opt("="):
                e = self.expr()
            self.eat(";")
            return ("gvar", name, e)
        if self.at("function"):
            return self.func()
        if self.at("class"):
            return self.cls()
        self.err("최상위에서 지원하지 않는 문법")

    def func(self):
        self.eat("function")
        name = self.ident()
        self.eat("(")
        params = []
        while not self.at(")"):
            params.append(self.ident())
            if self.opt("as"):
                self.skip_type({",", ")"})
            if not self.opt(","):
                break
        self.eat(")")
        if self.opt("as"):
            self.skip_type({"{"})
        return ("func", name, params, self.block())

    def cls(self):
        self.eat("class")
        name = self.ident()
        base = None
        if self.opt("extends"):
            parts = [self.ident()]
            while self.opt("."):
                parts.append(self.ident())
            base = ".".join(parts)
        self.eat("{")
        members = []
        while not self.at("}"):
            while self.at("hidden") or self.at("static"):
                self.i += 1
            if self.at("var") or self.at("const"):
                self.i += 1
                fname = self.ident()
                if self.opt("as"):
                    self.skip_type({"=", ";"})
                e = ("null",)
                if self.opt("="):
                    e = self.expr()
                self.eat(";")
                members.append(("field", fname, e))
            elif self.at("function"):
                members.append(self.func())
            else:
                self.err("클래스 안에서 지원하지 않는 문법")
        self.eat("}")
        return ("class", name, base, members)

    # --- 문장 ---
    def block(self):
        self.eat("{")
        body = []
        while not self.at("}"):
            body.append(self.stmt())
        self.eat("}")
        return ("block", body)

    def stmt(self):
        if self.at("{"):
            return self.block()
        if self.at("var"):
            self.i += 1
            decls = []
            while True:
                n = self.ident()
                if self.opt("as"):
                    self.skip_type({"=", ";", ","})
                e = None
                if self.opt("="):
                    e = self.expr()
                decls.append((n, e))
                if not self.opt(","):
                    break
            self.eat(";")
            return ("var", decls)
        if self.at("if"):
            self.i += 1
            self.eat("(")
            c = self.expr()
            self.eat(")")
            th = self.stmt()
            el = None
            if self.opt("else"):
                el = self.stmt()
            return ("if", c, th, el)
        if self.at("for"):
            self.i += 1
            self.eat("(")
            init = None if self.at(";") else self.simple_stmt(allow_var=True)
            self.eat(";")
            cond = ("bool", True) if self.at(";") else self.expr()
            self.eat(";")
            upd = None if self.at(")") else self.simple_stmt()
            self.eat(")")
            return ("for", init, cond, upd, self.stmt())
        if self.at("while"):
            self.i += 1
            self.eat("(")
            c = self.expr()
            self.eat(")")
            return ("for", None, c, None, self.stmt())
        if self.at("return"):
            self.i += 1
            e = None if self.at(";") else self.expr()
            self.eat(";")
            return ("return", e)
        if self.at("break"):
            self.i += 1
            self.eat(";")
            return ("break",)
        if self.at("try"):
            self.i += 1
            body = self.block()
            self.eat("catch")
            self.eat("(")
            en = self.ident()
            if self.opt("instanceof"):
                self.skip_type({")"})
            self.eat(")")
            return ("try", body, en, self.block())
        if self.at("throw") or self.at("switch") or self.at("do"):
            self.err("지원하지 않는 문장")
        s = self.simple_stmt()
        self.eat(";")
        return s

    def simple_stmt(self, allow_var=False):
        if allow_var and self.at("var"):
            self.i += 1
            n = self.ident()
            self.eat("=")
            return ("var", [(n, self.expr())])
        target = self.expr()
        for op in ("=", "+=", "-=", "*=", "/="):
            if self.opt(op):
                return ("assign", target, op, self.expr())
        if self.opt("++"):
            return ("assign", target, "+=", ("num", 1))
        if self.opt("--"):
            return ("assign", target, "-=", ("num", 1))
        return ("expr", target)

    # --- 식 (우선순위 낮은 것부터) ---
    def expr(self):
        c = self.or_()
        if self.opt("?"):
            a = self.expr()
            self.eat(":")
            b = self.expr()
            return ("tern", c, a, b)
        return c

    def or_(self):
        a = self.and_()
        while self.opt("||"):
            a = ("or", a, self.and_())
        return a

    def and_(self):
        a = self.bor()
        while self.opt("&&"):
            a = ("and", a, self.bor())
        return a

    def bor(self):
        a = self.band()
        while self.at("|") and not self.at("||"):
            self.i += 1
            a = ("bin", "|", a, self.band())
        return a

    def band(self):
        a = self.eq()
        while self.at("&") and not self.at("&&"):
            self.i += 1
            a = ("bin", "&", a, self.eq())
        return a

    def eq(self):
        a = self.rel()
        while self.at("==") or self.at("!="):
            op = self.peek().val
            self.i += 1
            a = ("bin", op, a, self.rel())
        return a

    def rel(self):
        a = self.add()
        while True:
            if self.at("<") or self.at(">") or self.at("<=") or self.at(">="):
                op = self.peek().val
                self.i += 1
                a = ("bin", op, a, self.add())
            elif self.opt("instanceof"):
                parts = [self.ident()]
                while self.opt("."):
                    parts.append(self.ident())
                a = ("instanceof", a, parts[-1])
            elif self.opt("has"):
                tk = self.peek()
                if tk.kind != "sym":
                    self.err("has 뒤에는 심볼이 필요")
                self.i += 1
                a = ("has", a, tk.val[1:])
            else:
                return a

    def add(self):
        a = self.mul()
        while self.at("+") or self.at("-"):
            op = self.peek().val
            self.i += 1
            a = ("bin", op, a, self.mul())
        return a

    def mul(self):
        a = self.unary()
        while self.at("*") or self.at("/") or self.at("%"):
            op = self.peek().val
            self.i += 1
            a = ("bin", op, a, self.unary())
        return a

    def unary(self):
        if self.opt("!"):
            return ("not", self.unary())
        if self.opt("-"):
            return ("neg", self.unary())
        e = self.postfix()
        if self.opt("as"):          # 타입 캐스트: 실행 시에는 값 그대로
            self.skip_type({";", ")", ",", "]", "?", ":"})
        return e

    def postfix(self):
        e = self.primary()
        while True:
            if self.opt("."):
                e = ("member", e, self.ident())
            elif self.opt("("):
                args = []
                while not self.at(")"):
                    args.append(self.expr())
                    if not self.opt(","):
                        break
                self.eat(")")
                e = ("call", e, args)
            elif self.opt("["):
                k = self.expr()
                self.eat("]")
                e = ("index", e, k)
            else:
                return e

    def primary(self):
        tk = self.peek()
        if tk.kind == "num":
            self.i += 1
            v = tk.val
            return ("num", int(v, 16) if v.startswith("0x") else (float(v) if "." in v else int(v)))
        if tk.kind == "str":
            self.i += 1
            return ("str", bytes(tk.val[1:-1], "utf-8").decode("unicode_escape").encode("latin-1").decode("utf-8"))
        if tk.kind == "sym":
            self.i += 1
            return ("sym", tk.val[1:])
        if tk.kind == "kw":
            if tk.val in ("true", "false"):
                self.i += 1
                return ("bool", tk.val == "true")
            if tk.val == "null":
                self.i += 1
                return ("null",)
            if tk.val == "new":
                self.i += 1
                callee = ("name", self.ident())
                while self.opt("."):
                    callee = ("member", callee, self.ident())
                self.eat("(")
                args = []
                while not self.at(")"):
                    args.append(self.expr())
                    if not self.opt(","):
                        break
                self.eat(")")
                return ("new", callee, args)
        if tk.kind == "id":
            self.i += 1
            if tk.val == "$":
                self.eat(".")
                return ("global", self.ident())
            return ("name", tk.val)
        if self.opt("("):
            e = self.expr()
            self.eat(")")
            return e
        if self.opt("["):
            items = []
            while not self.at("]"):
                items.append(self.expr())
                if not self.opt(","):
                    break
            self.eat("]")
            return ("array", items)
        if self.opt("{"):
            pairs = []
            while not self.at("}"):
                k = self.expr()
                self.eat("=>")
                pairs.append((k, self.expr()))
                if not self.opt(","):
                    break
            self.eat("}")
            return ("dict", pairs)
        self.err("식을 해석할 수 없음")


BINOPS = {"+": "_add", "-": "_sub", "*": "_mul", "/": "_div", "%": "_mod", "|": "_bor", "&": "_band",
          "==": "_eq", "!=": "_ne", "<": "_lt", ">": "_gt", "<=": "_le", ">=": "_ge"}


class Emitter:
    def __init__(self):
        self.out = []
        self.cls_members = None
        self.cls_base = None
        self.locals = None
        self.tmp = 0

    def w(self, ind, s):
        self.out.append("    " * ind + s)

    # 이름 해석: 지역 → 클래스 멤버 → 전역(G)
    def name(self, n):
        if self.locals is not None and n in self.locals:
            return "L_" + n
        if self.cls_members is not None and n in self.cls_members:
            return "self." + n
        return f"G[{n!r}]"

    def ex(self, e):
        k = e[0]
        if k == "num":
            return repr(e[1])
        if k == "str":
            return repr(e[1])
        if k == "sym":
            return f"Sym({e[1]!r})"
        if k == "bool":
            return repr(e[1])
        if k == "null":
            return "None"
        if k == "name":
            return self.name(e[1])
        if k == "global":
            return f"G[{e[1]!r}]"
        if k == "member":
            return f"_get({self.ex(e[1])}, {e[2]!r})"
        if k == "index":
            return f"_idx({self.ex(e[1])}, {self.ex(e[2])})"
        if k == "call":
            callee, args = e[1], e[2]
            a = ", ".join(self.ex(x) for x in args)
            if callee[0] == "name":
                n = callee[1]
                if n == "method" and not (self.locals and n in self.locals) and not (self.cls_members and n in self.cls_members):
                    return f"_method(self, {a})"
                return f"_callf({self.name(n)}, [{a}])"
            if callee[0] == "member":
                obj = callee[1]
                if (obj[0] == "name" and callee[2] == "initialize" and self.cls_base
                        and obj[1] == self.cls_base.split(".")[-1]):
                    return "None"  # 부모 클래스 initialize
                return f"_call({self.ex(obj)}, {callee[2]!r}, [{a}])"
            return f"_callf({self.ex(callee)}, [{a}])"
        if k == "new":
            return f"_new({self.ex(e[1])}, [{', '.join(self.ex(x) for x in e[2])}])"
        if k == "array":
            return "[" + ", ".join(self.ex(x) for x in e[1]) + "]"
        if k == "dict":
            return "_dict([" + ", ".join(f"({self.ex(a)}, {self.ex(b)})" for a, b in e[1]) + "])"
        if k == "not":
            return f"(not _bool({self.ex(e[1])}))"
        if k == "neg":
            return f"_neg({self.ex(e[1])})"
        if k == "bin":
            return f"{BINOPS[e[1]]}({self.ex(e[2])}, {self.ex(e[3])})"
        if k == "and":
            return f"(_bool({self.ex(e[1])}) and _bool({self.ex(e[2])}))"
        if k == "or":
            return f"(_bool({self.ex(e[1])}) or _bool({self.ex(e[2])}))"
        if k == "tern":
            return f"({self.ex(e[2])} if _cond({self.ex(e[1])}) else {self.ex(e[3])})"
        if k == "instanceof":
            return f"_instanceof({self.ex(e[1])}, {e[2]!r})"
        if k == "has":
            return f"_has({self.ex(e[1])}, {e[2]!r})"
        raise SyntaxError(f"식 종류 {k}")

    def assign(self, ind, target, op, val):
        v = self.ex(val)
        if op != "=":
            v = f"{BINOPS[op[0]]}({self.ex(target)}, {v})"
        t = target[0]
        if t == "name":
            self.w(ind, f"{self.name(target[1])} = {v}")
        elif t == "global":
            self.w(ind, f"G[{target[1]!r}] = {v}")
        elif t == "index":
            self.w(ind, f"_setidx({self.ex(target[1])}, {self.ex(target[2])}, {v})")
        elif t == "member":
            self.w(ind, f"_set({self.ex(target[1])}, {target[2]!r}, {v})")
        else:
            raise SyntaxError("대입할 수 없는 대상")

    def st(self, ind, s):
        k = s[0]
        if k == "block":
            if not s[1]:
                self.w(ind, "pass")
            for x in s[1]:
                self.st(ind, x)
        elif k == "var":
            for n, e in s[1]:
                self.locals.add(n)
                self.w(ind, f"L_{n} = {self.ex(e) if e else 'None'}")
        elif k == "expr":
            self.w(ind, self.ex(s[1]))
        elif k == "assign":
            self.assign(ind, s[1], s[2], s[3])
        elif k == "if":
            self.w(ind, f"if _cond({self.ex(s[1])}):")
            self.st(ind + 1, s[2])
            if s[3] is not None:
                self.w(ind, "else:")
                self.st(ind + 1, s[3])
        elif k == "for":
            if s[1]:
                self.st(ind, s[1])
            self.w(ind, f"while _cond({self.ex(s[2])}):")
            self.st(ind + 1, s[4])
            if s[3]:
                self.st(ind + 1, s[3])
        elif k == "return":
            self.w(ind, "return" + (" " + self.ex(s[1]) if s[1] else " None"))
        elif k == "break":
            self.w(ind, "break")
        elif k == "try":
            self.w(ind, "try:")
            self.st(ind + 1, s[1])
            self.locals.add(s[2])
            self.w(ind, f"except MCException as L_{s[2]}:")
            self.st(ind + 1, s[3])
        else:
            raise SyntaxError(f"문장 종류 {k}")

    def func(self, ind, f, method):
        _, name, params, body = f
        self.locals = set(params)
        args = (["self"] if method else []) + ["L_" + p for p in params]
        pyname = name if method else f"F_{name}"
        self.w(ind, f"def {pyname}({', '.join(args)}):")
        self.st(ind + 1, body)
        self.w(ind + 1, "return None")
        self.locals = None
        return pyname

    def program(self, items):
        for it in items:
            if it[0] == "gvar":
                self.w(0, f"G[{it[1]!r}] = {self.ex(it[2])}")
            elif it[0] == "func":
                py = self.func(0, it, False)
                self.w(0, f"G[{it[1]!r}] = {py}")
            elif it[0] == "class":
                _, name, base, members = it
                self.cls_members = {m[1] for m in members}
                self.cls_base = base
                self.w(0, f"class C_{name}(_base({base!r})):")
                self.w(1, "def _init_fields(self):")
                fields = [m for m in members if m[0] == "field"]
                if not fields:
                    self.w(2, "pass")
                for m in fields:
                    self.w(2, f"self.{m[1]} = {self.ex(m[2])}")
                for m in members:
                    if m[0] == "func":
                        self.func(1, m, True)
                self.w(0, f"C_{name}._mc_name = {name!r}")
                self.w(0, f"G[{name!r}] = C_{name}")
                self.cls_members = None
                self.cls_base = None
        return "\n".join(self.out) + "\n"


def transpile(files):
    """files: [(파일명, 소스)] → 파이썬 코드"""
    em = Emitter()
    for fname, src in files:
        em.w(0, f"# ---- {fname} ----")
        items = Parser(tokenize(src, fname), fname).program()
        em.program(items)
    return "\n".join(em.out) + "\n"
