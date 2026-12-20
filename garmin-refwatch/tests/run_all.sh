#!/bin/sh
# 코드 수정 후 매번 실행: 정적 검사 → 실제 소스 실행 테스트 → (옵션) 뮤테이션 테스트
cd "$(dirname "$0")/.." || exit 1
python3 tests/lint_mc.py || exit 1
python3 -m pytest tests -q -p no:cacheprovider --ignore=tests/mutate.py || exit 1
if [ "$1" = "--mutation" ]; then python3 tests/mutate.py; fi
