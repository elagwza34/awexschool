"use client";

import { useEffect, useId, useState } from "react";
import { useFormStatus } from "react-dom";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { registrationPhoneError, registrationPhonePattern } from "./registration";
import { useAuthField, type DraftScreen } from "./auth-draft";

export function EmailField({screen}: {screen: DraftScreen}) {
  const email = useAuthField(screen, "email");
  return <label className="grid gap-2 text-sm font-semibold">البريد الإلكتروني
    <input {...email} name="email" className="field" type="email" dir="ltr" autoComplete="email" maxLength={254} required />
  </label>;
}

export function RegistrationPhoneField() {
  const id = useId();
  const phone = useAuthField("register", "phone");
  return <div className="grid gap-2 text-sm">
    <label className="font-semibold" htmlFor={id}>رقم الهاتف</label>
    <input {...phone} id={id} className="field" name="phone" dir="ltr" type="tel" autoComplete="tel" maxLength={25}
      pattern={registrationPhonePattern} aria-describedby={`${id}-hint`} required
      onInvalid={(event) => event.currentTarget.setCustomValidity(registrationPhoneError)}
      onInput={(event) => event.currentTarget.setCustomValidity("")} />
    <p id={`${id}-hint`} className="text-muted-foreground">{registrationPhoneError}</p>
  </div>;
}

export function PasswordField({ name = "password", label = "كلمة المرور", fresh = false, describedBy }: {
  name?: string; label?: string; fresh?: boolean; describedBy?: string;
}) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="grid gap-2 text-sm font-semibold">
      <label htmlFor={id}>{label}</label>
      <div className="relative">
        <input id={id} className="field w-full pl-14" type={visible ? "text" : "password"} name={name} dir="ltr"
          minLength={fresh ? 12 : undefined} maxLength={72} autoComplete={fresh ? "new-password" : "current-password"}
          aria-describedby={describedBy} required />
        <button type="button" aria-controls={id} aria-label={visible ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
          className="absolute inset-y-0 end-0 grid min-w-11 place-items-center rounded-lg text-primary focus-visible:outline-2 focus-visible:outline-offset-[-3px]"
          onClick={() => setVisible(!visible)}><Icon className="size-5" aria-hidden="true" /></button>
      </div>
    </div>
  );
}

export function ResendCodeButton({ waitMs, compact = false, locked = false }: { waitMs: number; compact?: boolean; locked?: boolean }) {
  const { pending } = useFormStatus();
  const [seconds, setSeconds] = useState(Math.ceil(waitMs / 1000));

  useEffect(() => {
    if (!waitMs) return;
    const deadline = Date.now() + waitMs;
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSeconds(left);
      if (!left) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [waitMs]);

  if (seconds > 0) {
    const countdown = [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
    return <div className="mt-2 grid gap-2 text-sm text-muted-foreground">
      {locked && <p role="status">استخدمت ٤ محاولات لإعادة الإرسال. انتظر ساعة من آخر محاولة. تقدر تدخل الكود لو وصلك.</p>}
      {compact ? <span role="timer">إعادة إرسال الكود بعد <bdi dir="ltr">{countdown}</bdi></span>
        : <Button type="submit" disabled className="min-h-11 w-full">إعادة إرسال الكود بعد <bdi dir="ltr">{countdown}</bdi></Button>}
    </div>;
  }

  if (compact) return (
    <button type="submit" disabled={pending} className="mt-2 min-h-11 text-sm font-semibold text-primary underline">
      {pending ? "جارٍ الإرسال…" : "الكود موصلنيش؟ إعادة إرسال الكود"}
    </button>
  );

  return <Button type="submit" disabled={pending} className="min-h-11 w-full">
    {pending ? "جارٍ الإرسال…" : "إعادة إرسال الكود"}
  </Button>;
}

export function AuthSubmit({ children, pending = "جارٍ الإرسال…" }: { children: string; pending?: string }) {
  const status = useFormStatus();
  return <Button type="submit" disabled={status.pending} className="min-h-11 w-full">{status.pending ? pending : children}</Button>;
}
