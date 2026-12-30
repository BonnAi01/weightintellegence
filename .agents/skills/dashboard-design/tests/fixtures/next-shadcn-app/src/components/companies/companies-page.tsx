import { DataTable } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";

export function CompaniesPage() {
  return (
    <main className="p-6">
      <h1 className="text-xl font-semibold">Companies</h1>
      <DataTable data={[]} columns={[]} emptyState={<Badge tone="neutral">No companies yet</Badge>} />
    </main>
  );
}
