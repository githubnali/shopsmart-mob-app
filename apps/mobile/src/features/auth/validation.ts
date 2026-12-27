/** Rules from the PRD (FR-2). Each function returns an error message, or undefined when the value is fine. */

export function checkFullName(value: string) {
  const length = value.trim().length;
  if (length < 2 || length > 60) return 'Enter your full name';
}

export function checkEmail(value: string) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim())) return 'Enter a valid email, like name@email.com';
}

export function checkPassword(value: string) {
  if (value.length < 8 || !/[a-z]/i.test(value) || !/\d/.test(value)) {
    return 'Use at least 8 characters, with a letter and a number';
  }
}

/** Indian mobile number, as digits only. */
export function checkPhone(value: string) {
  if (!/^[6-9]\d{9}$/.test(value)) return 'Enter a valid 10-digit mobile number';
}

export function checkPostalCode(value: string) {
  if (!/^[a-z0-9][a-z0-9 -]{1,8}[a-z0-9]$/i.test(value.trim())) return 'Enter a valid postal code';
}

/** The login box accepts either an email or a phone number (spaces, dashes and a leading + are fine). */
export function checkEmailOrPhone(value: string) {
  const phone = value.replace(/[\s()-]/g, '');
  if (checkEmail(value) && !/^\+?\d{8,15}$/.test(phone)) return 'Enter a valid email or phone number';
}
