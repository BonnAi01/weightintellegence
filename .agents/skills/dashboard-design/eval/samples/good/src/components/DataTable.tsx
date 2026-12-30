import { useReactTable, getCoreRowModel, flexRender, type ColumnDef } from "@tanstack/react-table";

interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T, unknown>[];
  emptyState?: React.ReactNode;
}

export function DataTable<T>({ data, columns, emptyState }: DataTableProps<T>) {
  const table = useReactTable({ data, columns, getCoreRowModel: getCoreRowModel() });
  if (table.getRowModel().rows.length === 0 && emptyState) {
    return <div className="p-8 text-center text-sm text-[var(--text-secondary)]">{emptyState}</div>;
  }
  return (
    <table className="w-full text-sm" aria-label="Records">
      <thead>
        {table.getHeaderGroups().map((group) => (
          <tr key={group.id}>
            {group.headers.map((header) => (
              <th key={header.id} scope="col" aria-sort="none" className="text-left text-xs font-medium">
                {flexRender(header.column.columnDef.header, header.getContext())}
              </th>
            ))}
          </tr>
        ))}
      </thead>
      <tbody>
        {table.getRowModel().rows.map((row) => (
          <tr key={row.id} tabIndex={0} className="h-11 border-b border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] sm:h-11 md:h-11">
            {row.getVisibleCells().map((cell) => (
              <td key={cell.id} className="px-3 tabular-nums">
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
