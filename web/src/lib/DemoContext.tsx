import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { clearSchedule, emptySchedule, loadSchedule, pruneChecks, saveSchedule } from './storage'
import type { Medication, ScanSession, StoredSchedule } from './types'

interface DemoContextValue {
  schedule: StoredSchedule
  storageAvailable: boolean
  addMedications: (items: Medication[]) => void
  updateMedication: (item: Medication) => void
  removeMedication: (id: string) => void
  toggleDose: (key: string) => void
  resetDemo: () => void
  // 미확인 인식 결과는 메모리에만 둔다. 새로고침하면 사라진다.
  scan: ScanSession | null
  setScan: (session: ScanSession | null) => void
}

const DemoContext = createContext<DemoContextValue | null>(null)

export function DemoProvider({ children }: { children: ReactNode }) {
  const [schedule, setSchedule] = useState<StoredSchedule>(loadSchedule)
  const [storageAvailable, setStorageAvailable] = useState(true)
  const [scan, setScanState] = useState<ScanSession | null>(null)

  const commit = useCallback((update: (current: StoredSchedule) => StoredSchedule) => {
    setSchedule((current) => {
      const next = update(current)
      setStorageAvailable(saveSchedule(next))
      return next
    })
  }, [])

  const setScan = useCallback((session: ScanSession | null) => {
    setScanState((current) => {
      if (current?.imageUrl?.startsWith('blob:') && current.imageUrl !== session?.imageUrl)
        URL.revokeObjectURL(current.imageUrl)
      return session
    })
  }, [])

  const value = useMemo<DemoContextValue>(
    () => ({
      schedule,
      storageAvailable,
      scan,
      setScan,
      addMedications: (items) =>
        commit((current) => ({ ...current, medications: [...current.medications, ...items] })),
      updateMedication: (item) =>
        commit((current) => {
          const medications = current.medications.map((medication) =>
            medication.id === item.id ? item : medication,
          )
          return { ...current, medications, checks: pruneChecks(medications, current.checks) }
        }),
      removeMedication: (id) =>
        commit((current) => {
          const medications = current.medications.filter((medication) => medication.id !== id)
          return { ...current, medications, checks: pruneChecks(medications, current.checks) }
        }),
      toggleDose: (key) =>
        commit((current) => {
          const checks = { ...current.checks }
          if (checks[key]) delete checks[key]
          else checks[key] = new Date().toISOString()
          return { ...current, checks }
        }),
      resetDemo: () => {
        clearSchedule()
        setSchedule(emptySchedule())
        setScan(null)
      },
    }),
    [schedule, storageAvailable, scan, setScan, commit],
  )

  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>
}

export const useDemo = () => {
  const context = useContext(DemoContext)
  if (!context) throw new Error('useDemo must be used within DemoProvider')
  return context
}
