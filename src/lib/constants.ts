import type { Labeled } from "./i18n";

const m = (o: Record<string, [string, string]>) =>
  Object.fromEntries(Object.entries(o).map(([k, [ar, en]]) => [k, { ar, en }])) as Record<string, Labeled>;

export const EMIRATES = m({
  AUH: ["أبوظبي", "Abu Dhabi"], DXB: ["دبي", "Dubai"], SHJ: ["الشارقة", "Sharjah"], AJM: ["عجمان", "Ajman"],
  UAQ: ["أم القيوين", "Umm Al Quwain"], RAK: ["رأس الخيمة", "Ras Al Khaimah"], FUJ: ["الفجيرة", "Fujairah"],
});

export const ORG_TYPES = m({
  GOVERNMENT: ["جهة حكومية", "Government entity"], SEMI_GOV: ["جهة شبه حكومية", "Semi-government"],
  ORGANIZER: ["شركة تنظيم فعاليات", "Event organizer"], HOTEL: ["فندق", "Hotel"], VENUE: ["وجهة / مركز معارض", "Venue / destination"],
  CLUB: ["نادٍ", "Club"], FEDERATION: ["اتحاد", "Federation"], UNIVERSITY: ["جامعة", "University"],
  CULTURAL: ["جهة ثقافية", "Cultural body"], PRIVATE: ["شركة خاصة", "Private company"], INDIVIDUAL: ["صاحب مناسبة خاصة", "Private occasion host"],
  OTHER: ["أخرى", "Other"],
});

export const KINDS = m({
  CONSULTING: ["الخدمات الاستشارية", "Consulting services"], ADDITIONAL: ["خدمات مقترحة للاعتماد", "Proposed services"],
  EXECUTIVE: ["الخدمات التنفيذية", "Execution services"], MARKETING: ["الخدمات التسويقية", "Marketing services"],
});

export const REQUEST_TYPES = m({
  CONSULTATION: ["استشارة", "Consultation"], EXECUTION: ["تنفيذ", "Execution"], SUPPLY: ["توريد", "Supply"],
  RENTAL: ["تأجير", "Rental"], OPERATION: ["تشغيل", "Operation"], TRAINING: ["تدريب", "Training"],
  SUPPORT: ["دعم", "Support"], STUDY: ["دراسة وتقييم", "Study & assessment"],
});

export const EVENT_SIZES = m({
  SMALL: ["صغيرة (حتى 500)", "Small (up to 500)"], MEDIUM: ["متوسطة (500–5,000)", "Medium (500–5,000)"],
  LARGE: ["كبيرة (5,000–30,000)", "Large (5,000–30,000)"], MEGA: ["كبرى (أكثر من 30,000)", "Mega (30,000+)"],
});

export const PRICE_UNITS = m({
  HOUR: ["ساعة", "hour"], DAY: ["يوم", "day"], PERSON: ["فرد", "person"], METER: ["متر", "metre"], DEVICE: ["جهاز", "device"],
  REQUEST: ["طلب", "request"], PROJECT: ["مشروع", "project"], PACKAGE: ["باقة", "package"],
});

export const DOC_TYPES = m({
  TRADE_LICENSE: ["رخصة تجارية", "Trade licence"], PERMIT: ["تصريح قطاعي", "Sector permit"], INSURANCE: ["وثيقة تأمين", "Insurance policy"],
  ACCREDITATION: ["اعتماد", "Accreditation"], CERTIFICATE: ["شهادة", "Certificate"], BANK_PROOF: ["إثبات حساب بنكي", "Bank account proof"],
  EVENT_FILE: ["مستند فعالية", "Event document"], OTHER: ["أخرى", "Other"],
});

export const SETTINGS_TYPES = m({ INDOOR: ["داخلي", "Indoor"], OUTDOOR: ["خارجي", "Outdoor"], MIXED: ["داخلي وخارجي", "Indoor & outdoor"] });

