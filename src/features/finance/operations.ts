type Field = { key: string; label: string; kind?: "boolean" | "number" | "date"; optional?: boolean };
type Operation = { name: string; label: string; roles: readonly string[]; fields: Field[] };
const staff = ["admin"];
// Owner-free: admin is the highest role and performs all finance administration.
const owner = ["admin"];
const payer = ["student","parent"];
const actor: Field = {key:"p_actor",label:"معرّف الحساب"};
const course: Field = {key:"p_course",label:"معرّف المقرر"};
const group: Field = {key:"p_group",label:"معرّف المجموعة",optional:true};
const reason: Field = {key:"p_reason",label:"السبب أو مرجع المطابقة"};
const request: Field = {key:"p_request",label:"معرّف العملية"};
const minor: Field = {key:"p_minor",label:"المبلغ بالقروش",kind:"number"};
const offer: Field = {key:"p_offer",label:"معرّف العرض"};
const order: Field = {key:"p_order",label:"معرّف الطلب"};
const claim: Field = {key:"p_claim",label:"معرّف طلب الدفع"};
const refund: Field = {key:"p_refund",label:"معرّف الاسترداد"};
const reference: Field = {key:"p_reference",label:"مرجع المعاملة"};
const enabled: Field = {key:"p_enabled",label:"مفعّل",kind:"boolean"};
export const financialOperations: Operation[] = [
  {name:"finance_agreement",label:"إصدار اتفاقية أجر ثابت لحصة عادية",roles:staff,fields:[
    course,group,{key:"p_teacher",label:"معرّف المدرس"},{key:"p_fixed",label:"أجر الحصة بالقروش",kind:"number"},
    {key:"p_start",label:"بداية السريان بتوقيت القاهرة",kind:"date"},
    {key:"p_end",label:"نهاية السريان بتوقيت القاهرة",kind:"date",optional:true},reason]},
  {name:"finance_set_cycle",label:"دورية تسوية الحصص",roles:staff,fields:[course,{key:"p_teacher",label:"معرّف المدرس"},{key:"p_anchor",label:"أول موعد تسوية بتوقيت القاهرة",kind:"date"},{key:"p_days",label:"عدد الأيام بين التسويات",kind:"number"},reason]},
  {name:"finance_prepare_settlement",label:"إنشاء تسوية لكامل مستحق حصة قبل اعتماد مسؤول آخر",roles:staff,fields:[{key:"p_earning",label:"معرّف المستحق"},reason]},
  {name:"finance_place_order",label:"طلب",roles:payer,fields:[offer,{key:"p_student",label:"الطالب"},request,{key:"p_code",label:"كوبون",optional:true},{key:"p_renewal",label:"تجديد",optional:true}]},
  {name:"finance_delegate",label:"تفويض الصلاحية",roles:owner,fields:[actor,course,{key:"p_permission",label:"رمز الصلاحية"},{key:"p_grant",label:"منح الصلاحية",kind:"boolean"},reason]},
  {name:"publish_session_price",label:"نشر سعر حصة تقوية",roles:staff,fields:[
    {...course,label:"معرّف المقرر المحاسبي المفعّل من نفس الصف والمادة"},
    {key:"p_class",label:"معرّف فصل التقوية"},{...minor,label:"سعر الحصة بالقروش"},{key:"p_days",label:"مدة إتاحة الخدمة بالأيام",kind:"number"},reason]},
  {name:"finance_enable_course",label:"تفعيل شروط الوصول التجاري للمقرر",roles:owner,fields:[course,reason]},
  {name:"finance_method",label:"إعداد وسيلة دفع يدوية",roles:owner,fields:[{key:"p_kind",label:"النوع bank / instapay / wallet / cash"},{key:"p_account",label:"المعرّف الداخلي للحساب"},{key:"p_label",label:"اسم الوسيلة"},{key:"p_instructions",label:"التعليمات",optional:true},enabled]},
  {name:"finance_create_offer",label:"إنشاء مسودة عرض",roles:staff,fields:[course,group,{key:"p_title",label:"اسم العرض"},{key:"p_kind",label:"النوع single / monthly / term / annual / free"},minor,{key:"p_days",label:"أيام الوصول",kind:"number"},{key:"p_grace",label:"فترة السماح بالأيام",kind:"number",optional:true},{key:"p_from",label:"بداية العرض",kind:"date"},{key:"p_until",label:"نهاية العرض",kind:"date",optional:true},{key:"p_access_from",label:"موعد الوصول المؤجل",kind:"date",optional:true}]},
  {name:"finance_transition_offer",label:"نشر أو إيقاف عرض",roles:staff,fields:[offer,{key:"p_publish",label:"نشر العرض",kind:"boolean"},reason]},
  {name:"finance_coupon",label:"إنشاء كوبون",roles:staff,fields:[offer,{key:"p_code",label:"الرمز"},{key:"p_fixed",label:"خصم ثابت بالقروش",kind:"number",optional:true},{key:"p_rate",label:"الخصم بنقاط الأساس",kind:"number",optional:true},{key:"p_start",label:"البداية",kind:"date"},{key:"p_end",label:"النهاية",kind:"date"},{key:"p_total",label:"حد الاستخدام",kind:"number"},{key:"p_per_payer",label:"الحد لكل حساب",kind:"number"},reason]},
  {name:"finance_coupon_enabled",label:"تغيير حالة كوبون",roles:staff,fields:[{key:"p_coupon",label:"معرّف الكوبون"},enabled,reason]},
  {name:"finance_review_payment",label:"بدء مراجعة الدفع",roles:staff,fields:[claim,reason]},
  {name:"finance_settle_payment",label:"اعتماد أو رفض دفعة",roles:staff,fields:[claim,{key:"p_confirm",label:"تم التحقق من التحصيل",kind:"boolean"},{key:"p_verified_minor",label:"المبلغ المتحقق منه بالقروش",kind:"number",optional:true},reason]},
  {name:"finance_request_refund",label:"طلب استرداد",roles:[...staff,...payer],fields:[claim,minor,request,reason]},
  {name:"reject_refund",label:"رفض الاسترداد",roles:staff,fields:[refund,reason]},
  {name:"finance_approve_refund",label:"الموافقة على الاسترداد",roles:staff,fields:[refund,reason]},
  {name:"finance_settle_refund",label:"تسجيل تنفيذ الاسترداد",roles:staff,fields:[refund,reference,reason]},
  {name:"finance_cancel_order",label:"إلغاء طلب أو إيقاف التجديد",roles:[...staff,...payer],fields:[order,reason]},
  {name:"finance_suspend",label:"تعليق الاشتراك أو إعادته",roles:staff,fields:[order,{key:"p_suspend",label:"تعليق",kind:"boolean"},reason]},
  {name:"finance_calculate_earning",label:"حساب مستحق",roles:staff,fields:[{key:"p_agreement",label:"معرّف الاتفاق"},{...order,optional:true},{key:"p_session",label:"معرّف الحصة",optional:true}]},
  {name:"finance_approve_earning",label:"اعتماد مستحق",roles:staff,fields:[{key:"p_earning",label:"معرّف المستحق"},reason]},
  {name:"finance_approve_payout",label:"الموافقة على صرف مستحق",roles:staff,fields:[{key:"p_earning",label:"معرّف المستحق"},reason]},
  {name:"finance_manual_discount",label:"خصم يدوي",roles:staff,fields:[offer,{key:"p_payer",label:"الدافع"},minor,{key:"p_expires",label:"تاريخ الانتهاء",kind:"date"},reason]},
  {name:"finance_accounting_recognition",label:"إثبات الإيراد أو عكسه",roles:staff,fields:[order,request,minor,reason]},
  {name:"finance_expense",label:"تسجيل مصروف",roles:staff,fields:[course,group,request,minor,{key:"p_detail",label:"تفاصيل المصروف"}]},
];
