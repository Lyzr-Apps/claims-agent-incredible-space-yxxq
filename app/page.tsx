'use client'

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { cn } from '@/lib/utils'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Progress } from '@/components/ui/progress'

import {
  FiSend,
  FiFileText,
  FiSearch,
  FiChevronRight,
  FiCheckCircle,
  FiClock,
  FiAlertCircle,
  FiXCircle,
  FiPlus,
  FiHome,
  FiActivity,
  FiUser,
  FiDollarSign,
  FiClipboard,
  FiMessageSquare,
  FiRefreshCw,
  FiArrowRight,
  FiLoader,
  FiInfo,
  FiChevronDown,
  FiHash,
  FiShield,
  FiEye,
} from 'react-icons/fi'
import {
  HiOutlineClipboardList,
  HiOutlineDocumentText,
  HiOutlineStatusOnline,
} from 'react-icons/hi'

// ===== TYPES =====

interface ClaimRecord {
  id: string
  patientName: string
  date: string
  payer: string
  amount: string
  status: 'Approved' | 'Pending' | 'Denied' | 'In Review' | 'Submitted'
}

interface ClaimData {
  patient_name?: string
  date_of_birth?: string
  member_id?: string
  payer_name?: string
  plan_type?: string
  group_number?: string
  diagnosis_codes?: string[]
  procedure_codes?: string[]
  provider_npi?: string
  facility_name?: string
  date_of_service?: string
  total_charges?: string
  claim_reference?: string
  status?: string
}

interface ClaimInfo {
  claim_reference?: string
  patient_name?: string
  status?: string
  payer_name?: string
  denial_codes?: string[]
  corrective_actions?: string[]
  timeline_estimate?: string
  next_steps?: string[]
}

interface ChatMessage {
  role: 'user' | 'agent'
  content: string
  timestamp: string
}

// ===== CONSTANTS =====

const CLAIM_SUBMISSION_AGENT_ID = '69a01d8e73b2968d073613a9'
const CLAIMS_STATUS_AGENT_ID = '69a01d8e73b2968d073613ab'

const INITIAL_CLAIMS: ClaimRecord[] = [
  { id: 'CLM-2024-001', patientName: 'Sarah Johnson', date: '2024-01-15', payer: 'Blue Cross Blue Shield', amount: '$2,450.00', status: 'Approved' },
  { id: 'CLM-2024-002', patientName: 'Michael Chen', date: '2024-01-18', payer: 'Aetna', amount: '$1,875.50', status: 'Pending' },
  { id: 'CLM-2024-003', patientName: 'Emily Rodriguez', date: '2024-01-20', payer: 'UnitedHealthcare', amount: '$3,200.00', status: 'Denied' },
  { id: 'CLM-2024-004', patientName: 'James Wilson', date: '2024-01-22', payer: 'Cigna', amount: '$950.00', status: 'In Review' },
  { id: 'CLM-2024-005', patientName: 'Lisa Park', date: '2024-01-25', payer: 'Humana', amount: '$1,600.75', status: 'Approved' },
  { id: 'CLM-2024-006', patientName: 'Robert Davis', date: '2024-01-28', payer: 'Medicare', amount: '$4,125.00', status: 'Pending' },
]

const AGENTS = [
  { id: CLAIM_SUBMISSION_AGENT_ID, name: 'Claim Submission Guide', purpose: 'Guided claim submission via conversational flow' },
  { id: CLAIMS_STATUS_AGENT_ID, name: 'Claims Status Agent', purpose: 'Claim status lookup and denial management' },
]

// ===== HELPERS =====

function getStatusBadgeClasses(status: string): string {
  switch (status) {
    case 'Approved':
      return 'bg-green-100 text-green-800 border-green-200'
    case 'Pending':
      return 'bg-amber-100 text-amber-800 border-amber-200'
    case 'Denied':
      return 'bg-red-100 text-red-800 border-red-200'
    case 'In Review':
      return 'bg-blue-100 text-blue-800 border-blue-200'
    case 'Submitted':
      return 'bg-purple-100 text-purple-800 border-purple-200'
    default:
      return 'bg-gray-100 text-gray-800 border-gray-200'
  }
}

function getStatusIcon(status: string) {
  switch (status) {
    case 'Approved':
      return <FiCheckCircle className="w-3.5 h-3.5" />
    case 'Pending':
      return <FiClock className="w-3.5 h-3.5" />
    case 'Denied':
      return <FiXCircle className="w-3.5 h-3.5" />
    case 'In Review':
      return <FiEye className="w-3.5 h-3.5" />
    case 'Submitted':
      return <FiArrowRight className="w-3.5 h-3.5" />
    default:
      return <FiInfo className="w-3.5 h-3.5" />
  }
}

function parseAgentResponse(result: any): any {
  if (!result?.success) return null
  let parsed: any
  const raw = result?.response?.result
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw)
    } catch {
      parsed = { response: raw }
    }
  } else if (raw && typeof raw === 'object') {
    parsed = raw
  } else {
    parsed = { response: result?.response?.message || 'Processing your request...' }
  }
  return parsed
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## '))
          return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# '))
          return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* '))
          return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line))
          return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">{part}</strong>
    ) : (
      part
    )
  )
}

function getNowTimestamp(): string {
  return new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
}

// ===== INLINE COMPONENTS =====

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 px-4 py-3">
      <div className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '0ms' }} />
      <div className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '150ms' }} />
      <div className="w-2 h-2 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: '300ms' }} />
    </div>
  )
}

