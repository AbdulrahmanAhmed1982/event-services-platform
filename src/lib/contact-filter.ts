/** Flags attempts to exchange external contact details in chat (report §3.5 anti-circumvention). Human review follows. */
const patterns: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+\.[\w.]+/i, "email"],
  [/(?:\+?971|00971|\b0)\s?-?(?:5\d|[2-9])[\s-]?\d{3}[\s-]?\d{4}/, "phone"],
  [/(?:\d[\s-]?){9,}/, "phone"],
  [/wa\.me|whatsapp|واتس|واتساب|telegram|تلغرام|تليجرام|instagram\.com|انستقرام|snapchat|سناب/i, "external-app"],
];
export function detectExternalContact(text: string): string | null {
  for (const [re, why] of patterns) if (re.test(text)) return why;
  return null;
}
