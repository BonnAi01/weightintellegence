import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { Badge } from "@/components/ui/badge";

interface EntityGridProps<T> {
  data: T[];
  columns: ColumnDef<T, unknown>[];
}

export function EntityGrid<T>({ data, columns }: EntityGridProps<T>) {
  const table = useReactTable({ data, columns, getCoreRowModel: getCoreRowModel() });
  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border)]">
      <Badge tone="neutral">{data.length} records</Badge>
      <table aria-label="Entity grid">
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id} tabIndex={0}>
              {row.getVisibleCells().map((cell) => (
                <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
