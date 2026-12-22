const STAT_ITEMS = [
  { key: "total", label: "Total", tone: "total" },
  { key: "Applied", label: "Applied", tone: "applied" },
  { key: "Interview", label: "Interview", tone: "interview" },
  { key: "Offer", label: "Offer", tone: "offer" },
  { key: "Rejected", label: "Rejected", tone: "rejected" },
];

export default function StatsCards({ stats, total, loading, activeFilter, onFilterSelect }) {
  return (
    <section className="stats-grid" aria-label="Application statistics">
      {STAT_ITEMS.map(({ key, label, tone }) => {
        const value = key === "total" ? total : (stats?.[key] ?? 0);
        const filterValue = key === "total" ? "" : key;
        const isActive = activeFilter === filterValue;

        return (
          <button
            key={key}
            type="button"
            className={`stat-card stat-${tone} ${isActive ? "stat-active" : ""}`}
            onClick={() => onFilterSelect(filterValue)}
            aria-pressed={isActive}
          >
            <span className="stat-label">{label}</span>
            <span className="stat-value">
              {loading ? <span className="skeleton skeleton-num" /> : value}
            </span>
          </button>
        );
      })}
    </section>
  );
}
