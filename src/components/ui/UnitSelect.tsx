'use client'

import { useEffect, useMemo } from 'react'
import { SearchableSelect } from './SearchableSelect'
import { useSettingsStore } from '@/store/settingsStore'

interface UnitSelectProps {
  label?: string
  error?: string
  value?: string | null
  onChange: (value: string) => void
  placeholder?: string
  id?: string
  disabled?: boolean
  maxResults?: number
}

export function UnitSelect({
  label,
  error,
  value,
  onChange,
  placeholder = 'Select or search unit...',
  id,
  disabled,
  maxResults = 50,
}: UnitSelectProps) {
  const units = useSettingsStore((s) => s.units)
  const unitsLoaded = useSettingsStore((s) => s.unitsLoaded)
  const fetchUnits = useSettingsStore((s) => s.fetchUnits)

  useEffect(() => {
    if (!unitsLoaded) fetchUnits().catch(() => {})
  }, [unitsLoaded, fetchUnits])

  const current = value || ''

  const options = useMemo(() => {
    const visible = units
      .filter((unit) => unit.isActive || unit.code === current)
      .slice()
      .sort((a, b) => a.category.localeCompare(b.category) || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))

    const result = visible.map((unit) => ({
      value: unit.code,
      label: `${unit.code} — ${unit.name}${unit.isActive ? '' : ' (inactive)'}`,
    }))

    if (current && !visible.some((unit) => unit.code === current)) {
      result.unshift({ value: current, label: `${current} (not configured)` })
    }

    return result
  }, [units, current])

  return (
    <SearchableSelect
      id={id}
      label={label}
      error={error}
      options={options}
      value={current}
      onChange={onChange}
      placeholder={placeholder}
      maxResults={maxResults}
      disabled={disabled}
      entity="unit"
    />
  )
}
