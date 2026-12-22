"use client";

import Link from "next/link";
import { PRIVACY_POLICY_VERSION } from "@/data";
import type { StudentConsent } from "@/data/types";

/** Builds the consent record saved with the student (DPDP Act). */
export function makeConsent(recordedBy: StudentConsent["recordedBy"], marketing = false): StudentConsent {
  return { acceptedAt: new Date().toISOString(), policyVersion: PRIVACY_POLICY_VERSION, recordedBy, marketing };
}

/**
 * Agreement to the terms and privacy policy, needed before a student record is made.
 * `staff` wording is for the centre, where the student agrees in person.
 */
export function ConsentCheckbox({
  id,
  checked,
  onChange,
  error,
  staff = false,
}: {
  id: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  error?: string;
  staff?: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="mt-0.5 h-4 w-4 shrink-0 accent-teal-600"
        />
        <span>
          {staff ? "The student has read and agreed to the " : "I agree to the "}
          <Link href="/terms" target="_blank" className="font-semibold text-teal-600 hover:underline">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" target="_blank" className="font-semibold text-teal-600 hover:underline">
            Privacy Policy
          </Link>
          {staff ? ", and to FETA keeping their details for admission." : ", and to FETA keeping my details for admission and classes."}
        </span>
      </label>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
