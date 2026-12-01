export function selectGuardianLearner<Learner extends { student_id: string }>(
  learners: readonly Learner[], requested: unknown,
) {
  if (requested !== undefined) return learners.find((learner) => learner.student_id === requested) ?? null;
  return [...learners].sort((a, b) => a.student_id.localeCompare(b.student_id))[0] ?? null;
}
