/** UAE IBAN check (AE + 21 digits) with the ISO 13616 mod-97 checksum. Returns the normalised IBAN or null. */
export function ibanValid(raw: string) {
  const iban = raw.replace(/\s+/g, "").toUpperCase();
  if (!/^AE\d{21}$/.test(iban)) return null; // UAE IBAN: AE + 2 check digits + 3 bank code + 16 account
  const moved = iban.slice(4) + iban.slice(0, 4);
  const digits = moved.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rem = 0;
  for (const ch of digits) rem = (rem * 10 + Number(ch)) % 97;
  return rem === 1 ? iban : null;
}
