/**
 * Austrian Federal Fiscal Code (BAO § 132 Abs. 1) & Commercial Code (UGB § 212)
 * Accounting & Invoice Retention Helpers.
 *
 * Books, records, and accounting receipts must be preserved for 7 years
 * calculated from the end of the respective calendar year in which the entry arose.
 */

export const BAO_RETENTION_YEARS = 7;

export interface BaoRetentionStatus {
  protected: boolean;
  retainUntil: string;
  fiscalYear: number;
}

/**
 * Evaluates whether an accounting invoice/voucher is still inside the mandatory
 * Austrian 7-year statutory retention period (BAO § 132).
 */
export function getBaoRetentionStatus(
  createdAt: Date | string | null | undefined,
  referenceDate: Date = new Date()
): BaoRetentionStatus {
  const parsed = createdAt ? new Date(createdAt) : referenceDate;
  const effectiveDate = Number.isNaN(parsed.getTime()) ? referenceDate : parsed;
  const fiscalYear = effectiveDate.getUTCFullYear();
  const retentionEndYear = fiscalYear + BAO_RETENTION_YEARS;
  const retentionEnd = new Date(Date.UTC(retentionEndYear, 11, 31, 23, 59, 59, 999));

  return {
    protected: referenceDate.getTime() <= retentionEnd.getTime(),
    retainUntil: `${retentionEndYear}-12-31`,
    fiscalYear,
  };
}
