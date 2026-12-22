import express from "express";
import mongoose from "mongoose";
import Job, { JOB_STATUSES } from "../models/Job.js";
import authMiddleware from "../middleware/authMiddleware.js";
import { emitToUser } from "../socket.js";

const router = express.Router();

// Every route in this file requires a valid JWT Bearer token
router.use(authMiddleware);

const ensureDatabaseConnected = (res) => {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({
      message:
        "Database is not connected. Check MONGO_URI in server/.env and try again.",
    });
    return false;
  }
  return true;
};

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATETIME_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;

const parseValidDate = (value) => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();

  const dateOnlyMatch = DATE_ONLY_REGEX.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const date = new Date(Date.UTC(year, month - 1, day));

    // Reject rolled-over invalid calendar dates such as 2026-02-31
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() + 1 !== month ||
      date.getUTCDate() !== day
    ) {
      return null;
    }
    return date;
  }

  if (!ISO_DATETIME_REGEX.test(trimmed)) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;

  // Guard against rolled-over calendar dates inside ISO timestamps too
  const [datePart] = trimmed.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const checkDate = new Date(Date.UTC(year, month - 1, day));
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() + 1 !== month ||
    checkDate.getUTCDate() !== day
  ) {
    return null;
  }

  return date;
};

const validateJobInput = (body = {}, { isUpdate = false } = {}) => {
  const errors = {};
  const cleanData = {};

  if (!isUpdate || body.company !== undefined) {
    const company = typeof body.company === "string" ? body.company.trim() : "";
    if (!company) {
      errors.company = "Company name is required.";
    } else if (company.length > 120) {
      errors.company = "Company name must be at most 120 characters.";
    } else {
      cleanData.company = company;
    }
  }

  if (!isUpdate || body.role !== undefined) {
    const role = typeof body.role === "string" ? body.role.trim() : "";
    if (!role) {
      errors.role = "Job role is required.";
    } else if (role.length > 120) {
      errors.role = "Job role must be at most 120 characters.";
    } else {
      cleanData.role = role;
    }
  }

  if (body.status !== undefined) {
    if (typeof body.status !== "string" || !JOB_STATUSES.includes(body.status)) {
      errors.status = `Status must be one of: ${JOB_STATUSES.join(", ")}.`;
    } else {
      cleanData.status = body.status;
    }
  }

  if (body.appliedDate !== undefined) {
    if (!isUpdate && body.appliedDate === "") {
      // Allow omitting appliedDate on create (defaults to now in Job model)
    } else {
      const parsedDate = parseValidDate(body.appliedDate);
      if (!parsedDate) {
        errors.appliedDate = "Please provide a valid appliedDate (YYYY-MM-DD).";
      } else {
        cleanData.appliedDate = parsedDate;
      }
    }
  }

  if (body.notes !== undefined) {
    if (typeof body.notes !== "string") {
      errors.notes = "Notes must be a string.";
    } else if (body.notes.trim().length > 2000) {
      errors.notes = "Notes must be at most 2000 characters.";
    } else {
      cleanData.notes = body.notes.trim();
    }
  }

  return { errors, cleanData };
};

// Reusable helper so REST stats and Socket.io events always match
const getUserJobStats = async (userId) => {
  const counts = await Job.aggregate([
    { $match: { userId } },
    { $group: { _id: "$status", count: { $sum: 1 } } },
  ]);

  const stats = {
    Applied: 0,
    Interview: 0,
    Offer: 0,
    Rejected: 0,
  };

  let total = 0;
  for (const item of counts) {
    if (Object.hasOwn(stats, item._id)) {
      stats[item._id] = item.count;
    }
    total += item.count;
  }

  return { stats, total };
};

const emitJobsUpdated = async (userId, { action, job = null, jobId = null }) => {
  try {
    const { stats, total } = await getUserJobStats(userId);
    emitToUser(userId, "jobs:updated", {
      action,
      job,
      jobId: jobId ? String(jobId) : job ? String(job._id) : null,
      stats,
      total,
    });
  } catch (error) {
    // Don't fail the REST request if emitting the live update throws
    console.error("Socket emit error:", error.message);
  }
};

