const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const AADHAAR_RE = /(?<!\d)\d{4}[\s-]\d{4}[\s-]\d{4}(?!\d)|(?<!\d)\d{12}(?!\d)/g;
const PAN_RE = /\b[A-Z]{5}\d{4}[A-Z]\b/g;
const PHONE_RE = /(?<!\d)(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?!\d)|(?<!\d)(?:\+91[\s-]?)?\d{4}[\s-]?\d{2}[\s-]?\d{2}[\s-]?\d{2}(?!\d)/g;

/**
 * Redacts common personal identifiers (emails, phone numbers, Aadhaar/PAN IDs)
 * before storing anonymized queries in query_logs.
 */
export function redactQueryPii(text: string): string {
  return text
    .replace(EMAIL_RE, "[email]")
    .replace(AADHAAR_RE, "[id]")
    .replace(PAN_RE, "[id]")
    .replace(PHONE_RE, "[phone]")
    .trim()
    .slice(0, 500);
}
