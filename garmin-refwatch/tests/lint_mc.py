"""
RefWatch Monkey C 정적 검사기  (실행: python3 tests/lint_mc.py)
SDK 컴파일러를 대신할 수는 없지만, 컴파일 전에 잡을 수 있는 실수를 찾는다.
  1. 괄호 {} () [] 짝
  2. 다른 파일에서 m.xxx / $.gMatch.xxx 로 부르는 멤버가 Match 클래스에 실제로 있는지
  3. 메뉴 항목 id(:symbol)와 확인창 action 이 모두 처리되는지
  4. 숫자 전용 폰트(FONT_NUMBER_*)에 숫자·콜론 외 문자가 들어가는지
  5. 같은 이름의 함수/클래스 중복 정의
  6. [컴파일러 오류 재현] Storage.getValue 결과를 'as' 확정 없이 문자열 키로 인덱싱하거나 배열 인덱스로 사용
     (실제 오류: Invalid 'String' passed as container index of type 'Number')
  7. [컴파일러 오류 재현] 메뉴 델리게이트 onSelect(item) 에서 MenuItem 에 없는 메서드 호출
     (실제 오류: Cannot find symbol ':isEnabled' on type 'MenuItem')
"""
import os
import re
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "source")


def strip_code(src):
    """문자열/주석을 제거한 코드 (줄 번호 유지)"""
    out, i, n = [], 0, len(src)
    while i < n:
        c = src[i]
        if src.startswith("//", i):
            while i < n and src[i] != "\n":
                i += 1
        elif src.startswith("/*", i):
            j = src.find("*/", i + 2)
            j = n if j < 0 else j + 2
            out.append("\n" * src.count("\n", i, j))
            i = j
        elif c == '"':
            j = i + 1
            while j < n and src[j] != '"':
                j += 2 if src[j] == "\\" else 1
            out.append('""')
            i = j + 1
        else:
            out.append(c)
            i += 1
    return "".join(out)


def main():
    files = {f: open(os.path.join(ROOT, f), encoding="utf-8").read()
             for f in sorted(os.listdir(ROOT)) if f.endswith(".mc")}
    errors, checks = [], 0

    # 1. 괄호 짝
    for f, src in files.items():
        code = strip_code(src)
        stack = []
        pairs = {")": "(", "]": "[", "}": "{"}
        line = 1
        for ch in code:
            if ch == "\n":
                line += 1
            elif ch in "([{":
                stack.append((ch, line))
            elif ch in ")]}":
                if not stack or stack[-1][0] != pairs[ch]:
                    errors.append(f"{f}:{line} 괄호 짝 오류 '{ch}'")
                    break
                stack.pop()
        if stack:
            errors.append(f"{f}:{stack[-1][1]} 닫히지 않은 '{stack[-1][0]}'")
        checks += 1

    # 2. Match 멤버 존재
    match_src = strip_code(files["Match.mc"])
    members = set(re.findall(r"\bfunction\s+(\w+)", match_src)) | set(re.findall(r"^\s*var\s+(\w+)", match_src, re.M))
    for f, src in files.items():
        code = strip_code(src)
        for mm in re.finditer(r"(?:\$\.gMatch|\bm)\.(\w+)", code):
            checks += 1
            if mm.group(1) not in members:
                ln = code.count("\n", 0, mm.start()) + 1
                errors.append(f"{f}:{ln} Match 에 없는 멤버 '{mm.group(1)}'")

    # 3. 메뉴 id / 확인창 action 처리 여부
    allcode = "\n".join(strip_code(s) for s in files.values())
    handled = set(re.findall(r"==\s*:(\w+)", allcode))
    created = set(re.findall(r"MenuItem\([^;]*?,\s*:(\w+)\s*,", allcode))
    created |= set(re.findall(r"ConfirmDelegate\(:(\w+)\)", allcode))
    for sym in sorted(created):
        checks += 1
        if sym not in handled:
            errors.append(f"메뉴/확인 id ':{sym}' 를 처리하는 코드가 없음")

    # 4. 숫자 폰트에 문자 사용
    for f, src in files.items():
        for ln, text in enumerate(src.splitlines(), 1):
            if "FONT_NUMBER_" in text and "drawText" in text:
                checks += 1
                for lit in re.findall(r'"([^"]*)"', text):
                    bad = re.sub(r"[0-9:]", "", lit)
                    if bad:
                        errors.append(f"{f}:{ln} 숫자 전용 폰트에 문자 {bad!r} 사용 (기기에서 깨질 수 있음)")

    # 5. 중복 정의 (전역 함수/클래스)
    seen = {}
    for f, src in files.items():
        code = strip_code(src)
        for name in re.findall(r"^class\s+(\w+)", code, re.M) + re.findall(r"^function\s+(\w+)", code, re.M):
            checks += 1
            if name in seen:
                errors.append(f"{f} '{name}' 중복 정의 ({seen[name]})")
            seen[name] = f

    # 6. Storage 값 타입 확정 없이 인덱싱
    for f, src in files.items():
        code = strip_code(src)
        for fm in re.finditer(r"function\s+\w+\s*\([^)]*\)[^{]*\{", code):
            # 함수 본문 추출
            i, depth = fm.end(), 1
            while depth and i < len(code):
                depth += {"{": 1, "}": -1}.get(code[i], 0)
                i += 1
            body = code[fm.end():i]
            base_line = code.count("\n", 0, fm.end()) + 1
            for vm in re.finditer(r"(?:var\s+)?(\w+)\s*=\s*Application\.Storage\.getValue\(", body):
                v = vm.group(1)
                rest = body[vm.end():]
                checks += 1
                for use in re.finditer(r"\b%s\s*\[" % v, rest):
                    ln = base_line + body.count("\n", 0, vm.end() + use.start())
                    errors.append(f"{f}:{ln} Storage 값 '{v}' 를 타입 확정(as Dictionary) 없이 인덱싱 → 컴파일 오류")
                for use in re.finditer(r"\[\s*%s\s*\]" % v, rest):
                    ln = base_line + body.count("\n", 0, vm.end() + use.start())
                    errors.append(f"{f}:{ln} Storage 값 '{v}' 를 'as Number' 없이 배열 인덱스로 사용 → 컴파일 오류")

    # 7. MenuItem 에 없는 메서드
    MENUITEM_API = {"getId", "getLabel", "getSubLabel", "getIcon", "setLabel", "setSubLabel", "setIcon", "getAlignment"}
    for f, src in files.items():
        code = strip_code(src)
        for fm in re.finditer(r"function\s+onSelect\s*\(\s*(\w+)[^)]*\)\s*\{", code):
            item = fm.group(1)
            i, depth = fm.end(), 1
            while depth and i < len(code):
                depth += {"{": 1, "}": -1}.get(code[i], 0)
                i += 1
            body = code[fm.end():i]
            for cm in re.finditer(r"(?<![\w)])%s\.(\w+)\s*\(" % item, body):
                checks += 1
                if cm.group(1) not in MENUITEM_API:
                    ln = code.count("\n", 0, fm.end() + cm.start()) + 1
                    errors.append(f"{f}:{ln} MenuItem 에 없는 '{cm.group(1)}()' 를 캐스트 없이 호출 → 컴파일 오류")

    for e in errors:
        print("ERROR", e)
    print(f"lint: 검사 {checks}건, 오류 {len(errors)}건")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
