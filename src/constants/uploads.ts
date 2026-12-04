/** Largest résumé PDF the admin can upload. */
export const RESUME_MAX_BYTES = 10 * 1024 * 1024

/**
 * Largest résumé PDF sent through this site's own upload route. Vercel caps
 * function request bodies at 4.5 MB; bigger files go straight to Storage.
 */
export const RESUME_SAME_ORIGIN_MAX_BYTES = 4 * 1024 * 1024
