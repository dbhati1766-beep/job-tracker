import { useEffect, useState } from "react";
import { getApiErrorMessage } from "../api/axios.js";
import { toDateInputValue } from "../utils/date.js";

const STATUSES = ["Applied", "Interview", "Offer", "Rejected"];

export default function JobModal({ isOpen, editingJob, onClose, onSave }) {
  const [form, setForm] = useState({
    company: "",
    role: "",
    status: "Applied",
    appliedDate: toDateInputValue(),
    notes: "",
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    if (editingJob) {
      setForm({
        company: editingJob.company || "",
        role: editingJob.role || "",
        status: editingJob.status || "Applied",
        appliedDate: toDateInputValue(editingJob.appliedDate),
        notes: editingJob.notes || "",
      });
    } else {
      setForm({
        company: "",
        role: "",
        status: "Applied",
        appliedDate: toDateInputValue(),
        notes: "",
      });
    }
    setFieldErrors({});
    setFormError("");
  }, [isOpen, editingJob]);

  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (event) => {
      if (event.key === "Escape" && !submitting) {
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: "" }));
    }
    if (formError) setFormError("");
  };

  const validate = () => {
    const errors = {};
    const company = form.company.trim();
    const role = form.role.trim();

    if (!company) {
      errors.company = "Company name is required.";
    } else if (company.length > 120) {
      errors.company = "Company name must be at most 120 characters.";
    }

    if (!role) {
      errors.role = "Job role is required.";
    } else if (role.length > 120) {
      errors.role = "Job role must be at most 120 characters.";
    }

    if (!STATUSES.includes(form.status)) {
      errors.status = "Choose a valid status.";
    }

    if (form.notes.trim().length > 2000) {
      errors.notes = "Notes must be at most 2000 characters.";
    }

    if (editingJob && !form.appliedDate) {
      errors.appliedDate = "Please provide a valid applied date.";
    }

    return errors;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    const payload = {
      company: form.company.trim(),
      role: form.role.trim(),
      status: form.status,
      notes: form.notes.trim(),
    };
    if (form.appliedDate) {
      payload.appliedDate = form.appliedDate;
    }

    setSubmitting(true);
    setFormError("");
    setFieldErrors({});

    try {
      await onSave(payload);
    } catch (error) {
      const serverErrors = error?.response?.data?.errors;
      if (serverErrors && typeof serverErrors === "object") {
        setFieldErrors(serverErrors);
      } else {
        setFormError(getApiErrorMessage(error, "Could not save job application."));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="job-modal-title"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="job-modal-title">
            {editingJob ? "Edit Job Application" : "Add Job Application"}
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close modal"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body" noValidate>
          {formError && (
            <div className="alert alert-error" role="alert">
              {formError}
            </div>
          )}

          <div className="form-grid-2">
            <div className="form-group">
              <label htmlFor="company">Company *</label>
              <input
                id="company"
                name="company"
                type="text"
                value={form.company}
                onChange={handleChange}
                placeholder="e.g. Google"
                className={fieldErrors.company ? "input-error" : ""}
                autoFocus
              />
              {fieldErrors.company && (
                <span className="field-error">{fieldErrors.company}</span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="role">Role *</label>
              <input
                id="role"
                name="role"
                type="text"
                value={form.role}
                onChange={handleChange}
                placeholder="e.g. Frontend Developer"
                className={fieldErrors.role ? "input-error" : ""}
              />
              {fieldErrors.role && (
                <span className="field-error">{fieldErrors.role}</span>
              )}
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-group">
              <label htmlFor="status">Status</label>
              <select
                id="status"
                name="status"
                value={form.status}
                onChange={handleChange}
                className={fieldErrors.status ? "input-error" : ""}
              >
                {STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
              {fieldErrors.status && (
                <span className="field-error">{fieldErrors.status}</span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="appliedDate">Applied Date</label>
              <input
                id="appliedDate"
                name="appliedDate"
                type="date"
                value={form.appliedDate}
                onChange={handleChange}
                className={fieldErrors.appliedDate ? "input-error" : ""}
              />
              {fieldErrors.appliedDate && (
                <span className="field-error">{fieldErrors.appliedDate}</span>
              )}
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="notes">Notes</label>
            <textarea
              id="notes"
              name="notes"
              rows="3"
              value={form.notes}
              onChange={handleChange}
              placeholder="Referral name, interview rounds, salary range, links..."
              className={fieldErrors.notes ? "input-error" : ""}
            />
            {fieldErrors.notes && (
              <span className="field-error">{fieldErrors.notes}</span>
            )}
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting
                ? "Saving..."
                : editingJob
                  ? "Save Changes"
                  : "Add Application"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