// GET /api/jobs/stats — count the logged-in user's jobs by status
// Keep this route ABOVE /:id so Express doesn't treat "stats" as a job ID
router.get("/stats", async (req, res) => {
  try {
    if (!ensureDatabaseConnected(res)) return;

    const { stats, total } = await getUserJobStats(req.user._id);
    return res.status(200).json({ stats, total });
  } catch (error) {
    console.error("Job stats error:", error.message);
    return res.status(500).json({ message: "Server error fetching job stats." });
  }
});

// POST /api/jobs — create a new job application for the logged-in user
router.post("/", async (req, res) => {
  try {
    if (!ensureDatabaseConnected(res)) return;

    const { errors, cleanData } = validateJobInput(req.body);
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ message: "Validation failed.", errors });
    }

    // Always set userId from the verified token, never from req.body
    const job = await Job.create({
      ...cleanData,
      userId: req.user._id,
    });

    await emitJobsUpdated(req.user._id, { action: "created", job });

    return res.status(201).json({
      message: "Job application created.",
      job,
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      const errors = {};
      for (const [field, detail] of Object.entries(error.errors)) {
        errors[field] = detail.message;
      }
      return res.status(400).json({ message: "Validation failed.", errors });
    }
    console.error("Create job error:", error.message);
    return res.status(500).json({ message: "Server error creating job." });
  }
});

// GET /api/jobs — list only the logged-in user's jobs (optional ?status= filter)
router.get("/", async (req, res) => {
  try {
    if (!ensureDatabaseConnected(res)) return;

    const filter = { userId: req.user._id };

    if (req.query.status !== undefined && req.query.status !== "") {
      if (
        typeof req.query.status !== "string" ||
        !JOB_STATUSES.includes(req.query.status)
      ) {
        return res.status(400).json({
          message: `Invalid status filter. Must be one of: ${JOB_STATUSES.join(", ")}.`,
        });
      }
      filter.status = req.query.status;
    }

    const jobs = await Job.find(filter).sort({ appliedDate: -1, createdAt: -1 });

    return res.status(200).json({
      count: jobs.length,
      jobs,
    });
  } catch (error) {
    console.error("List jobs error:", error.message);
    return res.status(500).json({ message: "Server error fetching jobs." });
  }
});

// GET /api/jobs/:id — get one job (only if it belongs to the logged-in user)
router.get("/:id", async (req, res) => {
  try {
    if (!ensureDatabaseConnected(res)) return;

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid job ID." });
    }

    const job = await Job.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!job) {
      return res.status(404).json({ message: "Job application not found." });
    }

    return res.status(200).json({ job });
  } catch (error) {
    console.error("Get job error:", error.message);
    return res.status(500).json({ message: "Server error fetching job." });
  }
});

// PUT /api/jobs/:id — update one job (only if it belongs to the logged-in user)
router.put("/:id", async (req, res) => {
  try {
    if (!ensureDatabaseConnected(res)) return;

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid job ID." });
    }

    const { errors, cleanData } = validateJobInput(req.body, { isUpdate: true });
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ message: "Validation failed.", errors });
    }

    if (Object.keys(cleanData).length === 0) {
      return res.status(400).json({
        message: "Please provide at least one field to update.",
      });
    }

    const job = await Job.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: cleanData },
      { returnDocument: "after", runValidators: true }
    );

    if (!job) {
      return res.status(404).json({ message: "Job application not found." });
    }

    await emitJobsUpdated(req.user._id, { action: "updated", job });

    return res.status(200).json({
      message: "Job application updated.",
      job,
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      const errors = {};
      for (const [field, detail] of Object.entries(error.errors)) {
        errors[field] = detail.message;
      }
      return res.status(400).json({ message: "Validation failed.", errors });
    }
    console.error("Update job error:", error.message);
    return res.status(500).json({ message: "Server error updating job." });
  }
});

// DELETE /api/jobs/:id — delete one job (only if it belongs to the logged-in user)
router.delete("/:id", async (req, res) => {
  try {
    if (!ensureDatabaseConnected(res)) return;

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid job ID." });
    }

    const job = await Job.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!job) {
      return res.status(404).json({ message: "Job application not found." });
    }

    await emitJobsUpdated(req.user._id, { action: "deleted", jobId: job._id });

    return res.status(200).json({
      message: "Job application deleted.",
      job,
    });
  } catch (error) {
    console.error("Delete job error:", error.message);
    return res.status(500).json({ message: "Server error deleting job." });
  }
});

export default router;
