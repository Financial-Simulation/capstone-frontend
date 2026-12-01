"use client";

/**
 * 결과 본문 (04 결과 · 04-E 예시 결과가 같이 쓴다). 서버 응답을 보여 주기만 하고, 블록 배치와 막대 값 · 혜택 질문 답만 여기서 갖는다.
 *
 * 배치 (11/29 조민석: 한 번에 다 보여 주지 말고 쪽으로 나눠서, ResultPager):
 *  1 결론(SimpleHero) · 2 모일 돈(ChartPanel) · 3 조심할 점(CautionStrip) · 4 금리(RealitySection, v1.8)
 *  · 5 바꿔 보기(PlanSection) · 6 상품 나누기(AllocationSection) · 7 혜택(BenefitsSection + 숫자 더 보기)
 *  예시(04-E)는 5·6 없이 5쪽.
 * 막대 · 시나리오 · 배분을 바꾸면 바꾼 계획으로 다시 계산해(use-adjusted.ts) 모든 쪽(결론 · 그래프 · 조심할 점 · 금리 · 혜택)이 바뀐다.
 * 결론에 '바꾼 계획 · 지금 계획은 X%', 그래프에 지금 계획 회색 점선. 5쪽에는 '조심할 점'도 같이 둬서 쪽을 넘기지 않고 바뀌는 걸 본다 (리뷰 #11).
 * 금리 쪽은 서버가 basis · rateScenarios를 줄 때만 (v1.7 서버면 빈 쪽이 되지 않게).
 * 자세한 숫자(1·3·5·10년 표 · 위험 · 세금 카드 · 적금 깬 이유 · 바꿔 본 것 전체와 70% 역산 · 가능성 범위 · 입력값과 가정)는 '숫자 더 보기'와 리포트(/report)에.
 * v1.7 블록(가능성 범위 · 세금 · 상품별로 나눠 보기 · 계획 바꿔 보기)은 내 계획에만 붙인다 (04-E 예시는 example, 명세서 v1.7 9.1).
 * 받을 수 있는 혜택은 예시에도 보여 준다 (질문 칸 없이, 예시에 들어 있는 답으로. 11/18 S4 '혼자 월세' 예시로 청년월세 지원을 보여 주려고).
 */
import { useEffect, useState } from "react";
import { Button } from "@/components/ui";
import { Icon } from "@/components/ui/Icon";
import { YOUTH_FUTURE_SAVING } from "@/config/policy";
import { BenefitsSection } from "@/features/benefits/BenefitsSection";
import { ELIGIBILITY_FORM_ID, EligibilityForm } from "@/features/benefits/EligibilityForm";
import { useBenefits } from "@/features/benefits/use-benefits";
import { ActionComparison, type ActionComparisonResult } from "@/features/plan/ActionComparison";
import { PlanSection } from "@/features/plan/PlanSection";
import { ALLOCATION_KEYS } from "@/features/input/draft";
import { allocationChanges, fitAllocation } from "@/features/plan/allocation-sliders";
import { planBase, planChanges, type PlanValues } from "@/features/plan/plan";
import { AllocationSection } from "@/features/tax/AllocationSection";
import { TaxSection } from "@/features/tax/TaxSection";
import { toMonthly, type MonthlyAllocation } from "@/features/tax/allocation";
import { taxView } from "@/features/tax/tax";
import { api, errorMessage, isAbortError } from "@/lib/api";
import { formatWon } from "@/lib/format";
import { useEligibility } from "@/lib/hooks";
import type { Adjustments, Eligibility, RecommendResult, SimulateResult, SimulationInput, SimulationInputDraft } from "@/lib/types";
import { formatYearMonth } from "@/lib/year-month";
import { Assumptions } from "./Assumptions";
import { ChartPanel } from "./ChartPanel";
import { MockNote } from "./Hero";
import { Levers } from "./Levers";
import { CauseBars, RiskGrid } from "./RiskSections";
import { RobustSection } from "./RobustSection";
import { CheckpointTable, YearlyTable } from "./SavingsSections";
import { RealitySection } from "./RealitySection";
import { ResultPager, type ResultPage } from "./ResultPager";
import { CautionStrip, SimpleHero } from "./SimpleSections";
import { riskCards } from "./result";
import { DELAY_MS, useAdjustedResult } from "./use-adjusted";
import type { ResultData } from "./use-result";

