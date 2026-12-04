/**
 * Minimal, lazy loader for YouTube's official IFrame Player API.
 * Nothing is fetched until `loadYouTubeIframeApi()` is called (on a visitor's
 * click), so pages pay no third-party cost up front. Browser-only.
 */

export const YT_STATE = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 } as const

export interface YTPlayer {
  playVideo: () => void
  pauseVideo: () => void
  stopVideo: () => void
  seekTo: (seconds: number, allowSeekAhead: boolean) => void
  mute: () => void
  unMute: () => void
  isMuted: () => boolean
  getCurrentTime: () => number
  getDuration: () => number
  getPlayerState: () => number
  destroy: () => void
}

interface YTPlayerOptions {
  videoId: string
  host?: string
  width?: number | string
  height?: number | string
  playerVars?: Record<string, string | number>
  events?: {
    onReady?: (event: { target: YTPlayer }) => void
    onStateChange?: (event: { data: number; target: YTPlayer }) => void
    onError?: (event: { data: number; target: YTPlayer }) => void
  }
}

export interface YTNamespace {
  Player: new (element: HTMLElement, options: YTPlayerOptions) => YTPlayer
}

declare global {
  interface Window {
    YT?: YTNamespace
    onYouTubeIframeAPIReady?: () => void
  }
}

const API_SRC = 'https://www.youtube.com/iframe_api'

let pending: Promise<YTNamespace> | null = null
/** Bumped on every new load attempt; a failed attempt only cleans up if it is still the current one. */
let attempt = 0

/**
 * Loads the API once; rejects after `timeoutMs` or on a script error. A failed
 * attempt removes its `<script>` and callback (only while it is still the
 * current attempt), so a retry inserts a fresh script and a late error from an
 * old attempt cannot cancel a newer one.
 */
export function loadYouTubeIframeApi(timeoutMs = 15000): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (pending) return pending

  const id = ++attempt
  pending = new Promise<YTNamespace>((resolve, reject) => {
    let settled = false
    let script: HTMLScriptElement | null = null
    const previous = window.onYouTubeIframeAPIReady

    const ready = () => {
      previous?.()
      if (settled) return
      if (window.YT?.Player) {
        settled = true
        window.clearTimeout(timer)
        // Later calls short-circuit on window.YT.
        if (id === attempt) pending = null
        resolve(window.YT)
      } else fail('YouTube player unavailable')
    }

    const fail = (reason: string) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      if (id === attempt) {
        pending = null
        if (script) {
          script.onerror = null
          script.remove()
        }
        if (window.onYouTubeIframeAPIReady === ready) window.onYouTubeIframeAPIReady = previous
      }
      reject(new Error(reason))
    }

    const timer = window.setTimeout(() => fail('YouTube player timed out'), timeoutMs)
    window.onYouTubeIframeAPIReady = ready
    if (!document.querySelector(`script[src="${API_SRC}"]`)) {
      const element = document.createElement('script')
      element.src = API_SRC
      element.async = true
      element.onerror = () => fail('YouTube player failed to load')
      script = element
      document.head.appendChild(element)
    }
  })
  return pending
}

/** "3:07", "1:02:09". */
export function formatTrackTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}
