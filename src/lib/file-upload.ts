/**
 * Browser-side résumé PDF upload.
 *
 * PDFs up to 4 MB go through this site (`/api/admin/upload-resume`), so the
 * upload works on networks that block *.supabase.co. Larger PDFs (up to 10 MB)
 * exceed Vercel's request-body limit and go straight to Supabase Storage with a
 * server-issued signed URL.
 */
import { RESUME_MAX_BYTES, RESUME_SAME_ORIGIN_MAX_BYTES } from '@/constants/uploads'
import { getFileUploadUrl } from '@/server/functions/admin/uploads'
import type { FileAsset } from '@/types'

export class FileUploadError extends Error {}

const MAX_FILENAME_CHARS = 200

function normalizeFilename(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return 'resume.pdf'
  if (trimmed.length <= MAX_FILENAME_CHARS) return trimmed
  const hasPdf = /\.pdf$/i.test(trimmed)
  const base = hasPdf ? trimmed.slice(0, -4) : trimmed
  return `${base.slice(0, MAX_FILENAME_CHARS - 4).trimEnd() || 'resume'}.pdf`
}

interface Target {
  path: string
  publicUrl: string
  filename?: string
}

function send(
  method: 'POST' | 'PUT',
  url: string,
  file: File,
  headers: Record<string, string>,
  onProgress: ((fraction: number) => void) | undefined,
  networkError: string,
): Promise<XMLHttpRequest> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open(method, url)
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value)
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total)
    }
    xhr.onload = () => resolve(xhr)
    xhr.onerror = () => reject(new FileUploadError(networkError))
    xhr.send(file)
  })
}

/** Same-origin upload through the admin-only server route. */
async function uploadViaSite(file: File, filename: string, onProgress?: (fraction: number) => void): Promise<Target> {
  const xhr = await send(
    'POST',
    '/api/admin/upload-resume',
    file,
    { 'content-type': 'application/pdf', 'x-file-name': encodeURIComponent(filename) },
    onProgress,
    'Network error while uploading. Check your connection.',
  )
  let body: { path?: string; publicUrl?: string; filename?: string; error?: string } = {}
  try {
    body = JSON.parse(xhr.responseText) as typeof body
  } catch {
    // Non-JSON error page; fall through to the generic message.
  }
  if (xhr.status >= 200 && xhr.status < 300 && body.path && body.publicUrl) {
    return { path: body.path, publicUrl: body.publicUrl, filename: body.filename }
  }
  throw new FileUploadError(body.error ?? 'Upload failed. Please try again.')
}

/** Direct upload to Supabase Storage with a signed URL (files over 4 MB). */
async function uploadDirect(file: File, filename: string, onProgress?: (fraction: number) => void): Promise<Target> {
  const target = await getFileUploadUrl({ data: { filename } })
  const xhr = await send(
    'PUT',
    target.uploadUrl,
    file,
    { 'content-type': 'application/pdf' },
    onProgress,
    'Upload failed. PDFs over 4 MB upload straight to storage, which some networks block. Try a PDF under 4 MB or another network.',
  )
  if (xhr.status < 200 || xhr.status >= 300) throw new FileUploadError('Upload failed. Please try again.')
  return { path: target.path, publicUrl: target.publicUrl, filename }
}

export async function uploadPdf(file: File, onProgress?: (fraction: number) => void): Promise<FileAsset> {
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    throw new FileUploadError('Upload a PDF file.')
  }
  if (file.size > RESUME_MAX_BYTES) throw new FileUploadError('Keep the PDF under 10 MB.')

  const filename = normalizeFilename(file.name)
  const target =
    file.size <= RESUME_SAME_ORIGIN_MAX_BYTES
      ? await uploadViaSite(file, filename, onProgress)
      : await uploadDirect(file, filename, onProgress)

  return {
    url: target.publicUrl,
    filename: normalizeFilename(target.filename ?? filename),
    bytes: file.size,
    publicId: target.path,
    uploadedAt: new Date().toISOString(),
  }
}