export function ResultView({
  data,
  input,
  example = false,
  exampleEligibility,
  page,
  onPage,
  onRecompute,
}: {
  data: ResultData;
  input: SimulationInputDraft;
  /** 04-E 예시 결과: v1.7 블록(세금 · 계획 바꿔 보기 등)을 붙이지 않는다 */
  example?: boolean;
  /** 04-E 예시의 혜택 질문 답 (S4만) */
  exampleEligibility?: Eligibility;
  /** 지금 쪽(key). 화면(ResultScreen)이 들고 있어서 다시 계산해도 같은 쪽에 남는다 */
  page?: string;
  onPage?: (key: string) => void;
  /** '새 금리로 다시 계산': 같은 입력으로 결과를 다시 받는다 (없으면 페이지를 다시 불러옴) */
  onRecompute?: () => void;
}) {
  const pager = { page, onPage, onRecompute };
  if (example) return <ExampleBody data={data} input={input as SimulationInput} eligibility={exampleEligibility ?? NO_ANSWERS} pager={pager} />;
  return <MyResultBody data={data} input={input as SimulationInput} pager={pager} />;
}

type Pager = { page?: string; onPage?: (key: string) => void; onRecompute?: () => void };

function MyResultBody({ data, input, pager }: { data: ResultData; input: SimulationInput; pager: Pager }) {
  const base = data.sim.data;
  const basePlan = planBase(input);
  // tax는 v1.7 서버면 늘 온다. 없으면 입력 값 (청년미래는 비웠으면 서버 기본값 min(저축액, 50만 원))
  const baseAllocation = base.tax
    ? toMonthly(base.tax.allocation)
    : {
        policyMonthly: input.savingPlan.policyMonthly ?? Math.min(input.savingPlan.monthlySaving, YOUTH_FUTURE_SAVING.monthlyLimit),
        housingMonthly: input.savingPlan.housingMonthly ?? 0,
        pensionMonthly: input.savingPlan.pensionMonthly ?? 0,
      };
  const [values, setValues] = useState<PlanValues>(basePlan);
  const [allocation, setAllocation] = useState<MonthlyAllocation>(baseAllocation);
  const [action, setAction] = useState<ActionComparisonResult | null>(null);

  // 월 저축액을 바꾸면 배분을 남는 만큼만으로 맞추고, 세 칸을 모두 보낸다 (서버 기본값 '청년미래 = min(저축액, 50만)'이 끼어들지 않게)
  const fitted = fitAllocation(allocation, values.monthlySaving);
  const savingChanged = values.monthlySaving !== basePlan.monthlySaving;
  const adjustments: Adjustments = {
    ...planChanges(values, basePlan),
    ...(savingChanged ? (Object.fromEntries(ALLOCATION_KEYS.map((k) => [k, fitted[k]])) as Adjustments) : allocationChanges(fitted, baseAllocation)),
  };
  const activeInput = action?.input ?? input;
  const adjusted = useAdjustedResult(activeInput, adjustments, base.seed, action ? { moveMonth: action.move?.month, adjustments: action.adjustments } : undefined);
  const shown = adjusted.result ?? action?.result ?? base;
  const move = adjusted.result ? adjusted.move : action?.move;
  const ghost = action || adjusted.result ? base : null;

  const recommend = useRecommend({
    ...activeInput,
    savingPlan: {
      ...activeInput.savingPlan,
      monthlySaving: values.monthlySaving,
      ...fitAllocation(baseAllocation, values.monthlySaving),
    },
  });
  const { eligibility, setEligibility } = useEligibility();
  const benefits = useBenefits(activeInput, adjustments, eligibility);
  const [formOpen, setFormOpen] = useState(false);
  const [innerPage, setInnerPage] = useState<string | undefined>(undefined);
  const page = pager.page ?? innerPage;
  const setPage = pager.onPage ?? setInnerPage;

  const pages: ResultPage[] = [
    {
      key: "summary",
      title: "결론",
      content: (
        <>
          <SimpleHero result={shown} base={ghost} />
          {data.sim.source === "mock" && <MockNote match={data.sim.mock} />}
        </>
      ),
    },
    {
      key: "money",
      title: "모일 돈",
      content: (
        <ChartPanel
          result={shown}
          base={ghost}
          input={activeInput}
          adjustments={adjusted.appliedAdjustments ?? action?.adjustments ?? NO_ADJUSTMENTS}
          scenarioApplied={action !== null}
        />
      ),
    },
    { key: "caution", title: "조심할 점", content: <CautionStrip result={shown} /> },
    ...(hasRates(base) ? [{ key: "rates", title: "금리", content: <RealitySection result={shown} onRecompute={pager.onRecompute} /> }] : []),
    {
      key: "plan",
      title: "바꿔 보기",
      content: (
        <>
          {move && (
            <div role="status" className="border-l-4 border-primary bg-primary-soft px-4 py-3">
              <p className="text-sm font-bold">이사 후 현금이 가장 적은 달</p>
              <p className="mt-1 text-base font-semibold tabular-nums">
                {move.lowest ? `${formatYearMonth(move.lowest.month)} · ${formatWon(move.lowest.cash)}` : "비교할 현금 내역이 없어요."}
              </p>
              <p className="mt-1 text-xs text-ink-soft">중간 시나리오에서 {formatYearMonth(move.month)} 이사부터 최대 12개월을 봐요. 보증금은 현금에 넣지 않아요.</p>
            </div>
          )}
          <PlanSection
            input={input}
            values={values}
            onValues={setValues}
            baseAllocation={baseAllocation}
            onAllocation={setAllocation}
            adjustments={adjustments}
            levers={data.reverse?.data.levers ?? null}
            currentProbability={base.goal.probability}
            adjustedProbability={!adjusted.loading ? (adjusted.result ?? action?.result)?.goal.probability ?? null : null}
            loading={adjusted.loading}
            error={adjusted.error}
          >
            <ActionComparison input={input} seed={base.seed} adjustments={adjustments} active={action !== null} onResult={setAction} />
          </PlanSection>
          {/* 바꾼 계획의 조심할 점: '이 배분으로 보기' · 칩을 누르면 적금 깨는 줄이 바로 바뀌는 걸 이 쪽에서 본다 */}
          <CautionStrip result={shown} />
        </>
      ),
    },
    {
      key: "allocation",
      title: "상품 나누기",
      content: (
        <AllocationSection
          result={base}
          recommend={recommend.data}
          error={recommend.error}
          allocation={fitted}
          onPick={(next) => {
            // 고른 배분으로 다시 계산한 가능성은 '바꿔 보기' 쪽에 나온다
            setAllocation(next);
            setPage("plan");
          }}
        />
      ),
    },
    {
      key: "benefits",
      title: "혜택",
      content: (
        <>
          <BenefitsSection
            result={benefits.result?.data ?? null}
            loading={benefits.loading}
            error={benefits.error}
            answers={{ eligibility, onChange: setEligibility, startMonth: input.startMonth }}
            headerAction={
              <Button type="button" size="sm" variant="secondary" aria-expanded={formOpen} aria-controls={ELIGIBILITY_FORM_ID} onClick={() => setFormOpen((open) => !open)}>
                <Icon name="edit" className="size-4" />
                더 정확히 알고 싶다면 입력하기
              </Button>
            }
          >
            <EligibilityForm eligibility={eligibility} onChange={setEligibility} startMonth={input.startMonth} open={formOpen} />
          </BenefitsSection>
          {benefits.result?.source === "mock" && benefits.result.mock?.note && <p className="text-xs text-muted">목업: {benefits.result.mock.note}</p>}
          <MoreNumbers data={data} input={input} example={false} />
        </>
      ),
    },
  ];
  return <ResultPager pages={pages} page={page} onPage={setPage} />;
}

