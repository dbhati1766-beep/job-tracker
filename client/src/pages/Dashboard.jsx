import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import api, { getApiErrorMessage } from "../api/axios.js";
import { useAuth } from "../context/AuthContext.jsx";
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

const sortJobsNewestFirst = (list) =>
  [...list].sort((a, b) => {
    const appliedDiff =
      new Date(b.appliedDate || 0).getTime() - new Date(a.appliedDate || 0).getTime();
    if (appliedDiff !== 0) return appliedDiff;
    return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
  });

export default function Dashboard() {
  const { token, logout } = useAuth();
  const [jobs, setJobs] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState("");
  const [liveConnected, setLiveConnected] = useState(false);

  const statusFilterRef = useRef(statusFilter);
  const socketRef = useRef(null);
  const jobsRequestIdRef = useRef(0);

  useEffect(() => {
    statusFilterRef.current = statusFilter;
  }, [statusFilter]);

  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [updatingStatusId, setUpdatingStatusId] = useState(null);

  const [jobToDelete, setJobToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const applyJobChange = useCallback((action, job, jobId) => {
    const activeFilter = statusFilterRef.current;

    setJobs((prevJobs) => {
      if (action === "deleted" && jobId) {
        return prevJobs.filter((item) => item._id !== jobId);
      }

      if ((action === "created" || action === "updated") && job) {
        const matchesFilter = !activeFilter || job.status === activeFilter;
        const withoutCurrent = prevJobs.filter((item) => item._id !== job._id);

        if (!matchesFilter) {
          return withoutCurrent;
        }

        return sortJobsNewestFirst([job, ...withoutCurrent]);
      }

      return prevJobs;
    });
  }, []);

  const fetchStats = useCallback(async () => {
    try {
      const res = await api.get("/jobs/stats");
      setStats(res.data.stats || EMPTY_STATS);
      setTotal(res.data.total ?? 0);
    } finally {
      setStatsLoading(false);
    }
  }, []);

  const fetchJobs = useCallback(async (filter) => {
    const requestId = ++jobsRequestIdRef.current;
    const params = filter ? { status: filter } : undefined;
    const res = await api.get("/jobs", { params });

    // Ignore stale responses if the user switched filters quickly
    if (requestId === jobsRequestIdRef.current) {
      setJobs(res.data.jobs || []);
    }
  }, []);

  const loadJobs = useCallback(
    async (filter = statusFilterRef.current) => {
      const requestId = ++jobsRequestIdRef.current;
      setLoading(true);
      setError("");
      try {
        const params = filter ? { status: filter } : undefined;
        const res = await api.get("/jobs", { params });
        if (requestId === jobsRequestIdRef.current) {
          setJobs(res.data.jobs || []);
        }
      } catch (err) {
        if (requestId === jobsRequestIdRef.current) {
          setError(getApiErrorMessage(err, "Failed to load your job applications."));
        }
      } finally {
        if (requestId === jobsRequestIdRef.current) {
          setLoading(false);
        }
      }
    },
    []
  );

  const loadDashboard = useCallback(
    async (filter = statusFilterRef.current) => {
      setStatsLoading(true);
      await Promise.all([
        loadJobs(filter),
        fetchStats().catch(() => {
          // Job list error state already handles general connectivity errors
        }),
      ]);
    },
    [loadJobs, fetchStats]
  );

  // Load stats once on initial mount
  useEffect(() => {
    fetchStats().catch(() => {});
  }, [fetchStats]);

  // Reload job list whenever the status filter changes
  useEffect(() => {
    loadJobs(statusFilter);
  }, [statusFilter, loadJobs]);

  // Connect Socket.io with the logged-in user's JWT for live cross-tab updates
  useEffect(() => {
    if (!token) return;

    const socket = io(import.meta.env.VITE_SOCKET_URL || undefined, {
      auth: { token },
      transports: ["websocket", "polling"],
    });

    socketRef.current = socket;

    const handleConnect = () => {
      setLiveConnected(true);
    };

    const handleDisconnect = () => {
      setLiveConnected(false);
    };

    const handleReconnect = () => {
      // Sync once after reconnecting in case changes occurred while offline
      Promise.all([fetchJobs(statusFilterRef.current), fetchStats()]).catch(() => {});
    };

    const handleConnectError = (err) => {
      setLiveConnected(false);
      const authErrors = [
        "Authentication required.",
        "Invalid or expired token.",
        "User no longer exists.",
      ];
      if (authErrors.includes(err?.message)) {
        logout();
      }
    };

    const handleJobsUpdated = ({ action, job, jobId, stats: nextStats, total: nextTotal }) => {
      if (nextStats) setStats(nextStats);
      if (typeof nextTotal === "number") setTotal(nextTotal);
      applyJobChange(action, job, jobId);
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleConnectError);
    socket.on("jobs:updated", handleJobsUpdated);
    socket.io.on("reconnect", handleReconnect);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleConnectError);
      socket.off("jobs:updated", handleJobsUpdated);
      socket.io.off("reconnect", handleReconnect);
      socket.disconnect();
      socketRef.current = null;
      setLiveConnected(false);
    };
  }, [token, logout, fetchJobs, fetchStats, applyJobChange]);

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
      const res = await api.put(`/jobs/${editingJob._id}`, payload);
      applyJobChange("updated", res.data.job);
    } else {
      const res = await api.post("/jobs", payload);
      applyJobChange("created", res.data.job);
    }
    closeModal();
    if (!socketRef.current?.connected) {
      await fetchStats();
    }
  };

  const handleStatusChange = async (jobId, newStatus) => {
    setUpdatingStatusId(jobId);
    setActionError("");
    try {
      const res = await api.put(`/jobs/${jobId}`, { status: newStatus });
      applyJobChange("updated", res.data.job);
      if (!socketRef.current?.connected) {
        await fetchStats();
      }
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
      applyJobChange("deleted", null, jobToDelete._id);
      setJobToDelete(null);
      if (!socketRef.current?.connected) {
        await fetchStats();
      }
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
            <div className="title-row">
              <h1>Applications</h1>
              <span
                className={`live-badge ${liveConnected ? "live-on" : ""}`}
                title={
                  liveConnected
                    ? "Real-time sync connected across open tabs"
                    : "Connecting to live updates..."
                }
              >
                <span className="live-dot" aria-hidden="true" />
                {liveConnected ? "Live" : "Offline"}
              </span>
            </div>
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
          loading={statsLoading}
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
