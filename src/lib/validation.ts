export function validateRequired(value: string, label: string): string | null {
  if (!value || !value.trim()) return `${label} is required.`;
  return null;
}

/** "+91 98765 43210", "09876543210" and "9876543210" are the same number: the last 10 digits. */
export function phoneDigits(value: string): string {
  return value.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
}

export function validateIndianPhone(value: string): string | null {
  if (!/^[6-9]\d{9}$/.test(phoneDigits(value))) {
    return "Enter a valid 10-digit Indian mobile number.";
  }
  return null;
}

export function validateEmail(value: string, required = false): string | null {
  if (!value.trim()) return required ? "Email address is required." : null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) {
    return "Enter a valid email address.";
  }
  return null;
}

export function validateUrl(value: string, required = true): string | null {
  if (!value.trim()) return required ? "URL is required." : null;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "URL must start with https:// or http://";
    }
    return null;
  } catch {
    return "Enter a valid URL (e.g. https://...).";
  }
}

export function validateNumberRange(
  value: number,
  min: number,
  max: number,
  label: string
): string | null {
  if (Number.isNaN(value) || value < min || value > max) {
    return `${label} must be between ${min} and ${max}.`;
  }
  return null;
}

/** The student already registered with this phone or email, if any. */
export function findDuplicateStudent<T extends { _id: string; phone: string; email: string }>(
  students: T[],
  phone: string,
  email: string,
  exceptId?: string
): T | undefined {
  const digits = phoneDigits(phone);
  const mail = email.trim().toLowerCase();
  return students.find(
    (s) =>
      s._id !== exceptId &&
      ((digits !== "" && phoneDigits(s.phone) === digits) || (mail !== "" && s.email.toLowerCase() === mail))
  );
}
