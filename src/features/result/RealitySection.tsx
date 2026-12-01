"use client";

/**
 * v1.8 '현실 반영' 한 줄 + 금리가 내린 미래 vs 오른 미래.
 * 계산에 쓴 금리의 기준월(한국은행 발표, 자동 갱신)을 보여 주고, 같은 2,000개 미래를 금리로 나눠 목표 달성 확률을 비교한다.
 * 차이가 2%p보다 작으면 '거의 차이 없음' (보고서 7.5 표시 원칙).
 * '지금 갱신'(데모): 서버가 한국은행에서 바로 다시 받는다 (1분에 한 번). 새 금리는 다시 계산해야 결과에 들어간다.
 */
import { useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { More } from "./ResultPager";
import type { MarketRefreshResult, RateBasis, RateScenarios, SimulateResult } from "@/lib/types";

const MEANINGFUL_PP = 2;

function monthLabel(month: string | null | undefined): string | null {
  if (!month) return null;
  const [y, m] = month.split("-");
  return `${y}년 ${Number(m)}월`;
}

export function basisLine(basis: RateBasis | undefined): string | null {
  if (!basis) return null;
  const month = monthLabel(basis.rateMonth);
  const where = basis.source === "ECOS" ? "한국은행 발표, 매일 자동 갱신" : "서버 기본값";
  const rates = basis.depositRate != null ? `예금 ${basis.depositRate.toFixed(2)}% · 기준금리 ${basis.baseRate?.toFixed(2)}%` : `적금 ${basis.generalRate.toFixed(2)}%`;
  return `${month ? `${month} 금리` : "금리"}(${rates}, ${where})에서 출발해 10년 동안 금통위 결정에 따라 오르내려요`;
}

/** 제목 밑 짧은 한 줄: 어느 달 금리로 계산했는지 */
export function basisShort(basis: RateBasis | undefined): string | null {
  if (!basis) return null;
  const month = monthLabel(basis.rateMonth);
  return basis.source === "ECOS" ? `${month ?? "최신"} 한국은행 금리로 계산` : "서버 기본 금리로 계산";
}

export function scenarioText(s: RateScenarios): string {
  const d = s.differencePp;
  if (Math.abs(d) < MEANINGFUL_PP) return "금리가 오르든 내리든 목표 달성 가능성 차이는 2%p보다 작아요. 금리보다 저축액·지출이 더 중요해요.";
  return d > 0
    ? `금리가 오른 미래에서 목표 달성 가능성이 ${d.toFixed(1)}%p 더 높아요.`
    : `금리가 오른 미래에서 목표 달성 가능성이 ${Math.abs(d).toFixed(1)}%p 더 낮아요.`;
}

export function RealitySection({ result, onRecompute }: { result: SimulateResult; onRecompute?: () => void }) {
  const line = basisLine(result.basis);
  const s = result.rateScenarios;
  if (!line && !s) return null;
  return (
    <section aria-labelledby="reality-title" className="rounded-xl border border-line bg-surface px-5 py-4">
      <h2 id="reality-title" className="text-base font-bold">금리가 바뀌면?</h2>
      {result.basis && <p className="mt-1 text-sm text-ink-soft">{basisShort(result.basis)}</p>}
      <RefreshRow onRecompute={onRecompute} />
      {s && (
        <>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <ScenarioTile label="금리가 내린 미래" scenario={s.low} />
            <ScenarioTile label="금리가 오른 미래" scenario={s.high} />
          </div>
          <p className="mt-2 text-sm">{scenarioText(s)}</p>
        </>
      )}
      <More label="어떻게 계산했나요?">
        {line && <p>{line}</p>}
        {s && (
          <p>
            계산한 미래를 목표 시점까지의 평균 예금 금리로 줄 세워, 금리가 가장 낮았던 {s.low.paths.toLocaleString("ko-KR")}개와 가장 높았던 {s.high.paths.toLocaleString("ko-KR")}개(각각 3분의 1)를 비교했어요.
          </p>
        )}
      </More>
    </section>
  );
}

function ScenarioTile({ label, scenario }: { label: string; scenario: RateScenarios["low"] }) {
  return (
    <div className="rounded-lg border border-line px-4 py-3">
      <p className="text-xs text-muted">
        {label} <span className="whitespace-nowrap">(평균 연 {scenario.averageRate.toFixed(1)}%)</span>
      </p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{Math.round(scenario.probability)}%</p>
      <p className="text-xs text-muted">목표 달성 가능성</p>
    </div>
  );
}

/** '지금 갱신' → 서버 응답 한 줄 → 새로 받았으면 '새 금리로 다시 계산' (같은 입력으로 결과만 다시 받아 지금 쪽에 남음. onRecompute가 없으면 페이지를 다시 불러옴) */
function RefreshRow({ onRecompute }: { onRecompute?: () => void }) {
  const [state, setState] = useState<{ busy: boolean; result: MarketRefreshResult | null; error: string | null }>({ busy: false, result: null, error: null });
  const refresh = () => {
    setState({ busy: true, result: null, error: null });
    setState({ busy: true, result: null, error: null });
    api.marketRefresh().then(
      ({ data }) => setState({ busy: false, result: data, error: null }),
      (error: unknown) => setState({ busy: false, result: null, error: errorMessage(error) }),
      ({ data }) => setState({ busy: false, result: data, error: null }),
      (error: unknown) => setState({ busy: false, result: null, error: errorMessage(error) }),
    );
  };
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
      <button
        type="button"
        onClick={refresh}
        disabled={state.busy}
        className="rounded-md border border-line-strong px-3 py-1.5 font-semibold hover:bg-canvas disabled:opacity-50"
      >
        {state.busy ? "한국은행에서 받는 중…" : "지금 갱신"}
      </button>
      {state.result?.refreshed && (
        <button
          type="button"
          onClick={() => (onRecompute ? onRecompute() : window.location.reload())}
          className="rounded-md border border-line-strong px-3 py-1.5 font-semibold hover:bg-canvas"
        >
          새 금리로 다시 계산
        </button>
      )}
      {state.result && (
        <span role="status" className="text-muted">
          {state.result.message}
        </span>
      )}
      {state.error && (
        <span role="status" className="text-danger">
          {state.error}
          {state.error}
        </span>
      )}
    </div>
  );
}
