import { useState } from "react";
import { DataTable } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { companies } from "../mocks/companies";

export function CompaniesPage() {
  const [loading] = useState(false);
  const [error] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  if (loading) {
    return (
      <div aria-busy="true" className="space-y-2 p-4">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="skeleton h-11 animate-pulse rounded-md" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="p-6">
        <p>Couldn't load companies. Retry or contact support.</p>
        <button className="focus-visible:ring-2">Retry</button>
      </div>
    );
  }

  const rows = companies.filter((company) => company.name.toLowerCase().includes(query.toLowerCase()));

  return (
    <main className="mx-auto max-w-6xl p-4 md:p-6">
      <h1 className="text-xl font-semibold">Companies</h1>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row md:items-center">
        <input
          aria-label="Search companies"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search companies"
          className="h-8 rounded-md border border-[var(--border)] px-2 text-sm"
        />
      </div>
      {rows.length === 0 ? (
        <div>
          <p>No results for "{query}".</p>
          <button className="text-sm underline">Clear filters</button>
        </div>
      ) : (
        <DataTable data={rows} columns={[]} emptyState={<EmptyState />} />
      )}
    </main>
  );
}
