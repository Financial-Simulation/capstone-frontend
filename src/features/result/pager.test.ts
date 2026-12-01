import { describe, expect, it } from "vitest";
import { clampPage, swipeStep } from "./pager";

describe("결과 페이지 넘기기", () => {
  it("쪽 번호는 처음과 끝을 넘지 않는다", () => {
    expect(clampPage(-1, 6)).toBe(0);
    expect(clampPage(3, 6)).toBe(3);
    expect(clampPage(6, 6)).toBe(5);
    expect(clampPage(2, 0)).toBe(0);
  });

  it("왼쪽으로 밀면 다음, 오른쪽으로 밀면 이전, 짧거나 세로로 밀면 그대로", () => {
    expect(swipeStep(-80, 10)).toBe(1);
    expect(swipeStep(80, 10)).toBe(-1);
    expect(swipeStep(-40, 0)).toBe(0);
    expect(swipeStep(-80, 70)).toBe(0);
  });
});