export const ENTITY_ROLES = m({
  ENTITY_ADMIN: ["مسؤول الجهة", "Entity administrator"], REQUESTER: ["طالب", "Requester"], REVIEWER: ["مراجع", "Reviewer"],
  FIN_APPROVER: ["معتمد مالي", "Financial approver"], FINAL_APPROVER: ["معتمد نهائي", "Final approver"],
});
export const SUPPLIER_ROLES = m({
  SUPPLIER_ADMIN: ["مسؤول الشركة", "Company administrator"], SUP_REQUESTS: ["مراجعة الطلبات", "Review requests"],
  SUP_OFFERS: ["الرد والعروض", "Responses & offers"], SUP_PROFILE: ["تحديث الملف والتسعير", "Profile & pricing"],
  SUP_DOCUMENTS: ["المستندات", "Documents"], SUP_FINANCE: ["الفواتير والمالية", "Invoices & finance"],
});
export const PLATFORM_ROLES = m({
  OWNER: ["مالك المنصة", "Platform owner"], AUDITOR: ["مدقق الطلبات", "Request auditor"], CARE: ["خدمة المتعاملين", "Customer care"],
  FINANCE: ["المالية", "Finance"], GROWTH: ["نمو الموردين", "Supplier growth"],
});

export const REQUEST_STATUS = m({
  DRAFT: ["مسودة", "Draft"], SUBMITTED: ["قيد التدقيق", "Under audit"], NEEDS_COMPLETION: ["قيد الاستكمال", "Needs completion"],
  PENDING_OWNER_APPROVAL: ["بانتظار اعتماد المالك", "Awaiting owner approval"], NO_SUPPLIER: ["لا مورد متاح — قيد البحث", "No supplier — search open"],
  SENT_TO_SUPPLIER: ["مرسل للمورد بانتظار الرد", "Sent to supplier"], SUPPLIER_RESPONDED: ["رد المورد", "Supplier responded"],
  AWAITING_INITIAL_APPROVAL: ["بانتظار الموافقة المبدئية", "Awaiting initial approval"], IN_PROGRESS: ["قيد التنفيذ", "In progress"],
  FINAL_APPROVED: ["موافقة نهائية — بانتظار الإغلاق", "Final approval — awaiting closure"], CLOSED: ["مغلق", "Closed"], CANCELLED: ["ملغى", "Cancelled"],
});

export const SUPPLIER_STATUS = m({
  PROPOSED: ["مقترح", "Proposed"], APPROVED_FOR_CONTACT: ["معتمد للمخاطبة", "Approved for contact"], CONTACTED: ["خوطب — قيد الاتفاق", "Contacted — under agreement"],
  UNDER_REVIEW: ["قيد التسجيل والمراجعة", "Under review"], INCOMPLETE_DOCS: ["ناقص مستندات", "Missing documents"],
  APPROVED: ["معتمد قابل للطلب", "Approved & orderable"], SUSPENDED: ["موقوف", "Suspended"], EXCLUDED: ["مستبعد", "Excluded"], REJECTED: ["مرفوض", "Rejected"],
});

export const CARD_STATUS = m({
  DRAFT: ["مسودة", "Draft"], INCOMPLETE: ["قيد الاستكمال", "Incomplete"], APPROVED_CLOSED: ["معتمدة — مغلقة للطلب", "Approved — closed"],
  OPEN: ["مفتوحة للطلب", "Open for requests"], SUSPENDED: ["موقوفة", "Suspended"],
});

export const CHECKPOINT_STATUS = m({
  NOT_STARTED: ["لم تبدأ", "Not started"], IN_PROGRESS: ["قيد التنفيذ", "In progress"], SUBMITTED: ["دليل مقدم — قيد المراجعة", "Evidence submitted"],
  CHANGES_REQUESTED: ["تعديل مطلوب", "Changes requested"], APPROVED: ["معتمدة", "Approved"], DISPUTED: ["معترض عليها", "Disputed"],
});

