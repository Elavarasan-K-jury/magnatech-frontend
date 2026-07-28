interface Column<T> {
  key: string
  header: string
  render?: (item: T) => React.ReactNode
}

interface TableProps<T> {
  columns: Column<T>[]
  data: T[]
  onRowClick?: (item: T) => void
}

export function Table<T extends { id: string }>({ columns, data, onRowClick }: TableProps<T>) {
  if (data.length === 0) {
    return (
      <div className="text-center py-8 text-text-muted">
        <p className="text-xs">No data found</p>
      </div>
    )
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-border">
            {columns.map((col) => (
              <th key={col.key} className="px-3 py-2 text-left font-medium text-text-muted">
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {data.map((item, i) => (
            <tr
              key={item.id || String(i)}
              className={onRowClick ? 'cursor-pointer hover:bg-sidebar-hover transition-colors' : 'hover:bg-sidebar-hover'}
              onClick={() => onRowClick?.(item)}
            >
              {columns.map((col) => (
                <td key={col.key} className="px-3 py-2 text-text-primary">
                  {col.render ? col.render(item) : String((item as Record<string, unknown>)[col.key] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
