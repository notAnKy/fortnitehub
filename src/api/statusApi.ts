// Fortnite server status, from our cached endpoint (api/status.ts), which reads
// Epic's public status page and login waiting room.

// operational | degraded_performance | partial_outage | major_outage | under_maintenance
export interface ServiceStatus { name: string; status: string }

export interface StatusEvent {
  id: string
  kind: 'incident' | 'maintenance'
  name: string
  impact: string // none | minor | major | critical | maintenance
  status: string // incidents: investigating … resolved; maintenance: scheduled … completed
  start: string
  end: string | null
  link: string | null
  services: string[]
  updates: { status: string; body: string; at: string }[]
}

export interface FortniteStatus {
  updatedAt: string
  services: ServiceStatus[]
  queue: { known: boolean; active: boolean; waitSeconds: number | null }
  events: StatusEvent[] // newest first
}

export const getStatus = async (): Promise<FortniteStatus> => {
  const res = await fetch('/api/status', { signal: AbortSignal.timeout(20_000) })
  if (!res.ok) throw new Error(`Status request failed (${res.status})`)
  return res.json() as Promise<FortniteStatus>
}
