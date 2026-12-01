"use client";

/**
 * '계획 바꿔 보기' 막대를 움직이면 바꾼 계획으로 결과 전체를 다시 계산한다: POST /simulate(+adjustments).
 * 막대를 끄는 동안 요청이 쏟아지지 않게 마지막으로 움직이고 DELAY_MS 뒤에 한 번 부르고, 앞 요청은 멈춘다.
 * 새 결과가 올 때까지는 앞 결과를 그대로 보여 준다 (그래프가 깜빡이지 않게). 바꾼 값이 없으면 null.
 * 지금 계획으로 되돌리면 앞 결과를 잊는다: 다음에 막대 · 배분을 바꿨을 때, 계산 중에 되돌리기 전 결과가 다시 보이지 않게.
 * 보낼 요청(빈 adjustments는 빼기)은 features/plan/plan.ts의 adjustedRequest.
 */
import { useEffect, useState } from "react";
import { simulateScenario } from "@/features/plan/action-comparison";
import { adjustedRequest } from "@/features/plan/plan";
import { api, errorMessage, isAbortError } from "@/lib/api";
import type { Adjustments, SimulateRequest, SimulationInput, YearMonth } from "@/lib/types";

export const DELAY_MS = 300;

type Calculation = Awaited<ReturnType<typeof simulateScenario>>;

export function useAdjustedResult(input: SimulationInput, adjustments: Adjustments, seed: number, scenario?: { moveMonth?: YearMonth; adjustments: Adjustments }) {
  const scope = JSON.stringify({ input, seed, scenario });
  const request = adjustedRequest(input, adjustments, seed, scenario?.adjustments);
  const key = request ? JSON.stringify(request) : null;
  const isScenario = scenario !== undefined;
  const moveMonth = scenario?.moveMonth;
  const [state, setState] = useState<{
    key: string;
    scope: string;
    displayed: { calculation: Calculation; adjustments: Adjustments } | null;
    error: string | null;
  } | null>(null);
  // 바꾼 값이 없어졌으면(되돌리기 · 막대를 처음 값으로) 화면은 지금 계획(시나리오면 그 결과)을 보여 준다 → 앞 결과를 비운다
  if (key === null && state !== null) setState(null);

  useEffect(() => {
    if (key === null) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      const body = JSON.parse(key) as SimulateRequest;
      const request = isScenario
        ? simulateScenario(body, moveMonth, abort.signal)
        : api.simulate(body, { signal: abort.signal }).then(({ data }) => ({ result: data, move: null }));
      request.then(
        (calculation) => {
          if (!abort.signal.aborted) setState({ key, scope, displayed: { calculation, adjustments: body.adjustments ?? {} }, error: null });
        },
        (error: unknown) => {
          if (!abort.signal.aborted && !isAbortError(error)) {
            setState((prev) => ({ key, scope, displayed: prev?.scope === scope ? prev.displayed : null, error: errorMessage(error) }));
          }
        },
      );
    }, DELAY_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [key, scope, isScenario, moveMonth]);

  const current = state?.scope === scope ? state : null;
  if (key === null) return { result: null, move: null, appliedAdjustments: null, loading: false, error: null };
  return {
    result: current?.displayed?.calculation.result ?? null,
    move: current?.displayed?.calculation.move ?? null,
    appliedAdjustments: current?.displayed?.adjustments ?? null,
    loading: current?.key !== key,
    error: current?.key === key ? current.error : null,
  };
}