/** 적용한 시나리오와 월 저축액 기준으로 추천을 다시 받는다. 배분 선택 자체는 추천 기준을 바꾸지 않는다. */
function useRecommend(input: SimulationInput) {
  const body = JSON.stringify(input);
  const [state, setState] = useState<{
    key: string;
    data: RecommendResult | null;
    error: string | null;
  } | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    const timer = setTimeout(() => {
      api.recommendAllocation({ input: JSON.parse(body) as SimulationInput }, { signal: abort.signal }).then(
        ({ data }) => {
          if (!abort.signal.aborted) setState({ key: body, data, error: null });
        },
        (error: unknown) => {
          if (!abort.signal.aborted && !isAbortError(error)) setState({ key: body, data: null, error: errorMessage(error) });
        },
      );
    }, DELAY_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [body]);
  return {
    data: state?.key === body ? state.data : null,
    error: state?.key === body ? state.error : null,
  };
}

/** 금리 쪽을 넣을지: v1.8 서버가 계산에 쓴 금리 · 금리 시나리오를 줄 때만 */
function hasRates(result: SimulateResult): boolean {
  return Boolean(result.basis || result.rateScenarios);
}
const NO_ANSWERS: Eligibility = {};
const NO_ADJUSTMENTS: Adjustments = {};

