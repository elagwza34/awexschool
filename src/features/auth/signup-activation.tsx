import { resendSignupCode, verifySignupCode } from "./account-actions";
import { FormMessage } from "./auth-card";
import { AuthSubmit, ResendCodeButton } from "./form-controls";

export function SignupActivation({ message, waitMs, compact = false, locked = false }: { message?: string; waitMs: number; compact?: boolean; locked?: boolean }) {
  return <>
    {message === "resent" && <FormMessage>تم طلب كود جديد. استخدم أحدث رسالة وراجع البريد غير المرغوب فيه.</FormMessage>}
    {!compact && message === "confirm" && <FormMessage>لو البريد محتاج تفعيل، راجع أحدث رسالة من LiveSchool في الوارد أو البريد غير المرغوب فيه. استخدم الكود أو افتح رابط التأكيد من نفس المتصفح.</FormMessage>}
    {message === "code-invalid" && <FormMessage error>الكود غير صحيح، منتهي الصلاحية، أو تم استخدامه. اطلب كود جديد.</FormMessage>}
    {message === "code-wait" && !locked && <FormMessage error>طلبات الإرسال متقاربة. جرّب بعد قليل.</FormMessage>}
    {message === "code-failed" && <FormMessage error>تعذّر إعادة الإرسال. جرّب مرة تانية بعد قليل.</FormMessage>}
    <form action={verifySignupCode} className="grid gap-4">
      <label className="grid gap-2 text-sm font-semibold">كود التفعيل
        <input className="field" name="code" dir="ltr" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" maxLength={10} required />
      </label>
      <AuthSubmit>{compact ? "تأكيد" : "تفعيل الحساب"}</AuthSubmit>
    </form>
    <form action={resendSignupCode} className={compact ? "text-center" : "mt-5 grid gap-2 border-t pt-4 text-center"}>
      {!compact && <p className="text-sm font-semibold">الكود موصلنيش؟</p>}
      <ResendCodeButton key={waitMs} waitMs={waitMs} compact={compact} locked={locked} />
    </form>
  </>;
}
