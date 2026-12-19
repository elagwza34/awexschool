import Link from "next/link";
import { SignupActivation } from "@/features/auth/signup-activation";
import { signUp } from "@/features/auth/account-actions";
import { GoogleButton } from "@/features/auth/google-button";
import { googleConfig } from "@/features/auth/google-config";
import { AuthCard, EmailField, FormMessage, authLink } from "@/features/auth/auth-card";
import { AuthSubmit, PasswordField, RegistrationPhoneField } from "@/features/auth/form-controls";
import { registrationPhoneError } from "@/features/auth/registration";
import { readSignupVerification } from "@/features/auth/signup-verification";
import { TeacherApplicationCta } from "@/features/auth/teacher-application-cta";

export const metadata = { title: "تسجيل جديد" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ message?: string | string[]; lang?:string }> }) {
  const params = await searchParams;
  const message = typeof params.message === "string" ? params.message : undefined;
  const activation = message === "confirm" || message === "resent" || message === "code" || message?.startsWith("code-");
  const verification = activation ? await readSignupVerification() : null;
  if (activation && !verification) return <AuthCard title="تفعيل البريد الإلكتروني"
    description="افتح رابط التأكيد من رسالة LiveSchool، أو سجّل الدخول بالبريد وكلمة المرور للرجوع إلى خطوة التفعيل.">
    <div className="grid gap-3">
      <Link className={authLink} href="/login">تسجيل الدخول</Link>
      <Link className={authLink} href="/register">بدء تسجيل جديد</Link>
    </div>
    <TeacherApplicationCta />
  </AuthCard>;
  if (verification?.applicant) return <AuthCard title="تفعيل حساب المدرّس">
    <SignupActivation message={message} waitMs={verification.waitMs} locked={verification.locked} compact />
    <Link href="/teachers/apply" prefetch={false} className={`mt-3 ${authLink}`}>استخدم بريد إلكتروني آخر</Link>
  </AuthCard>;
  if (verification) return <AuthCard title="تفعيل البريد الإلكتروني" description="اكتب الكود اللي وصلك على البريد المستخدم في التسجيل. تقدر كمان تستخدم رابط التأكيد في الرسالة.">
    <SignupActivation message={message} waitMs={verification.waitMs} locked={verification.locked} />
    <Link href="/register" className={`mt-3 ${authLink}`}>استخدم بريد مختلف</Link>
  </AuthCard>;

  return <AuthCard title="تسجيل جديد" description="اعمل حساب طالب أو ولي أمر للتسجيل في المقررات.">
    {message === "phone" && <FormMessage error>{registrationPhoneError}</FormMessage>}
    {message === "invalid" && <FormMessage error>راجع البيانات وتأكد إن كلمتي المرور متطابقتين.</FormMessage>}
    {(message === "signup" || message === "unavailable") && <FormMessage error>تعذّر إنشاء الحساب. جرّب مرة تانية بعد قليل.</FormMessage>}
    {message === "wait" && <FormMessage error>استنى دقيقة قبل إعادة المحاولة.</FormMessage>}
    {googleConfig()&&<GoogleButton intent="register" en={params.lang==="en"} message={message}/>}
    <form action={signUp} className="grid gap-4">
      <label className="grid gap-2 text-sm font-semibold">الاسم الكامل
        <input className="field" name="name" autoComplete="name" minLength={2} maxLength={100} required />
      </label>
      <EmailField />
      <RegistrationPhoneField />
      <label className="grid gap-2 text-sm font-semibold">نوع الحساب
        <select className="field" name="kind" defaultValue="" required>
          <option value="" disabled>اختر نوع الحساب</option><option value="student">طالب</option><option value="parent">ولي أمر</option>
        </select>
      </label>
      <PasswordField fresh describedBy="password-rules" />
      <p id="password-rules" className="text-sm text-muted-foreground">استخدم ١٢ حرفًا على الأقل.</p>
      <PasswordField name="confirmPassword" label="تأكيد كلمة المرور" fresh />
      <AuthSubmit>تسجيل جديد</AuthSubmit>
    </form>
    <div className="mt-4 grid border-t pt-3 text-center text-sm">
      <p>عندك حساب؟ <Link href="/login" className={authLink}>تسجيل الدخول</Link></p>
      <p><Link href="/register?message=code" className={authLink}>تفعيل حساب مسجّل</Link></p>
    </div>
    <TeacherApplicationCta />
  </AuthCard>;
}
