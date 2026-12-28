import { useState, type ReactNode } from 'react';
import { DataTable as BaseTable } from '@/components/table/datatable';
import { Input } from '@/components/ui/input';

interface Column<T> {
    header: string;
    accessor: (item: T) => ReactNode;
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
        <BaseTable
            data={filteredData}
            columns={columns.map((column, index) => ({
                id: column.header || `column-${index}`,
                header: column.header,
                enableHiding: column.header !== '',
                meta: column.header === 'Actions' || column.header === '' ? { className: 'text-right' } : undefined,
                cell: ({ row }: { row: { original: T } }) => column.accessor(row.original),
            }))}
            emptyState="No records found."
            toolbar={searchKey && (
                <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={searchPlaceholder}
                    className="max-w-sm"
                />
            )}
        />
    );
}