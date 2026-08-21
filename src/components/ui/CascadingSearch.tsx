'use client'

import { useEffect, useState } from 'react'
import { Select } from '@/components/ui/Select'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { Button } from '@/components/ui/Button'
import { Search, X } from 'lucide-react'

interface FilterOption {
  value: string
  label: string
}

export interface CascadingFilters {
  product: string
  process: string
  batch: string
}

interface CascadingSearchProps {
  productOptions: FilterOption[]
  processOptions: (product: string) => FilterOption[]
  batchOptions: (product: string, process: string) => FilterOption[]
  applied: CascadingFilters
  onApply: (f: CascadingFilters) => void
  onClear: () => void
  productLabel?: string
  processLabel?: string
  batchLabel?: string
  isPart?: (productValue: string) => boolean
}

export function CascadingSearch({
  productOptions, processOptions, batchOptions,
  applied, onApply, onClear,
  productLabel = 'Product', processLabel = 'Process', batchLabel = 'Batch',
  isPart,
}: CascadingSearchProps) {
  const [product, setProduct] = useState(applied.product)
  const [process, setProcess] = useState(applied.process)
  const [batch, setBatch] = useState(applied.batch)

  useEffect(() => {
    setProduct(applied.product)
    setProcess(applied.process)
    setBatch(applied.batch)
  }, [applied])

  const isPartSelected = product && isPart ? isPart(product) : false
  const pOpts = product && !isPartSelected ? processOptions(product) : []
  const bOpts = product && process && !isPartSelected ? batchOptions(product, process) : []

  function handleProduct(v: string) {
    setProduct(v)
    setProcess('')
    setBatch('')
  }

  function handleProcess(v: string) {
    setProcess(v)
    setBatch('')
  }

  function handleClear() {
    setProduct('')
    setProcess('')
    setBatch('')
    onClear()
  }

  const selectCls = 'w-48'
  const labelCls = 'block text-[11px] font-medium text-text-muted mb-1'

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div>
        <label className={labelCls}>{productLabel}</label>
        <div className="w-56">
          <SearchableSelect
            options={productOptions}
            value={product}
            onChange={handleProduct}
            placeholder="Search product..."
            maxResults={12}
          />
        </div>
      </div>
      <div>
        <label className={labelCls}>{processLabel}</label>
        <Select className={selectCls} options={pOpts} value={process} onChange={(e) => handleProcess(e.target.value)} placeholder={isPartSelected ? 'N/A for parts' : product ? 'Select process...' : 'Select product first'} disabled={isPartSelected} />
      </div>
      <div>
        <label className={labelCls}>{batchLabel}</label>
        <Select className={selectCls} options={bOpts} value={batch} onChange={(e) => setBatch(e.target.value)} placeholder={isPartSelected ? 'N/A for parts' : process ? 'Select batch...' : 'Select process first'} disabled={isPartSelected} />
      </div>
      <Button size="sm" onClick={() => onApply({ product, process, batch })} disabled={!product}><Search className="w-3.5 h-3.5 mr-1" />Search</Button>
      {(product || process || batch) && (
        <Button variant="secondary" size="sm" onClick={handleClear}><X className="w-3.5 h-3.5 mr-1" />Clear</Button>
      )}
    </div>
  )
}