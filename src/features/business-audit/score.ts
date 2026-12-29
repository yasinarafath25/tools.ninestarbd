import { type Answers, type BusinessRequest, type BusinessResult, type BusinessRules, DOMAINS } from "@contracts";
import type { z } from "zod";

export const MIN_COVERAGE_PERCENT = 60;
type Question = BusinessRules["questions"][number];
/** Unknown and unanswered count as applicable but not answered. "Does not apply" leaves the calculation entirely. */
export function tally(questions: Question[], answers: Answers) {
  let earned = 0, max = 0, answered = 0, applicable = 0;
  for (const q of questions) {
    const a = answers[q.id];
    if (a === "na") continue;
    applicable += q.weight;
    if (typeof a !== "number") continue;
    answered += q.weight; earned += q.weight * a; max += q.weight * 4;
  }
  const reason = applicable === 0 ? ("nothing_applicable" as const) : answered * 100 < applicable * MIN_COVERAGE_PERCENT ? ("low_coverage" as const) : null;
  // Rounded down, so a suppressed score never sits next to "60% answered".
  return { score: reason ? null : Math.round((100 * earned) / max), reason, coverage: applicable === 0 ? null : Math.floor((100 * answered) / applicable) };
}
const ORDER = { high: 0, medium: 1, low: 2 };
export type Recommendation = Omit<BusinessResult["recommendations"][number], "estimate">;
export function recommend(rules: BusinessRules, input: Pick<z.infer<typeof BusinessRequest>, "industry" | "answers">): Recommendation[] {
  return rules.recommendations.flatMap((r): Recommendation[] => {
    if (r.industries && !r.industries.includes(input.industry)) return [];
    const because = r.triggers.flatMap((t) => { const a = input.answers[t.question]; return typeof a === "number" && a <= t.maxLevel ? [{ question: t.question, answer: a }] : []; });
    return because.length >= r.minMatches ? [{ solution: r.solution, priority: r.priority, because }] : [];
  }).sort((a, b) => ORDER[a.priority] - ORDER[b.priority]);
}
export function assess(rules: BusinessRules, input: Pick<z.infer<typeof BusinessRequest>, "industry" | "answers">) {
  const all = tally(rules.questions, input.answers);
  return {
    score: all.score, scoreUnavailableReason: all.reason, coveragePercent: all.coverage,
    domains: DOMAINS.map((domain) => { const d = tally(rules.questions.filter((q) => q.domain === domain), input.answers); return { domain, score: d.score, coverage: d.coverage }; }),
    recommendations: recommend(rules, input),
  };
}
