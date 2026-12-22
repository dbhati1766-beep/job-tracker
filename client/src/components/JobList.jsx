const STATUSES = ["Applied", "Interview", "Offer", "Rejected"];

const formatDate = (dateValue) => {
  if (!dateValue) return "—";
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

export default function JobList({
  jobs,
  updatingStatusId,
  onStatusChange,
  onEdit,
  onDelete,
}) {
  return (
    <div className="job-list-wrap">
      {/* Desktop & tablet table */}
      <div className="table-container">
        <table className="jobs-table">
          <thead>
            <tr>
              <th>Company &amp; Role</th>
              <th>Status</th>
              <th>Applied Date</th>
              <th>Notes</th>
              <th className="col-actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => {
              const statusClass = job.status.toLowerCase();
              const isUpdating = updatingStatusId === job._id;

              return (
                <tr key={job._id}>
                  <td>
                    <div className="job-company">{job.company}</div>
                    <div className="job-role">{job.role}</div>
                  </td>
                  <td>
                    <select
                      className={`status-select status-${statusClass}`}
                      value={job.status}
                      disabled={isUpdating}
                      onChange={(e) => onStatusChange(job._id, e.target.value)}
                      aria-label={`Change status for ${job.company}`}
                    >
                      {STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="job-date">{formatDate(job.appliedDate)}</td>
                  <td className="job-notes-cell">
                    {job.notes ? (
                      <span className="job-notes" title={job.notes}>
                        {job.notes}
                      </span>
                    ) : (
                      <span className="muted-dash">—</span>
                    )}
                  </td>
                  <td className="col-actions">
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => onEdit(job)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost-danger btn-sm"
                        onClick={() => onDelete(job)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile stacked cards */}
      <div className="mobile-cards">
        {jobs.map((job) => {
          const statusClass = job.status.toLowerCase();
          const isUpdating = updatingStatusId === job._id;

          return (
            <article key={job._id} className="job-card">
              <div className="job-card-top">
                <div>
                  <h3 className="job-company">{job.company}</h3>
                  <p className="job-role">{job.role}</p>
                </div>
                <select
                  className={`status-select status-${statusClass}`}
                  value={job.status}
                  disabled={isUpdating}
                  onChange={(e) => onStatusChange(job._id, e.target.value)}
                  aria-label={`Change status for ${job.company}`}
                >
                  {STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>

              <div className="job-card-meta">
                <span>Applied {formatDate(job.appliedDate)}</span>
              </div>

              {job.notes && <p className="job-card-notes">{job.notes}</p>}

              <div className="job-card-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onEdit(job)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="btn btn-ghost-danger btn-sm"
                  onClick={() => onDelete(job)}
                >
                  Delete
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