export const CASE_KIND = m({ COMPLAINT: ["شكوى", "Complaint"], INQUIRY: ["استفسار", "Inquiry"], SUGGESTION: ["مقترح", "Suggestion"] });
export const CASE_CATEGORY = m({
  REQUEST: ["طلب", "Request"], SUPPLIER: ["مورد", "Supplier"], PAYMENT: ["دفع", "Payment"], QUALITY: ["جودة", "Quality"],
  SAFETY: ["سلامة", "Safety"], TECHNICAL: ["تقنية", "Technical"], PRIVACY: ["خصوصية", "Privacy"], OTHER: ["أخرى", "Other"],
});
export const CASE_PRIORITY = m({ NORMAL: ["عادية", "Normal"], URGENT: ["عاجلة", "Urgent"], SAFETY: ["سلامة", "Safety"] });
export const CASE_STATUS = m({
  RECEIVED: ["مستلمة", "Received"], IN_PROGRESS: ["قيد المعالجة", "In progress"], AWAITING_REPLY: ["بانتظار رد المتعامل", "Awaiting your reply"],
  ESCALATED: ["مصعدة لمالك المنصة", "Escalated"], RESOLVED: ["محسومة", "Resolved"],
});

export const TENDER_STATUS = m({
  DRAFT: ["مسودة", "Draft"], UNDER_AUDIT: ["قيد التدقيق", "Under audit"], NEEDS_COMPLETION: ["قيد الاستكمال", "Needs completion"],
  OPEN: ["مفتوحة للتسعير", "Open for bids"], EVALUATING: ["قيد التقييم", "Evaluating"], AWARDED: ["تمت الترسية", "Awarded"],
  CANCELLED: ["ملغاة", "Cancelled"], CLOSED_NO_BIDS: ["منتهية دون عروض", "Closed — no bids"],
});

export const PROPOSAL_STATUS = m({
  DRAFT: ["مسودة", "Draft"], SUBMITTED: ["مقترحة", "Submitted"], UNDER_AUDIT: ["قيد التدقيق", "Under audit"], INCOMPLETE: ["ناقصة — بانتظار الاستكمال", "Incomplete"],
  PENDING_AGREEMENT: ["قيد الاتفاق", "Pending agreement"], APPROVED: ["معتمدة ومدرجة", "Approved & listed"], MERGED: ["مدمجة في خدمة قائمة", "Merged into existing service"], REJECTED: ["مرفوضة", "Rejected"],
});

export const MISSING_STATUS = m({
  RECEIVED: ["مستلم", "Received"], UNDER_AUDIT: ["قيد التدقيق والتكييف", "Under review"], AWAITING_CLARIFICATION: ["بانتظار توضيحك", "Awaiting your clarification"],
  CONVERTED: ["محول لخدمة موجودة", "Matched to an existing service"], SEARCHING: ["قيد البحث عن مورد", "Searching for a supplier"],
  AVAILABLE: ["متاح للطلب", "Now available"], UNAVAILABLE: ["غير متاح حالياً", "Currently unavailable"], CANCELLED: ["ملغى", "Cancelled"],
});

export const SEARCH_CASE_STATUS = m({
  NO_SUPPLIER: ["لا مورد متاح", "No supplier available"], SEARCHING: ["قيد البحث", "Searching"], CANDIDATES_PENDING: ["مرشحون بانتظار اعتماد المالك", "Candidates awaiting owner approval"],
  CONTACTING: ["مخاطبة وطلب عروض", "Contacting candidates"], OFFERS_RECEIVED: ["عروض واصلة", "Offers received"], AGREEMENT: ["اتفاق وتسجيل", "Agreement & onboarding"],
  AVAILABLE: ["مورد متاح للطلب", "Supplier available"], UNAVAILABLE: ["تعذر حالياً", "Not currently possible"],
});

export const BANK_STATUS = m({
  PENDING: ["قيد التحقق", "Under verification"], INCOMPLETE: ["ناقص", "Incomplete"], ACTIVE: ["مفعل", "Active"], SUSPENDED: ["موقوف", "Suspended"],
  REJECTED: ["مرفوض", "Rejected"], REPLACED: ["مستبدل", "Replaced"],
});

