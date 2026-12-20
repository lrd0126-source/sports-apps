"""
테스트 실행기(mcrt) 자체 검증: 가민 VM 규칙을 제대로 흉내 내지 못하면 다른 테스트가 전부 거짓 PASS 가 됨.
"""
import pytest
from mcrt.runtime import (i32, _add, _sub, _mul, _div, _mod, _cond, _idx, _call, _eq, MCFatal, MCException, Sym)
from mcrt.transpile import transpile


def run(src, fn, *args):
    from mcrt.runtime import build_stubs, Device, UI
    import mcrt.runtime as R
    G, _ = build_stubs(Device(), UI())
    env = {"G": G, "_base": lambda n: R.MCBase, "Sym": Sym, "MCException": MCException}
    for n in dir(R):
        if n.startswith("_") and not n.startswith("__"):
            env[n] = getattr(R, n)
    exec(transpile([("t.mc", src)]), env)
    return G[fn](*args)


def test_int32_overflow_wraps():
    assert _add(2**31 - 1, 1) == -2**31
    assert _mul(4_294_968, 1000) == 704
    assert _sub(-2**31, 1) == 2**31 - 1


def test_integer_division_truncates_toward_zero():
    assert _div(-7, 2) == -3 and _div(7, 2) == 3 and _mod(-7, 2) == -1


def test_fatal_errors_are_not_catchable():
    src = "function f() { try { var a = null; return a + 1; } catch (e) { return 99; } }"
    with pytest.raises(MCFatal):
        run(src, "f")


def test_array_out_of_bounds_is_fatal():
    with pytest.raises(MCFatal):
        _idx([1, 2], 2)


def test_null_method_call_is_fatal():
    with pytest.raises(MCFatal):
        _call(None, "size", [])


def test_non_boolean_condition_is_fatal():
    with pytest.raises(MCFatal):
        _cond(1)


def test_string_concat_and_number_plus_string():
    assert _add("a", 1) == "a1"
    with pytest.raises(MCFatal):
        _add(1, "a")


def test_symbol_vs_string_not_equal():
    assert not _eq(Sym("x"), "x")


def test_control_flow_translation():
    src = """
    function f(n) {
        var s = 0;
        for (var i = 0; i < n; i++) {
            if (i % 2 == 0) { s += i; } else if (i == 3) { s -= 1; } else { s = s; }
        }
        return (s > 5) ? s : -s;
    }"""
    assert run(src, "f", 6) == -5 and run(src, "f", 7) == 11 and run(src, "f", 0) == 0


def test_unsupported_syntax_is_rejected_not_ignored():
    with pytest.raises(SyntaxError):
        transpile([("t.mc", "function f() { switch (1) { } }")])
