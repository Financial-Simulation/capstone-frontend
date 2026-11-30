"use client";

/**
 * 결과 화면을 쪽으로 나눠 한 쪽씩 보여 준다 (11/29 조민석).
 * 위: 쪽 이름 (눌러서 바로 가기) · 가운데: 지금 쪽만 보인다 · 아래: 이전 / 점 / 다음.
 * 키보드 ← →, 휴대폰은 가로로 밀어서 넘긴다 (입력 칸 · 막대 · 그래프 위에서는 넘기지 않음. 그래프가 먼저 쓴 ← →도 넘기지 않음).
 * 다른 쪽은 <Activity hidden>으로 숨기기만 해서, 갔다 와도 펼친 칸 · 비교 표 · 시나리오 체크가 그대로 남는다 (리뷰 #11).
 */
import { Activity, useEffect, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { clampPage, swipeStep } from "./pager";

export type ResultPage = { key: string; title: string; content: ReactNode };

/** 밀어 넘기기를 하지 않는 자리: 입력 칸 · 버튼 · 그래프 · 가로로 움직이는 부품 */
const NO_SWIPE = "input, textarea, select, button, svg, canvas, [data-no-swipe]";

/**
 * page · onPage를 주면 지금 쪽(key)을 바깥이 들고 있다: 쪽 밖에서 다른 쪽으로 보낼 때('이 배분으로 보기' → 바꿔 보기),
 * 결과를 다시 계산해도 같은 쪽에 남을 때('새 금리로 다시 계산'). 안 주면 안에서 들고 있다. 없는 key면 첫 쪽.
 */
export function ResultPager({ pages, page: outer, onPage }: { pages: ResultPage[]; page?: string; onPage?: (key: string) => void }) {
  const [inner, setInner] = useState<string | undefined>(undefined);
  const key = outer ?? inner;
  const current = clampPage(Math.max(0, pages.findIndex((p) => p.key === key)), pages.length);
  const pagesRef = useRef(pages);
  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);
  const setIndex = (i: number) => {
    const next = pagesRef.current[clampPage(i, pagesRef.current.length)]?.key;
    if (next !== undefined) (onPage ?? setInner)(next);
  };
  const setIndexRef = useRef(setIndex);
  useEffect(() => {
    setIndexRef.current = setIndex;
  });
  const currentRef = useRef(current);
  useEffect(() => {
    currentRef.current = current;
  }, [current]);
  const top = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const shownBefore = useRef(current);

  const go = (next: number) => {
    const page = clampPage(next, pages.length);
    if (page !== current) setIndex(page);
  };

  // 쪽을 바꾸면 쪽 이름 줄이 보이게 올리고, 좁은 화면에서는 지금 쪽 이름이 보이게 옆으로 민다 (처음 그릴 때는 그대로)
  useEffect(() => {
    if (shownBefore.current === current) return;
    shownBefore.current = current;
    const nav = tabs.current;
    const chip = nav?.querySelector<HTMLElement>("[aria-current]");
    if (nav && chip) nav.scrollLeft = Math.max(0, chip.offsetLeft - (nav.clientWidth - chip.offsetWidth) / 2);
    const el = top.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start" });
  }, [current]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // 그래프(BandChart)가 ← →로 달을 옮기면 preventDefault 한다 → 그 키로는 쪽을 넘기지 않는다
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (step === 0) return;
      setIndexRef.current(currentRef.current + step);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    touch.current = (e.target as HTMLElement).closest(NO_SWIPE) || !t ? null : { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: TouchEvent) => {
    const start = touch.current;
    const t = e.changedTouches[0];
    touch.current = null;
    if (!start || !t) return;
    const step = swipeStep(t.clientX - start.x, t.clientY - start.y);
    if (step !== 0) go(current + step);
  };

  const shown = pages[current];
  if (!shown) return null;
  const last = current === pages.length - 1;

  return (
    <div ref={top} className="scroll-mt-4">
      <nav ref={tabs} aria-label="결과 쪽" className="relative -mx-1 overflow-x-auto px-1 pb-1">
        <ol className="flex min-w-max gap-1.5">
          {pages.map((p, i) => (
            <li key={p.key}>
              <button
                type="button"
                aria-current={i === current ? "step" : undefined}
                onClick={() => go(i)}
                className={`h-8 rounded-full px-3 text-sm font-semibold ${
                  i === current ? "bg-ink text-white" : "bg-surface text-ink-soft ring-1 ring-line hover:bg-canvas"
                }`}
              >
                <span className="tabular-nums">{i + 1}</span> {p.title}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <div className="mt-4" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} aria-live="polite">
        <h2 className="sr-only">
          {current + 1}/{pages.length} {shown.title}
        </h2>
        {pages.map((p, i) => (
          <Activity key={p.key} mode={i === current ? "visible" : "hidden"}>
            <div className="space-y-5">{p.content}</div>
          </Activity>
        ))}
      </div>

      <div className="mt-5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => go(current - 1)}
          disabled={current === 0}
          className="inline-flex h-11 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-ink-soft hover:bg-canvas disabled:invisible"
        >
          <Icon name="chevron" className="size-4 rotate-180" />
          이전
        </button>
        <ol className="flex gap-1.5" aria-hidden>
          {pages.map((p, i) => (
            <li key={p.key} className={`size-2 rounded-full ${i === current ? "bg-primary" : "bg-line-strong"}`} />
          ))}
        </ol>
        <button
          type="button"
          onClick={() => go(last ? 0 : current + 1)}
          className="inline-flex h-11 items-center gap-1 rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-strong"
        >
          {last ? "처음으로" : `다음: ${pages[current + 1]?.title}`}
          {!last && <Icon name="chevron" className="size-4" />}
        </button>
      </div>
    </div>
  );
}

/** 긴 설명을 숨겨 두는 '자세히' (눌러야 펼침) */
export function More({ children, label = "자세히" }: { children: ReactNode; label?: string }) {
  return (
    <details className="group mt-2">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-sm font-semibold text-ink-soft hover:text-ink">
        {label}
        <Icon name="chevron" className="size-3.5 rotate-90 transition-transform group-open:-rotate-90" />
      </summary>
      <div className="mt-2 space-y-1 text-sm text-ink-soft">{children}</div>
    </details>
  );
}
