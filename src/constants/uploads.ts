/** Largest résumé PDF the admin can upload. */
export const RESUME_MAX_BYTES = 10 * 1024 * 1024

/**
 * Largest résumé PDF sent through this site's own upload route. Vercel caps
 * function request bodies at 4.5 MB; bigger files go straight to Storage.
 */
export const RESUME_SAME_ORIGIN_MAX_BYTES = 4 * 1024 * 1024

/** Matches `fileAssetSchema.shape.filename` max length (UTF-16 code units). */
export const RESUME_FILENAME_MAX_LENGTH = 200

/** Caps a PDF filename to 200 UTF-16 code units without splitting surrogate pairs. */
export function normalizePdfFilename(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return 'resume.pdf'
  if (trimmed.length <= RESUME_FILENAME_MAX_LENGTH) return trimmed
  const base = trimmed.replace(/\.pdf$/i, '')
  const maxBase = RESUME_FILENAME_MAX_LENGTH - 4
  let out = ''
  for (const ch of base) {
    if (out.length + ch.length > maxBase) break
    out += ch
  }
  return `${out.trimEnd() || 'resume'}.pdf`
}