function StatCard({ title, value, icon, accent }: { title: string; value: string | number; icon: React.ReactNode; accent?: string }) {
  return (
    <Card className={cn('shadow-sm border border-border/30 transition-all duration-300 hover:shadow-md', accent)}>
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-sans font-medium text-muted-foreground uppercase tracking-wider">{title}</p>
            <p className="text-2xl font-serif font-bold mt-1">{value}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
            {icon}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function ClaimSummaryField({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex justify-between items-start py-1.5">
      <span className="text-xs font-sans text-muted-foreground">{label}</span>
      <span className="text-xs font-sans font-medium text-right max-w-[60%] break-words">
        {value || <span className="text-muted-foreground/50 italic">Not yet collected</span>}
      </span>
    </div>
  )
}

function ClaimSummaryPanel({ claimData, currentStep, isComplete }: { claimData: ClaimData | null; currentStep: string; isComplete: boolean }) {
  const steps = ['Patient Information', 'Insurance Details', 'Diagnosis & Procedure', 'Provider Details', 'Review & Submit']
  const currentStepIndex = steps.findIndex(s => currentStep?.toLowerCase()?.includes(s.toLowerCase().split(' ')[0].toLowerCase()))
  const progress = isComplete ? 100 : claimData ? Math.max(((currentStepIndex + 1) / steps.length) * 100, 20) : 0

  return (
    <div className="h-full flex flex-col">
      <div className="p-4 border-b border-border/30">
        <h3 className="font-serif font-semibold text-base flex items-center gap-2">
          <FiClipboard className="w-4 h-4 text-primary" />
          Claim Summary
        </h3>
        {claimData && (
          <div className="mt-3">
            <div className="flex items-center justify-between text-xs font-sans text-muted-foreground mb-1">
              <span>Progress</span>
              <span>{Math.round(progress)}%</span>
            </div>
            <Progress value={progress} className="h-1.5" />
          </div>
        )}
        {isComplete && (
          <div className="mt-3 p-2.5 rounded-lg bg-green-50 border border-green-200 flex items-center gap-2">
            <FiCheckCircle className="w-4 h-4 text-green-600 flex-shrink-0" />
            <span className="text-xs font-sans font-medium text-green-800">Claim submitted successfully</span>
          </div>
        )}
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-4">
          {/* Patient Info */}
          <div>
            <h4 className="text-xs font-sans font-semibold text-primary uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <FiUser className="w-3 h-3" />
              Patient Information
            </h4>
            <div className="bg-background/60 rounded-lg p-3 space-y-0.5">
              <ClaimSummaryField label="Patient Name" value={claimData?.patient_name} />
              <ClaimSummaryField label="Date of Birth" value={claimData?.date_of_birth} />
              <ClaimSummaryField label="Member ID" value={claimData?.member_id} />
            </div>
          </div>

          {/* Insurance Details */}
          <div>
            <h4 className="text-xs font-sans font-semibold text-primary uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <FiShield className="w-3 h-3" />
              Insurance Details
            </h4>
            <div className="bg-background/60 rounded-lg p-3 space-y-0.5">
              <ClaimSummaryField label="Payer" value={claimData?.payer_name} />
              <ClaimSummaryField label="Plan Type" value={claimData?.plan_type} />
              <ClaimSummaryField label="Group Number" value={claimData?.group_number} />
            </div>
          </div>

          {/* Diagnosis & Procedure */}
          <div>
            <h4 className="text-xs font-sans font-semibold text-primary uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <FiHash className="w-3 h-3" />
              Diagnosis & Procedure Codes
            </h4>
            <div className="bg-background/60 rounded-lg p-3 space-y-2">
              <div>
                <span className="text-xs font-sans text-muted-foreground">Diagnosis Codes</span>
                <div className="flex flex-wrap gap-1 mt-1">
                  {Array.isArray(claimData?.diagnosis_codes) && claimData.diagnosis_codes.length > 0 ? (
                    claimData.diagnosis_codes.map((code, idx) => (
                      <Badge key={idx} variant="outline" className="text-xs font-mono">{code}</Badge>
                    ))
                  ) : (
                    <span className="text-xs text-muted-foreground/50 italic">Not yet collected</span>
                  )}
                </div>
              </div>
              <div>
                <span className="text-xs font-sans text-muted-foreground">Procedure Codes</span>
                <div className="flex flex-wrap gap-1 mt-1">
                  {Array.isArray(claimData?.procedure_codes) && claimData.procedure_codes.length > 0 ? (
                    claimData.procedure_codes.map((code, idx) => (
                      <Badge key={idx} variant="outline" className="text-xs font-mono">{code}</Badge>
                    ))
                  ) : (
                    <span className="text-xs text-muted-foreground/50 italic">Not yet collected</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Provider Info */}
          <div>
            <h4 className="text-xs font-sans font-semibold text-primary uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <FiActivity className="w-3 h-3" />
              Provider Information
            </h4>
            <div className="bg-background/60 rounded-lg p-3 space-y-0.5">
              <ClaimSummaryField label="Provider NPI" value={claimData?.provider_npi} />
              <ClaimSummaryField label="Facility" value={claimData?.facility_name} />
              <ClaimSummaryField label="Date of Service" value={claimData?.date_of_service} />
            </div>
          </div>

          {/* Financial */}
          <div>
            <h4 className="text-xs font-sans font-semibold text-primary uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <FiDollarSign className="w-3 h-3" />
              Financial Details
            </h4>
            <div className="bg-background/60 rounded-lg p-3 space-y-0.5">
              <ClaimSummaryField label="Total Charges" value={claimData?.total_charges} />
              <ClaimSummaryField label="Claim Reference" value={claimData?.claim_reference} />
              <ClaimSummaryField label="Status" value={claimData?.status} />
            </div>
          </div>
        </div>
      </ScrollArea>
    </div>
  )
}

function AgentInfoPanel({ activeAgentId }: { activeAgentId: string | null }) {
  return (
    <Card className="shadow-sm border border-border/30">
      <CardContent className="p-4">
        <h4 className="text-xs font-sans font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
          <HiOutlineStatusOnline className="w-3.5 h-3.5" />
          Agent Status
        </h4>
        <div className="space-y-2">
          {AGENTS.map((agent) => (
            <div
              key={agent.id}
              className={cn(
                'flex items-center gap-2.5 p-2 rounded-md transition-all duration-200',
                activeAgentId === agent.id ? 'bg-primary/10' : 'bg-transparent'
              )}
            >
              <div className={cn(
                'w-2 h-2 rounded-full flex-shrink-0 transition-colors',
                activeAgentId === agent.id ? 'bg-green-500 animate-pulse' : 'bg-muted-foreground/30'
              )} />
              <div className="min-w-0">
                <p className="text-xs font-sans font-medium truncate">{agent.name}</p>
                <p className="text-[10px] font-sans text-muted-foreground truncate">{agent.purpose}</p>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

// ===== ERROR BOUNDARY =====

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ===== MAIN PAGE =====

export default function Page() {
  // --- Global State ---
  const [activeScreen, setActiveScreen] = useState<'dashboard' | 'submit' | 'tracker'>('dashboard')
  const [claims, setClaims] = useState<ClaimRecord[]>(INITIAL_CLAIMS)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  // --- Submission Chat State ---
  const [submitSessionId] = useState(() => `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`)
  const [submitMessages, setSubmitMessages] = useState<ChatMessage[]>([])
  const [submitInput, setSubmitInput] = useState('')
  const [submitLoading, setSubmitLoading] = useState(false)
  const [claimData, setClaimData] = useState<ClaimData | null>(null)
  const [currentStep, setCurrentStep] = useState('')
  const [isComplete, setIsComplete] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const submitChatEndRef = useRef<HTMLDivElement>(null)

  // --- Tracker State ---
  const [trackerSessionId] = useState(() => `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`)
  const [trackerMessages, setTrackerMessages] = useState<ChatMessage[]>([])
  const [trackerInput, setTrackerInput] = useState('')
  const [trackerLoading, setTrackerLoading] = useState(false)
  const [trackerClaimInfo, setTrackerClaimInfo] = useState<ClaimInfo | null>(null)
  const [trackerQueryType, setTrackerQueryType] = useState('')
  const [trackerError, setTrackerError] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedClaim, setSelectedClaim] = useState<ClaimRecord | null>(null)
  const trackerChatEndRef = useRef<HTMLDivElement>(null)

  // --- Auto-scroll chat ---
  useEffect(() => {
    submitChatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [submitMessages, submitLoading])

  useEffect(() => {
    trackerChatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [trackerMessages, trackerLoading])

  // --- Computed Values ---
  const stats = useMemo(() => {
    const total = claims.length
    const approved = claims.filter(c => c.status === 'Approved').length
    const pending = claims.filter(c => c.status === 'Pending' || c.status === 'In Review' || c.status === 'Submitted').length
    const denied = claims.filter(c => c.status === 'Denied').length
    return { total, approved, pending, denied }
  }, [claims])

  const filteredClaims = useMemo(() => {
    let result = claims
    if (statusFilter !== 'All') {
      result = result.filter(c => c.status === statusFilter)
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      result = result.filter(c =>
        c.id.toLowerCase().includes(q) ||
        c.patientName.toLowerCase().includes(q) ||
        c.payer.toLowerCase().includes(q)
      )
    }
    return result
  }, [claims, statusFilter, searchQuery])

  // --- Claim Submission Agent ---
  const handleSubmitMessage = useCallback(async (message: string) => {
    if (!message.trim()) return
    setSubmitInput('')
    setSubmitError('')
    setSubmitMessages(prev => [...prev, { role: 'user', content: message.trim(), timestamp: getNowTimestamp() }])
    setSubmitLoading(true)
    setActiveAgentId(CLAIM_SUBMISSION_AGENT_ID)

    try {
      const result = await callAIAgent(message.trim(), CLAIM_SUBMISSION_AGENT_ID, { session_id: submitSessionId })
      const parsed = parseAgentResponse(result)

      if (parsed) {
        const agentMessage = parsed?.response || result?.response?.message || 'Processing your request...'
        setSubmitMessages(prev => [...prev, { role: 'agent', content: agentMessage, timestamp: getNowTimestamp() }])

        if (parsed?.claim_data) {
          setClaimData(prev => ({ ...prev, ...parsed.claim_data }))
        }
        if (parsed?.current_step) {
          setCurrentStep(parsed.current_step)
        }
        if (parsed?.is_complete) {
          setIsComplete(true)
          // Add to claims list
          const newClaim: ClaimRecord = {
            id: parsed?.claim_data?.claim_reference || `CLM-${Date.now().toString().slice(-6)}`,
            patientName: parsed?.claim_data?.patient_name || claimData?.patient_name || 'Unknown',
            date: new Date().toISOString().split('T')[0],
            payer: parsed?.claim_data?.payer_name || claimData?.payer_name || 'Unknown',
            amount: parsed?.claim_data?.total_charges || claimData?.total_charges || '$0.00',
            status: 'Submitted',
          }
          setClaims(prev => [newClaim, ...prev])
        }
      } else {
        setSubmitMessages(prev => [...prev, { role: 'agent', content: 'Sorry, I encountered an error. Please try again.', timestamp: getNowTimestamp() }])
        setSubmitError('Failed to get a response from the agent.')
      }
    } catch (err) {
      setSubmitMessages(prev => [...prev, { role: 'agent', content: 'Sorry, something went wrong. Please try again.', timestamp: getNowTimestamp() }])
      setSubmitError('Network error. Please check your connection.')
    } finally {
      setSubmitLoading(false)
      setActiveAgentId(null)
    }
  }, [submitSessionId, claimData])

  const startNewClaim = useCallback(() => {
    setSubmitMessages([])
    setClaimData(null)
    setCurrentStep('')
    setIsComplete(false)
    setSubmitError('')
    handleSubmitMessage('I want to submit a new healthcare claim. Please guide me through the process.')
  }, [handleSubmitMessage])

  // --- Tracker Agent ---
  const handleTrackerMessage = useCallback(async (message: string) => {
    if (!message.trim()) return
    setTrackerInput('')
    setTrackerError('')
    setTrackerMessages(prev => [...prev, { role: 'user', content: message.trim(), timestamp: getNowTimestamp() }])
    setTrackerLoading(true)
    setActiveAgentId(CLAIMS_STATUS_AGENT_ID)

    try {
      const result = await callAIAgent(message.trim(), CLAIMS_STATUS_AGENT_ID, { session_id: trackerSessionId })
      const parsed = parseAgentResponse(result)

      if (parsed) {
        const agentMessage = parsed?.response || result?.response?.message || 'Processing your request...'
        setTrackerMessages(prev => [...prev, { role: 'agent', content: agentMessage, timestamp: getNowTimestamp() }])

        if (parsed?.claim_info) {
          setTrackerClaimInfo(parsed.claim_info)
        }
        if (parsed?.query_type) {
          setTrackerQueryType(parsed.query_type)
        }
      } else {
        setTrackerMessages(prev => [...prev, { role: 'agent', content: 'Sorry, I encountered an error. Please try again.', timestamp: getNowTimestamp() }])
        setTrackerError('Failed to get a response from the agent.')
      }
    } catch (err) {
      setTrackerMessages(prev => [...prev, { role: 'agent', content: 'Sorry, something went wrong. Please try again.', timestamp: getNowTimestamp() }])
      setTrackerError('Network error. Please check your connection.')
    } finally {
      setTrackerLoading(false)
      setActiveAgentId(null)
    }
  }, [trackerSessionId])

  const checkClaimStatus = useCallback((claimId: string) => {
    handleTrackerMessage(`Check the status of claim ${claimId}`)
  }, [handleTrackerMessage])

  // ===== RENDER =====

  const navItems = [
    { key: 'dashboard' as const, label: 'Dashboard', icon: <FiHome className="w-4 h-4" /> },
    { key: 'submit' as const, label: 'Submit New Claim', icon: <FiPlus className="w-4 h-4" /> },
    { key: 'tracker' as const, label: 'Claims Tracker', icon: <FiSearch className="w-4 h-4" /> },
  ]

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background text-foreground flex">
        {/* ===== SIDEBAR ===== */}
        <aside className={cn(
          'fixed left-0 top-0 h-full bg-card border-r border-border/30 flex flex-col z-40 transition-all duration-300',
          sidebarCollapsed ? 'w-16' : 'w-64'
        )}>
          {/* Logo */}
          <div className="p-5 border-b border-border/30">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
                <HiOutlineClipboardList className="w-4 h-4 text-primary-foreground" />
              </div>
              {!sidebarCollapsed && (
                <div>
                  <h1 className="font-serif text-lg font-bold tracking-tight">ClaimFlow</h1>
                  <p className="text-[10px] font-sans text-muted-foreground uppercase tracking-widest">Healthcare Claims</p>
                </div>
              )}
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 p-3 space-y-1">
            {navItems.map((item) => (
              <button
                key={item.key}
                onClick={() => setActiveScreen(item.key)}
                className={cn(
                  'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-sans font-medium transition-all duration-200',
                  activeScreen === item.key
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-foreground/70 hover:bg-secondary hover:text-foreground'
                )}
              >
                {item.icon}
                {!sidebarCollapsed && <span>{item.label}</span>}
              </button>
            ))}
          </nav>

          {/* Sidebar bottom - Agent Info */}
          {!sidebarCollapsed && (
            <div className="p-3 border-t border-border/30">
              <AgentInfoPanel activeAgentId={activeAgentId} />
            </div>
          )}

          {/* Collapse Toggle */}
          <button
            onClick={() => setSidebarCollapsed(prev => !prev)}
            className="p-3 border-t border-border/30 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
          >
            {sidebarCollapsed ? <FiChevronRight className="w-4 h-4" /> : <FiChevronDown className="w-4 h-4 rotate-90" />}
          </button>
        </aside>

        {/* ===== MAIN CONTENT ===== */}
        <main className={cn(
          'flex-1 min-h-screen transition-all duration-300',
          sidebarCollapsed ? 'ml-16' : 'ml-64'
        )}>

          {/* ===== DASHBOARD SCREEN ===== */}
          {activeScreen === 'dashboard' && (
            <div className="p-6 lg:p-8 max-w-7xl mx-auto">
              {/* Header */}
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h2 className="font-serif text-2xl font-bold">Dashboard</h2>
                  <p className="text-sm font-sans text-muted-foreground mt-1">Overview of your claims activity</p>
                </div>
                <Button
                  onClick={() => { setActiveScreen('submit'); startNewClaim(); }}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 font-sans"
                >
                  <FiPlus className="w-4 h-4 mr-2" />
                  Submit New Claim
                </Button>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                <StatCard title="Total Claims" value={stats.total} icon={<FiFileText className="w-5 h-5" />} />
                <StatCard title="Pending" value={stats.pending} icon={<FiClock className="w-5 h-5" />} />
                <StatCard title="Approved" value={stats.approved} icon={<FiCheckCircle className="w-5 h-5" />} />
                <StatCard title="Denied" value={stats.denied} icon={<FiXCircle className="w-5 h-5" />} />
              </div>

              {/* Recent Claims Table */}
              <Card className="shadow-sm border border-border/30">
                <CardHeader className="pb-3">
                  <CardTitle className="font-serif text-lg flex items-center gap-2">
                    <HiOutlineDocumentText className="w-5 h-5 text-primary" />
                    Recent Claims
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-border/30 bg-muted/30">
                          <th className="px-4 py-3 text-left text-xs font-sans font-semibold text-muted-foreground uppercase tracking-wider">Claim ID</th>
                          <th className="px-4 py-3 text-left text-xs font-sans font-semibold text-muted-foreground uppercase tracking-wider">Patient Name</th>
                          <th className="px-4 py-3 text-left text-xs font-sans font-semibold text-muted-foreground uppercase tracking-wider">Date</th>
                          <th className="px-4 py-3 text-left text-xs font-sans font-semibold text-muted-foreground uppercase tracking-wider">Payer</th>
                          <th className="px-4 py-3 text-left text-xs font-sans font-semibold text-muted-foreground uppercase tracking-wider">Amount</th>
                          <th className="px-4 py-3 text-left text-xs font-sans font-semibold text-muted-foreground uppercase tracking-wider">Status</th>
                          <th className="px-4 py-3 text-left text-xs font-sans font-semibold text-muted-foreground uppercase tracking-wider">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {claims.map((claim, idx) => (
                          <tr key={claim.id + idx} className="border-b border-border/10 hover:bg-muted/20 transition-colors">
                            <td className="px-4 py-3 text-sm font-mono font-medium">{claim.id}</td>
                            <td className="px-4 py-3 text-sm font-sans">{claim.patientName}</td>
                            <td className="px-4 py-3 text-sm font-sans text-muted-foreground">{claim.date}</td>
                            <td className="px-4 py-3 text-sm font-sans">{claim.payer}</td>
                            <td className="px-4 py-3 text-sm font-sans font-medium">{claim.amount}</td>
                            <td className="px-4 py-3">
                              <Badge variant="outline" className={cn('text-xs font-sans flex items-center gap-1 w-fit', getStatusBadgeClasses(claim.status))}>
                                {getStatusIcon(claim.status)}
                                {claim.status}
                              </Badge>
                            </td>
                            <td className="px-4 py-3">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => { setActiveScreen('tracker'); checkClaimStatus(claim.id); }}
                                className="text-xs font-sans text-primary hover:text-primary/80"
                              >
                                <FiSearch className="w-3 h-3 mr-1" />
                                Track
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* ===== SUBMIT NEW CLAIM SCREEN ===== */}
          {activeScreen === 'submit' && (
            <div className="h-screen flex flex-col">
              {/* Header */}
              <div className="px-6 py-4 border-b border-border/30 bg-card/50 flex items-center justify-between flex-shrink-0">
                <div>
                  <h2 className="font-serif text-xl font-bold flex items-center gap-2">
                    <FiPlus className="w-5 h-5 text-primary" />
                    Submit New Claim
                  </h2>
                  <p className="text-xs font-sans text-muted-foreground mt-0.5">
                    {currentStep ? `Current step: ${currentStep}` : 'Start a guided claim submission'}
                  </p>
                </div>
                {submitMessages.length > 0 && !isComplete && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSubmitMessages([])
                      setClaimData(null)
                      setCurrentStep('')
                      setIsComplete(false)
                      setSubmitError('')
                    }}
                    className="font-sans text-xs"
                  >
                    <FiRefreshCw className="w-3 h-3 mr-1" />
                    Reset
                  </Button>
                )}
              </div>

              {/* Content Area */}
              <div className="flex-1 flex overflow-hidden">
                {/* Chat Panel (left 60%) */}
                <div className="flex-1 flex flex-col min-w-0" style={{ flex: '0 0 60%' }}>
                  {/* Messages */}
                  <ScrollArea className="flex-1 p-4">
                    {submitMessages.length === 0 && !submitLoading && (
                      <div className="h-full flex items-center justify-center">
                        <div className="text-center max-w-sm">
                          <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
                            <FiMessageSquare className="w-7 h-7 text-primary" />
                          </div>
                          <h3 className="font-serif text-lg font-semibold mb-2">Ready to Submit a Claim</h3>
                          <p className="text-sm font-sans text-muted-foreground mb-5">
                            Our AI assistant will guide you step-by-step through the claim submission process, collecting all required information.
                          </p>
                          <Button onClick={startNewClaim} className="bg-primary text-primary-foreground hover:bg-primary/90 font-sans">
                            <FiPlus className="w-4 h-4 mr-2" />
                            Start New Claim
                          </Button>
                        </div>
                      </div>
                    )}

                    {submitMessages.length > 0 && (
                      <div className="space-y-4 pb-4">
                        {submitMessages.map((msg, idx) => (
                          <div key={idx} className={cn('flex', msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                            <div className={cn(
                              'max-w-[80%] rounded-xl px-4 py-3 text-sm font-sans',
                              msg.role === 'user'
                                ? 'bg-primary text-primary-foreground rounded-br-sm'
                                : 'bg-card border border-border/30 rounded-bl-sm shadow-sm'
                            )}>
                              {msg.role === 'agent' ? renderMarkdown(msg.content) : msg.content}
                              <p className={cn(
                                'text-[10px] mt-1.5',
                                msg.role === 'user' ? 'text-primary-foreground/60' : 'text-muted-foreground'
                              )}>
                                {msg.timestamp}
                              </p>
                            </div>
                          </div>
                        ))}

                        {submitLoading && (
                          <div className="flex justify-start">
                            <div className="bg-card border border-border/30 rounded-xl rounded-bl-sm shadow-sm px-2">
                              <TypingIndicator />
                            </div>
                          </div>
                        )}

                        {submitError && (
                          <div className="flex justify-center">
                            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200">
                              <FiAlertCircle className="w-3.5 h-3.5 text-red-500 flex-shrink-0" />
                              <span className="text-xs font-sans text-red-700">{submitError}</span>
                            </div>
                          </div>
                        )}

                        <div ref={submitChatEndRef} />
                      </div>
                    )}
                  </ScrollArea>

                  {/* Input Bar */}
                  {!isComplete && submitMessages.length > 0 && (
                    <div className="p-4 border-t border-border/30 bg-card/50">
                      <div className="flex gap-2">
                        <Input
                          value={submitInput}
                          onChange={(e) => setSubmitInput(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !submitLoading) handleSubmitMessage(submitInput) }}
                          placeholder="Type your response..."
                          disabled={submitLoading}
                          className="font-sans text-sm"
                        />
                        <Button
                          onClick={() => handleSubmitMessage(submitInput)}
                          disabled={!submitInput.trim() || submitLoading}
                          className="bg-primary text-primary-foreground hover:bg-primary/90 px-4"
                        >
                          {submitLoading ? (
                            <FiLoader className="w-4 h-4 animate-spin" />
                          ) : (
                            <FiSend className="w-4 h-4" />
                          )}
                        </Button>
                      </div>
                    </div>
                  )}

                  {isComplete && (
                    <div className="p-4 border-t border-border/30 bg-card/50">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-green-700">
                          <FiCheckCircle className="w-4 h-4" />
                          <span className="text-sm font-sans font-medium">Claim submitted successfully</span>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setActiveScreen('dashboard')}
                            className="font-sans text-xs"
                          >
                            View Dashboard
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => {
                              setSubmitMessages([])
                              setClaimData(null)
                              setCurrentStep('')
                              setIsComplete(false)
                              setSubmitError('')
                            }}
                            className="bg-primary text-primary-foreground hover:bg-primary/90 font-sans text-xs"
                          >
                            <FiPlus className="w-3 h-3 mr-1" />
                            New Claim
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Claim Summary Panel (right 40%) */}
                <div className="border-l border-border/30 bg-card/30" style={{ flex: '0 0 40%' }}>
                  <ClaimSummaryPanel claimData={claimData} currentStep={currentStep} isComplete={isComplete} />
                </div>
              </div>
            </div>
          )}

          {/* ===== CLAIMS TRACKER SCREEN ===== */}
          {activeScreen === 'tracker' && (
            <div className="h-screen flex flex-col">
              {/* Header */}
              <div className="px-6 py-4 border-b border-border/30 bg-card/50 flex-shrink-0">
                <h2 className="font-serif text-xl font-bold flex items-center gap-2">
                  <FiSearch className="w-5 h-5 text-primary" />
                  Claims Tracker
                </h2>
                <p className="text-xs font-sans text-muted-foreground mt-0.5">Search, filter, and manage your claims</p>
              </div>

              {/* Content */}
              <div className="flex-1 flex overflow-hidden">
                {/* Left: Claims List */}
                <div className="flex-1 flex flex-col min-w-0 border-r border-border/30" style={{ flex: '0 0 55%' }}>
                  {/* Search & Filter */}
                  <div className="p-4 border-b border-border/30 space-y-3 flex-shrink-0">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search by ID, patient, or payer..."
                          className="pl-9 font-sans text-sm"
                        />
                      </div>
                    </div>
                    <div className="flex gap-1.5 flex-wrap">
                      {['All', 'Pending', 'Approved', 'Denied', 'In Review', 'Submitted'].map((filter) => (
                        <Button
                          key={filter}
                          variant={statusFilter === filter ? 'default' : 'outline'}
                          size="sm"
                          onClick={() => setStatusFilter(filter)}
                          className={cn(
                            'text-xs font-sans h-7',
                            statusFilter === filter ? 'bg-primary text-primary-foreground' : ''
                          )}
                        >
                          {filter}
                          {filter !== 'All' && (
                            <span className="ml-1 text-[10px] opacity-70">
                              ({claims.filter(c => c.status === filter).length})
                            </span>
                          )}
                        </Button>
                      ))}
                    </div>
                  </div>

                  {/* Claims List */}
                  <ScrollArea className="flex-1">
                    <div className="p-4 space-y-2">
                      {filteredClaims.length === 0 && (
                        <div className="text-center py-12">
                          <FiFileText className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                          <p className="text-sm font-sans text-muted-foreground">No claims found</p>
                          <p className="text-xs font-sans text-muted-foreground/60 mt-1">Try adjusting your search or filters</p>
                        </div>
                      )}
                      {filteredClaims.map((claim, idx) => (
                        <Card
                          key={claim.id + idx}
                          className={cn(
                            'shadow-sm border border-border/30 cursor-pointer transition-all duration-200 hover:shadow-md',
                            selectedClaim?.id === claim.id ? 'ring-2 ring-primary/30 border-primary/40' : ''
                          )}
                          onClick={() => setSelectedClaim(claim)}
                        >
                          <CardContent className="p-3.5">
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-sm font-mono font-semibold">{claim.id}</span>
                              <Badge variant="outline" className={cn('text-[10px] font-sans flex items-center gap-1', getStatusBadgeClasses(claim.status))}>
                                {getStatusIcon(claim.status)}
                                {claim.status}
                              </Badge>
                            </div>
                            <div className="flex items-center justify-between text-xs font-sans">
                              <span className="text-foreground font-medium">{claim.patientName}</span>
                              <span className="text-muted-foreground">{claim.date}</span>
                            </div>
                            <div className="flex items-center justify-between text-xs font-sans mt-1">
                              <span className="text-muted-foreground">{claim.payer}</span>
                              <span className="font-medium">{claim.amount}</span>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </ScrollArea>

                  {/* Selected Claim Actions */}
                  {selectedClaim && (
                    <div className="p-3 border-t border-border/30 bg-card/50 flex items-center justify-between flex-shrink-0">
                      <span className="text-xs font-sans text-muted-foreground">
                        Selected: <span className="font-medium text-foreground">{selectedClaim.id}</span>
                      </span>
                      <Button
                        size="sm"
                        onClick={() => checkClaimStatus(selectedClaim.id)}
                        disabled={trackerLoading}
                        className="bg-primary text-primary-foreground hover:bg-primary/90 font-sans text-xs"
                      >
                        <FiSearch className="w-3 h-3 mr-1" />
                        Check Status
                      </Button>
                    </div>
                  )}
                </div>

                {/* Right: Chat + Claim Info */}
                <div className="flex flex-col min-w-0" style={{ flex: '0 0 45%' }}>
                  <Tabs defaultValue="chat" className="flex-1 flex flex-col">
                    <TabsList className="mx-4 mt-3 bg-muted/50 self-start">
                      <TabsTrigger value="chat" className="text-xs font-sans">
                        <FiMessageSquare className="w-3 h-3 mr-1" />
                        Status Chat
                      </TabsTrigger>
                      <TabsTrigger value="details" className="text-xs font-sans">
                        <FiInfo className="w-3 h-3 mr-1" />
                        Claim Details
                      </TabsTrigger>
                    </TabsList>

                    {/* Chat Tab */}
                    <TabsContent value="chat" className="flex-1 flex flex-col m-0 overflow-hidden">
                      <ScrollArea className="flex-1 p-4">
                        {trackerMessages.length === 0 && !trackerLoading && (
                          <div className="h-full flex items-center justify-center">
                            <div className="text-center max-w-xs">
                              <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-3">
                                <FiSearch className="w-6 h-6 text-primary" />
                              </div>
                              <h3 className="font-serif text-base font-semibold mb-1.5">Claims Status Assistant</h3>
                              <p className="text-xs font-sans text-muted-foreground mb-4">
                                Ask about claim statuses, denial reasons, corrective actions, or appeal guidance.
                              </p>
                              <p className="text-[10px] font-sans text-muted-foreground/70">
                                Select a claim and click "Check Status" or type a question below.
                              </p>
                            </div>
                          </div>
                        )}

                        {trackerMessages.length > 0 && (
                          <div className="space-y-4 pb-4">
                            {trackerMessages.map((msg, idx) => (
                              <div key={idx} className={cn('flex', msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                                <div className={cn(
                                  'max-w-[85%] rounded-xl px-4 py-3 text-sm font-sans',
                                  msg.role === 'user'
                                    ? 'bg-primary text-primary-foreground rounded-br-sm'
                                    : 'bg-card border border-border/30 rounded-bl-sm shadow-sm'
                                )}>
                                  {msg.role === 'agent' ? renderMarkdown(msg.content) : msg.content}
                                  <p className={cn(
                                    'text-[10px] mt-1.5',
                                    msg.role === 'user' ? 'text-primary-foreground/60' : 'text-muted-foreground'
                                  )}>
                                    {msg.timestamp}
                                  </p>
                                </div>
                              </div>
                            ))}

                            {trackerLoading && (
                              <div className="flex justify-start">
                                <div className="bg-card border border-border/30 rounded-xl rounded-bl-sm shadow-sm px-2">
                                  <TypingIndicator />
                                </div>
                              </div>
                            )}

                            {trackerError && (
                              <div className="flex justify-center">
                                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200">
                                  <FiAlertCircle className="w-3.5 h-3.5 text-red-500 flex-shrink-0" />
                                  <span className="text-xs font-sans text-red-700">{trackerError}</span>
                                </div>
                              </div>
                            )}

                            <div ref={trackerChatEndRef} />
                          </div>
                        )}
                      </ScrollArea>

                      {/* Tracker Input */}
                      <div className="p-3 border-t border-border/30 bg-card/50 flex-shrink-0">
                        <div className="flex gap-2">
                          <Input
                            value={trackerInput}
                            onChange={(e) => setTrackerInput(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !trackerLoading) handleTrackerMessage(trackerInput) }}
                            placeholder="Ask about a claim status..."
                            disabled={trackerLoading}
                            className="font-sans text-sm"
                          />
                          <Button
                            onClick={() => handleTrackerMessage(trackerInput)}
                            disabled={!trackerInput.trim() || trackerLoading}
                            className="bg-primary text-primary-foreground hover:bg-primary/90 px-4"
                          >
                            {trackerLoading ? (
                              <FiLoader className="w-4 h-4 animate-spin" />
                            ) : (
                              <FiSend className="w-4 h-4" />
                            )}
                          </Button>
                        </div>
                      </div>
                    </TabsContent>

                    {/* Claim Details Tab */}
                    <TabsContent value="details" className="flex-1 m-0 overflow-hidden">
                      <ScrollArea className="h-full p-4">
                        {trackerClaimInfo ? (
                          <div className="space-y-4">
                            {/* Claim Reference & Status */}
                            <Card className="shadow-sm border border-border/30">
                              <CardContent className="p-4">
                                <div className="flex items-center justify-between mb-3">
                                  <h4 className="text-sm font-sans font-semibold">Claim Overview</h4>
                                  {trackerClaimInfo.status && (
                                    <Badge variant="outline" className={cn('text-xs font-sans', getStatusBadgeClasses(trackerClaimInfo.status))}>
                                      {trackerClaimInfo.status}
                                    </Badge>
                                  )}
                                </div>
                                <div className="space-y-2">
                                  {trackerClaimInfo.claim_reference && (
                                    <div className="flex justify-between text-xs font-sans">
                                      <span className="text-muted-foreground">Reference</span>
                                      <span className="font-mono font-medium">{trackerClaimInfo.claim_reference}</span>
                                    </div>
                                  )}
                                  {trackerClaimInfo.patient_name && (
                                    <div className="flex justify-between text-xs font-sans">
                                      <span className="text-muted-foreground">Patient</span>
                                      <span className="font-medium">{trackerClaimInfo.patient_name}</span>
                                    </div>
                                  )}
                                  {trackerClaimInfo.payer_name && (
                                    <div className="flex justify-between text-xs font-sans">
                                      <span className="text-muted-foreground">Payer</span>
                                      <span className="font-medium">{trackerClaimInfo.payer_name}</span>
                                    </div>
                                  )}
                                  {trackerClaimInfo.timeline_estimate && (
                                    <div className="flex justify-between text-xs font-sans">
                                      <span className="text-muted-foreground">Timeline</span>
                                      <span className="font-medium">{trackerClaimInfo.timeline_estimate}</span>
                                    </div>
                                  )}
                                  {trackerQueryType && (
                                    <div className="flex justify-between text-xs font-sans">
                                      <span className="text-muted-foreground">Query Type</span>
                                      <Badge variant="outline" className="text-[10px] font-sans">{trackerQueryType}</Badge>
                                    </div>
                                  )}
                                </div>
                              </CardContent>
                            </Card>

                            {/* Denial Codes */}
                            {Array.isArray(trackerClaimInfo?.denial_codes) && trackerClaimInfo.denial_codes.length > 0 && (
                              <Card className="shadow-sm border border-border/30">
                                <CardContent className="p-4">
                                  <h4 className="text-sm font-sans font-semibold mb-2 flex items-center gap-1.5">
                                    <FiAlertCircle className="w-3.5 h-3.5 text-red-500" />
                                    Denial Codes
                                  </h4>
                                  <div className="flex flex-wrap gap-1.5">
                                    {trackerClaimInfo.denial_codes.map((code, idx) => (
                                      <Badge key={idx} variant="outline" className="text-xs font-mono bg-red-50 text-red-700 border-red-200">{code}</Badge>
                                    ))}
                                  </div>
                                </CardContent>
                              </Card>
                            )}

                            {/* Corrective Actions */}
                            {Array.isArray(trackerClaimInfo?.corrective_actions) && trackerClaimInfo.corrective_actions.length > 0 && (
                              <Card className="shadow-sm border border-border/30">
                                <CardContent className="p-4">
                                  <h4 className="text-sm font-sans font-semibold mb-2 flex items-center gap-1.5">
                                    <FiCheckCircle className="w-3.5 h-3.5 text-blue-500" />
                                    Corrective Actions
                                  </h4>
                                  <ul className="space-y-1.5">
                                    {trackerClaimInfo.corrective_actions.map((action, idx) => (
                                      <li key={idx} className="text-xs font-sans flex items-start gap-2">
                                        <FiChevronRight className="w-3 h-3 text-primary mt-0.5 flex-shrink-0" />
                                        <span>{action}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </CardContent>
                              </Card>
                            )}

                            {/* Next Steps */}
                            {Array.isArray(trackerClaimInfo?.next_steps) && trackerClaimInfo.next_steps.length > 0 && (
                              <Card className="shadow-sm border border-border/30">
                                <CardContent className="p-4">
                                  <h4 className="text-sm font-sans font-semibold mb-2 flex items-center gap-1.5">
                                    <FiArrowRight className="w-3.5 h-3.5 text-green-500" />
                                    Next Steps
                                  </h4>
                                  <ol className="space-y-1.5">
                                    {trackerClaimInfo.next_steps.map((step, idx) => (
                                      <li key={idx} className="text-xs font-sans flex items-start gap-2">
                                        <span className="w-4 h-4 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 text-[10px] font-semibold text-primary">
                                          {idx + 1}
                                        </span>
                                        <span>{step}</span>
                                      </li>
                                    ))}
                                  </ol>
                                </CardContent>
                              </Card>
                            )}
                          </div>
                        ) : (
                          <div className="h-full flex items-center justify-center">
                            <div className="text-center max-w-xs">
                              <FiInfo className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                              <p className="text-sm font-sans text-muted-foreground">No claim details yet</p>
                              <p className="text-xs font-sans text-muted-foreground/60 mt-1">
                                Check a claim status to see detailed information here.
                              </p>
                            </div>
                          </div>
                        )}
                      </ScrollArea>
                    </TabsContent>
                  </Tabs>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </ErrorBoundary>
  )
}
