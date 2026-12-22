import { useCallback, useEffect, useState } from "react";
import api, { getApiErrorMessage } from "../api/axios.js";
import Navbar from "../components/Navbar.jsx";
import StatsCards from "../components/StatsCards.jsx";
import JobList from "../components/JobList.jsx";
import JobModal from "../components/JobModal.jsx";
import DeleteConfirmModal from "../components/DeleteConfirmModal.jsx";

const EMPTY_STATS = {
  Applied: 0,
  Interview: 0,
  Offer: 0,
  Rejected: 0,
};

const FILTER_OPTIONS = [
  { value: "", label: "All" },
  { value: "Applied", label: "Applied" },
  { value: "Interview", label: "Interview" },
  { value: "Offer", label: "Offer" },
  { value: "Rejected", label: "Rejected" },
];

export default function Dashboard() {
  const [jobs, setJobs] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [updatingStatusId, setUpdatingStatusId] = useState(null);

  const [jobToDelete, setJobToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchStats = useCallback(async () => {
    const res = await api.get("/jobs/stats");
    setStats(res.data.stats || EMPTY_STATS);
    setTotal(res.data.total ?? 0);
  }, []);

  const fetchJobs = useCallback(async (filter) => {
    const params = filter ? { status: filter } : undefined;
    const res = await api.get("/jobs", { params });
    setJobs(res.data.jobs || []);
  }, []);

  const loadDashboard = useCallback(
    async (filter = statusFilter) => {
      setLoading(true);
      setError("");
      try {
        await Promise.all([fetchJobs(filter), fetchStats()]);
      } catch (err) {
        setError(getApiErrorMessage(err, "Failed to load your job applications."));
      } finally {
        setLoading(false);
      }
    },
    [fetchJobs, fetchStats, statusFilter]
  );

  useEffect(() => {
    loadDashboard(statusFilter);
  }, [statusFilter, loadDashboard]);

  const openAddModal = () => {
    setActionError("");
    setEditingJob(null);
    setModalOpen(true);
  };

  const openEditModal = (job) => {
    setActionError("");
    setEditingJob(job);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingJob(null);
  };

  const handleSaveJob = async (payload) => {
    if (editingJob) {
      await api.put(`/jobs/${editingJob._id}`, payload);
    } else {
      await api.post("/jobs", payload);
    }
    closeModal();
    await loadDashboard(statusFilter);
  };

  const handleStatusChange = async (jobId, newStatus) => {
    setUpdatingStatusId(jobId);
    setActionError("");
    try {
      await api.put(`/jobs/${jobId}`, { status: newStatus });
      await Promise.all([fetchJobs(statusFilter), fetchStats()]);
    } catch (err) {
      setActionError(getApiErrorMessage(err, "Could not update status."));
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!jobToDelete) return;
    setDeleting(true);
    setActionError("");
    try {
      await api.delete(`/jobs/${jobToDelete._id}`);
      setJobToDelete(null);
      await Promise.all([fetchJobs(statusFilter), fetchStats()]);
    } catch (err) {
      setActionError(getApiErrorMessage(err, "Could not delete job application."));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="app-shell">
      <Navbar />

      <main className="dashboard-main">
        <div className="page-header">
          <div>
            <h1>Applications</h1>
            <p className="muted-text">
              Track every role, interview, and offer in one workspace.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={openAddModal}>
            <svg
              className="btn-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              aria-hidden="true"
            >
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Add Job
          </button>
        </div>

        <StatsCards
          stats={stats}
          total={total}
          loading={loading}
          activeFilter={statusFilter}
          onFilterSelect={setStatusFilter}
        />

        {actionError && (
          <div className="alert alert-error alert-dismissible" role="alert">
            <span>{actionError}</span>
            <button
              type="button"
              className="alert-close"
              onClick={() => setActionError("")}
              aria-label="Dismiss error"
            >
              &times;
            </button>
          </div>
        )}

        <section className="panel">
          <div className="panel-toolbar">
            <div className="filter-pills" role="tablist" aria-label="Filter jobs by status">
              {FILTER_OPTIONS.map((option) => (
                <button
                  key={option.value || "all"}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === option.value}
                  className={`pill ${statusFilter === option.value ? "pill-active" : ""}`}
                  onClick={() => setStatusFilter(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <span className="result-count">
              {loading ? "Loading..." : `${jobs.length} ${jobs.length === 1 ? "job" : "jobs"}`}
            </span>
          </div>

          {loading ? (
            <div className="state-box">
              <div className="spinner" aria-label="Loading jobs" />
              <p className="muted-text">Loading your applications...</p>
            </div>
          ) : error ? (
            <div className="state-box state-error" role="alert">
              <h3>Could not load applications</h3>
              <p className="muted-text">{error}</p>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => loadDashboard(statusFilter)}
              >
                Try Again
              </button>
            </div>
          ) : jobs.length === 0 ? (
            <div className="state-box">
              <div className="empty-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <rect x="2" y="7" width="20" height="14" rx="2" />
                  <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
                </svg>
              </div>
              <h3>
                {statusFilter
                  ? `No ${statusFilter} applications yet`
                  : "No job applications yet"}
              </h3>
              <p className="muted-text">
                {statusFilter
                  ? "Try switching to another status filter or add a new application."
                  : "Start tracking your job hunt by adding your first application."}
              </p>
              <div className="empty-actions">
                {statusFilter && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setStatusFilter("")}
                  >
                    Show All Jobs
                  </button>
                )}
                <button type="button" className="btn btn-primary" onClick={openAddModal}>
                  Add Job Application
                </button>
              </div>
            </div>
          ) : (
            <JobList
              jobs={jobs}
              updatingStatusId={updatingStatusId}
              onStatusChange={handleStatusChange}
              onEdit={openEditModal}
              onDelete={(job) => setJobToDelete(job)}
            />
          )}
        </section>
      </main>

      <JobModal
        isOpen={modalOpen}
        editingJob={editingJob}
        onClose={closeModal}
        onSave={handleSaveJob}
      />

      <DeleteConfirmModal
        job={jobToDelete}
        deleting={deleting}
        onCancel={() => setJobToDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