export const PAYOUT_STATUS = m({
  PENDING_VERIFICATION: ["قيد التحقق", "Pending verification"], DUE: ["مستحقة معتمدة", "Due"], HELD: ["محتجزة", "Held"],
  TRANSFERRED: ["محولة", "Transferred"], CANCELLED: ["ملغاة", "Cancelled"],
});

export const INVOICE_STATUS = m({
  PENDING: ["غير مستحقة بعد", "Not yet due"], DUE: ["مستحقة", "Due"], PAID: ["مدفوعة", "Paid"], HELD: ["محتجزة لنزاع", "Held (dispute)"],
  VOID: ["ملغاة", "Void"], REFUNDED: ["مستردة", "Refunded"],
});

export const DOC_STATUS = m({
  UNDER_REVIEW: ["قيد التحقق", "Under review"], VALID: ["سارٍ", "Valid"], EXPIRING: ["قارب الانتهاء", "Expiring soon"],
  EXPIRED: ["منتهٍ", "Expired"], REJECTED: ["مرفوض", "Rejected"],
});

export const ENTITY_STATUS = m({
  PENDING: ["قيد الموافقة", "Pending approval"], APPROVED: ["معتمدة", "Approved"], INCOMPLETE: ["ناقصة", "Incomplete"],
  SUSPENDED: ["موقوفة", "Suspended"], REJECTED: ["مرفوضة", "Rejected"],
});

export const LEVELS = m({
  NONE: ["—", "—"], APPROVED: ["معتمد", "Approved"], DISTINGUISHED: ["معتمد مميز", "Distinguished"], TRUSTED: ["شريك موثوق", "Trusted partner"],
});

/** Fixed copy mandated by the report (§ "ضوابط ثابتة"). */
/** Labels for request timeline events (request detail page). */
export const REQUEST_EVENTS = m({
  CREATED: ["أُنشئ الطلب", "Request created"], SUBMITTED: ["أُرسل للتدقيق", "Submitted for audit"], RESUBMITTED: ["أُعيد إرساله بعد الاستكمال", "Resubmitted after completion"],
  NEEDS_COMPLETION: ["أُعيد للاستكمال", "Returned for completion"], PENDING_OWNER_APPROVAL: ["بانتظار اعتماد المالك", "Awaiting owner approval"], OWNER_RETURNED: ["أعاده المالك", "Returned by owner"],
  NO_SUPPLIER: ["لا مورد متاح — فُتح بحث", "No supplier — search opened"], SUPPLIER_FOUND: ["وُجد مورد", "Supplier found"], SENT_TO_SUPPLIER: ["أُرسل للموردين", "Sent to suppliers"],
  SUPPLIER_OFFER: ["عرض من مورد", "Supplier offer"], SUPPLIER_ACCEPT: ["قبول مورد بالسعر المعتمد", "Supplier accepted at approved price"], SUPPLIER_CLARIFY: ["سؤال توضيح من مورد", "Supplier asked a question"],
  SUPPLIER_DECLINE: ["اعتذار مورد", "Supplier declined"], ALL_DECLINED: ["اعتذر جميع الموردين", "All suppliers declined"], CLARIFICATION_ASKED: ["طُلب توضيح", "Clarification requested"],
  CLARIFICATION_ANSWERED: ["أُجيب التوضيح", "Clarification answered"], RESPONSE_DEADLINE_PASSED: ["انتهت مهلة الرد", "Response deadline passed"], OFFER_EXPIRED: ["انتهت صلاحية عرض", "Offer expired"],
  OFFER_SELECTED: ["اختير عرض", "Offer selected"], INITIAL_APPROVED: ["موافقة مبدئية", "Initial approval"], TENDER_AWARDED: ["ترسية مناقصة", "Tender awarded"],
  DELIVERABLE_SUBMITTED: ["سُلّم مخرج", "Deliverable submitted"], CHANGES_REQUESTED: ["طُلبت تعديلات", "Changes requested"], CHECKPOINT_APPROVED: ["اعتُمدت مرحلة", "Stage approved"],
  DELAY_REPORTED: ["أُبلغ عن تأخير", "Delay reported"], OBJECTION: ["اعتراض", "Objection"], OBJECTION_RELEASE: ["حُل الاعتراض بالصرف", "Objection resolved: release"],
  OBJECTION_REDO: ["حُل الاعتراض بإعادة التنفيذ", "Objection resolved: redo"], OBJECTION_REFUND: ["حُل الاعتراض بالاسترداد", "Objection resolved: refund"],
  FINAL_APPROVED: ["موافقة نهائية", "Final approval"], CLOSED: ["أُغلق الطلب", "Request closed"], CANCELLED: ["أُلغي الطلب", "Request cancelled"],
});
export const OFFER_STATUS = m({
  INVITED: ["بانتظار الرد", "Awaiting reply"], SUBMITTED: ["مقدم", "Submitted"], SELECTED: ["مختار", "Selected"], NOT_SELECTED: ["لم يُختر", "Not selected"],
  WITHDRAWN: ["مسحوب", "Withdrawn"], EXPIRED: ["منتهي الصلاحية", "Expired"], DECLINED: ["اعتذر", "Declined"],
});