function ExampleBody({ data, input, eligibility, pager }: { data: ResultData; input: SimulationInput; eligibility: Eligibility; pager: Pager }) {
  const result = data.sim.data;
  const benefits = useBenefits(input, NO_ADJUSTMENTS, eligibility);
  const answered = Object.values(eligibility).some((v) => v !== null && v !== undefined);
  const pages: ResultPage[] = [
    {
      key: "summary",
      title: "결론",
      content: (
        <>
          <SimpleHero result={result} />
          {data.sim.source === "mock" && <MockNote match={data.sim.mock} />}
        </>
      ),
    },
    { key: "money", title: "모일 돈", content: <ChartPanel result={result} base={null} input={input} adjustments={NO_ADJUSTMENTS} /> },
    { key: "caution", title: "조심할 점", content: <CautionStrip result={result} /> },
    ...(hasRates(result) ? [{ key: "rates", title: "금리", content: <RealitySection result={result} onRecompute={pager.onRecompute} /> }] : []),
    {
      key: "benefits",
      title: "혜택",
      content: (
        <>
          {answered && <p className="text-sm text-ink-soft">이 예시는 혜택 질문 답(따로 삶 · 중소기업 · 보증금 · 교통비)도 넣어 두었어요.</p>}
          <BenefitsSection result={benefits.result?.data ?? null} loading={benefits.loading} error={benefits.error} answers={null} />
          <MoreNumbers data={data} input={input} example />
        </>
      ),
    },
  ];
  return <ResultPager pages={pages} page={pager.page} onPage={pager.onPage} />;
}

/** 숫자 더 보기 (접힘): 원래 결과 화면의 자세한 블록. 지금 계획 기준 */
function MoreNumbers({ data, input, example }: { data: ResultData; input: SimulationInputDraft; example: boolean }) {
  const result = data.sim.data;
  const tax = example ? null : taxView(result, input);
  return (
    <details className="rounded-xl border border-line bg-surface p-5 open:pb-6">
      <summary className="cursor-pointer text-base font-bold">
        숫자 더 보기 <span className="text-sm font-normal text-ink-soft">(표 · 위험 · 세금 · 근거, 리포트에도 있어요)</span>
      </summary>
      <div className="mt-5 space-y-6">
        {!example && <RobustSection input={input as SimulationInput} currentProbability={result.goal.probability} />}
        <YearlyTable result={result} />
        <CheckpointTable result={result} />
        <RiskGrid cards={riskCards(result, data.policyReason)} />
        {tax && <TaxSection view={tax} />}
        <CauseBars result={result} />
        <Levers data={data} />
        <Assumptions result={result} input={input} />
      </div>
    </details>
  );
}
