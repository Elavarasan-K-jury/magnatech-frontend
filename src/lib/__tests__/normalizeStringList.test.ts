import { describe, expect, it } from 'vitest'
import { normalizeStringList } from '../utils'

describe('normalizeStringList', () => {
  it('normalizes legacy object entries to strings', () => {
    expect(normalizeStringList([{ name: 'Aero Alloys', partNumber: 'RM-TI6AL4V' }])).toEqual(['Aero Alloys'])
  })

  it('keeps string arrays and trims values', () => {
    expect(normalizeStringList([' Titan Metals ', ''])).toEqual(['Titan Metals'])
  })

  it('returns null for invalid or empty values', () => {
    expect(normalizeStringList(null)).toBeNull()
    expect(normalizeStringList([])).toBeNull()
  })
})
