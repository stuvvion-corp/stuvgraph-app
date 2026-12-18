import React, { useState } from 'react';

interface Column<T> {
  header: string;
  accessor: (item: T) => React.ReactNode;
}

interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  searchPlaceholder?: string;
  searchKey?: (item: T) => string;
}

export default function DataTable<T>({ data, columns, searchPlaceholder = "Search...", searchKey }: DataTableProps<T>) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredData = data.filter(item => {
    if (!searchQuery || !searchKey) return true;
    return searchKey(item).toLowerCase().includes(searchQuery.toLowerCase());
  });

  return (
    <div className="w-full space-y-4">
      {searchKey && (
        <div className="flex items-center">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full max-w-sm rounded-[10px] border border-border-control bg-card px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
      )}
      
      <div className="glass-table">
        {/* La tabla hace scroll dentro de su tarjeta; la página nunca se desborda */}
        <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-border text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
              {columns.map((col, idx) => (
                <th key={idx} className="px-4 py-3.5 whitespace-nowrap xl:px-6">{col.header}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-sm text-foreground/85">
            {filteredData.length > 0 ? (
              filteredData.map((item, rowIdx) => (
                <tr key={rowIdx} className="transition-colors hover:bg-[var(--surface-hover)]">
                  {columns.map((col, colIdx) => (
                    <td key={colIdx} className="px-4 py-3.5 whitespace-nowrap xl:px-6">{col.accessor(item)}</td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={columns.length} className="px-6 py-8 text-center text-muted-foreground">
                  No records found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  );
}