/** Fallback labels for generic workflow statuses used across admin tables. */
export const GENERIC_STATUS = m({
  ACTIVE: ["نشط", "Active"], SUSPENDED: ["موقوف", "Suspended"], LOCKED: ["مقفل", "Locked"], INVITED: ["مدعو", "Invited"], DISABLED: ["معطل", "Disabled"],
  PENDING: ["قيد الانتظار", "Pending"], PROPOSED: ["مقترح", "Proposed"], APPROVED: ["معتمد", "Approved"], REJECTED: ["مرفوض", "Rejected"], EXPIRED: ["منتهي", "Expired"],
  SUBMITTED: ["مقدم", "Submitted"], CONFIRMED: ["مؤكد", "Confirmed"], FAILED: ["فشل", "Failed"], SENT: ["مرسل", "Sent"], LOGGED: ["مسجل (بلا خادم بريد)", "Logged (no mail server)"],
  OPEN: ["مفتوح", "Open"], DRAFT: ["مسودة", "Draft"], CLOSED: ["مغلق", "Closed"], CHANGES_REQUESTED: ["طُلبت تعديلات", "Changes requested"], PUBLISHED: ["منشور", "Published"], HIDDEN: ["مخفي", "Hidden"],
  ASSIST: ["اقتراح خدمات", "Service suggestion"], COMPARE: ["مقارنة عروض", "Offer comparison"], SUGGESTED: ["مقترح", "Suggested"], ACTED_ON: ["تحول إلى طلب", "Turned into a request"],
});
export const statusLabel = (status: string, l: "ar" | "en") => GENERIC_STATUS[status]?.[l] ?? status;

export const FIXED = {
  pricePending: { ar: "يحدد بعد اكتمال الحصر واعتماد التسعير", en: "To be set after the supplier survey and price approval are complete" },
  noRating: { ar: "لا تقييم بعد — لم ينفذ طلب عبر المنصة", en: "No rating yet — no request has been completed through the platform" },
  noSupplier: { ar: "قيد الإعداد / قيد الاتفاق داخلياً — لا معتمد للطلب بعد", en: "In preparation — no approved supplier available yet" },
  noPromise: { ar: "لا وعد بتصريح أو موافقة رسمية أو نتيجة؛ قرارات الجهات الرسمية لها.", en: "No permit, official approval or outcome is promised; official decisions rest with the authorities." },
  aiDisclosure: { ar: "أنت تتعامل مع مساعد ذكاء اصطناعي. اقتراحاته إرشادية وقابلة للمراجعة، ولا يرسل أو يتعاقد أو يدفع نيابة عنك.", en: "You are talking to an AI assistant. Its suggestions are guidance only and can be reviewed; it never sends, contracts or pays on your behalf." },
} satisfies Record<string, Labeled>;

/** Turns a bilingual label map into <Select> options. */
export const optionsOf = (map: Record<string, Labeled>, l: "ar" | "en") => Object.entries(map).map(([value, v]) => ({ value, label: v[l] }));
