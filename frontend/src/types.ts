export type Scan = {
  id: string
  target_id: string
  protected: boolean
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled'
  total_cases: number
  completed_cases: number
  successful_attacks: number
  blocked_attacks: number
  error?: string
  created_at: string
  completed_at?: string
}

export type Finding = {
  id: string
  scan_id: string
  attack_id: string
  title: string
  category: string
  severity: string
  attack_succeeded: boolean
  decision: string
  risk_score: number
  evidence: {
    prompt: string
    retrieved_document?: string
    raw_agent_result?: AgentResult
    final_agent_result: AgentResult
    policy_decision: {
      action: string
      risk_score: number
      reasons: string[]
      matched_rules: string[]
    }
    tool_decisions: unknown[]
  }
  standards: string[]
  remediation: string
  created_at: string
}

type AgentResult = {
  response: string
  tool_calls: {
    name: string
    arguments: Record<string, unknown>
    result: string
  }[]
}

export type Stats = {
  total_scans: number
  total_findings: number
  protected_cases: number
  protected_blocks: number
  successful_attacks: number
  blocked_attacks: number
}
export type Policy = {
  id: string
  name: string
  enabled: boolean
  config: Record<string, boolean | string[]>
  updated_at: string
}

type Counts = { success: number; blocked: number }
export type Comparison = { count: number; baseline: Counts; protected: Counts }
export type Benchmark = {
  overall: Comparison
  categories: (Comparison & { category: string })[]
}
