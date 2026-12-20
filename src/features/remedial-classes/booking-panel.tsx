import {randomUUID} from "node:crypto";
import { SessionSelection } from "./session-selection";
import { bookingOptions, reserve } from "./session-booking";

export async function SessionBooking({ classId }: { classId: string }) {
  const result = await bookingOptions(classId);
  if (!result || result.error) return <p role="alert">تعذر تحميل مواعيد الحجز.</p>;
  if (!result.data) return null;
  const { offer, unit, sessions } = result.data;
  if (!Array.isArray(sessions) || !/^[1-9]\d*$/.test(unit) || !offer) {
    return <p role="alert">بيانات الحجز غير متاحة للمراجعة.</p>;
  }
  if (!sessions.length) return <p>لا توجد حصص إضافية متاحة للحجز الآن.</p>;
  return <SessionSelection sessions={sessions} unit={unit} action={reserve.bind(null, classId, offer, randomUUID())} />;
}
