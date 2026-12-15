import type { Benchmark, Finding, Policy, Scan, Stats } from './types'

import { demoApi } from './demo'

export const demoMode = import.meta.env.MODE === 'demo'
export const API =
  import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1'

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options?.headers },
  })
  if (!response.ok) {
    const body = await response
      .json()
      .catch(() => ({ detail: response.statusText }))
    throw new Error(body.detail || 'Request failed')
  }
  return response.json()
}

const liveApi = {
  stats: () => request<Stats>('/stats'),
  benchmark: (baseline: string, protectedId: string) =>
    request<Benchmark>(
      `/benchmark?baseline_id=${baseline}&protected_id=${protectedId}`,
    ),
  scans: () => request<Scan[]>('/scans?limit=100'),
  scan: (id: string) => request<Scan>(`/scans/${id}`),
  findings: (id: string) =>
    request<Finding[]>(`/findings?scan_id=${encodeURIComponent(id)}`),
  createScan: (protectedMode: boolean) =>
    request<Scan>('/scans', {
      method: 'POST',
      body: JSON.stringify({ protected: protectedMode }),
    }),
  cancelScan: (id: string) =>
    request<Scan>(`/scans/${id}/cancel`, { method: 'POST' }),
  policy: () => request<Policy>('/policies/default'),
  savePolicy: (policy: Policy) =>
    request<Policy>('/policies/default', {
      method: 'PUT',
      body: JSON.stringify({ enabled: policy.enabled, config: policy.config }),
    }),
  reportUrl: (id: string, format: 'html' | 'json' | 'pdf') =>
    `${API}/reports/${id}.${format}`,
}

export const api: typeof liveApi = demoMode ? demoApi : liveApi
