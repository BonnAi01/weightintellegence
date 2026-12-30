export function EmptyState() {
  return (
    <div className="flex flex-col items-center gap-2 py-12">
      <p className="text-sm font-medium">No companies yet</p>
      <p className="text-xs text-[var(--text-secondary)]">Add your first company to start building your pipeline.</p>
      <button className="h-8 rounded-md bg-[var(--accent)] px-3 text-sm text-[var(--text-on-accent)]">Add company</button>
    </div>
  );
}
