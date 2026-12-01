/**
 * 결과 화면 페이지 넘기기 (11/29 조민석: 한 번에 다 보여 주지 말고 나눠서).
 * 화면(ResultPager.tsx)은 이 두 함수로 다음 쪽 번호와 밀어 넘기기를 정한다.
 */

/** 0 ~ count-1 사이로 */
export function clampPage(index: number, count: number): number {
  if (count <= 0) return 0;
  return Math.min(Math.max(index, 0), count - 1);
}

const SWIPE_MIN_PX = 60;

/** 손가락으로 민 거리 → 다음(1) · 이전(-1) · 아님(0). 가로로 충분히, 세로보다 확실히 밀어야 넘긴다 (스크롤과 구분) */
export function swipeStep(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? 1 : -1;
}
