/**
 * Works out which front a request is for. Server-only.
 *
 * Contract: `resolveFront()` never throws for an unknown host; it answers Main.
 */
import { MAIN_FRONT_INFO } from '@/lib/fronts'
import type { FrontInfo } from '@/lib/fronts'

export interface ResolvedFront {
  info: FrontInfo
}

export async function resolveFront(): Promise<ResolvedFront> {
  return { info: MAIN_FRONT_INFO }
}
