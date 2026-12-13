export const pdfAllowancesEnabled = process.env.NEXT_PUBLIC_PDF_ALLOWANCES_ENABLED === "true";

// Stay below the hosting request limit without shrinking image-heavy manuals.
export const PDF_PART_BYTES = 4 * 1024 * 1024;
export const MAX_PDF_BYTES = 256 * 1024 * 1024;
