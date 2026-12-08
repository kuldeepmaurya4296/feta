export function validateRequired(value: string, label: string): string | null {
  if (!value || !value.trim()) return `${label} is required.`;
  return null;
}

export function validateIndianPhone(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  const normalized = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  if (normalized.length !== 10 || !/^[6-9]\d{9}$/.test(normalized)) {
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
