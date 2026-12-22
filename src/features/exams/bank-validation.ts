export function bankProblem(questions: unknown): string | null {
  if (!Array.isArray(questions) || !questions.length || questions.length > 200)
    return "أضف من سؤال واحد إلى ٢٠٠ سؤال.";
  for (const [index, item] of questions.entries()) {
    const prefix = "السؤال " + (index + 1) + " · ";
    if (!item || typeof item.prompt !== "string" || !item.prompt.trim()) return prefix + "اكتب نص السؤال.";
    if (!Number.isFinite(item.points) || item.points <= 0) return prefix + "اكتب درجة أكبر من صفر.";
    if (["single","multiple","boolean"].includes(item.kind)) {
      const options = item.options;
      if (!Array.isArray(options) || options.length < 2 ||
          options.some(v => typeof v !== "string" || !v.trim()))
        return prefix + "اكتب خيارين على الأقل، كل اختيار في سطر من غير سطور فارغة.";
      const keys = item.answer_key;
      if (!Array.isArray(keys) || !keys.length || (item.kind !== "multiple" && keys.length !== 1)
        || keys.some(n => !Number.isInteger(n) || n < 0 || n >= options.length) || new Set(keys).size !== keys.length)
        return prefix + "اختر رقم إجابة من 1 إلى " + options.length + " دون تكرار.";
    } else if (item.kind === "short") {
      if (item.scoring === "exact" && (typeof item.answer_key !== "string" || !item.answer_key.trim()))
        return prefix + "أدخل الإجابة الصحيحة.";
    } else if (item.kind !== "essay") return prefix + "نوع السؤال غير متاح.";
  }
  return null;
}
