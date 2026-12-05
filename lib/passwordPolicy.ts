export const PASSWORD_POLICY_MESSAGE =
  'Password must be at least 10 characters long and include at least one uppercase letter, one lowercase letter, and one number.';

/**
 * Validates password complexity for both staff and tenant accounts.
 * Returns an error message string if invalid, or null if valid.
 */
export function validatePasswordStrength(password: unknown): string | null {
  if (typeof password !== 'string' || password.length < 10) {
    return PASSWORD_POLICY_MESSAGE;
  }
  if (!/[A-Z]/.test(password)) {
    return PASSWORD_POLICY_MESSAGE;
  }
  if (!/[a-z]/.test(password)) {
    return PASSWORD_POLICY_MESSAGE;
  }
  if (!/[0-9]/.test(password)) {
    return PASSWORD_POLICY_MESSAGE;
  }
  return null;
}
