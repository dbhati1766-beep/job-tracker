import mongoose from "mongoose";

export const JOB_STATUSES = ["Applied", "Interview", "Offer", "Rejected"];

const jobSchema = new mongoose.Schema(
  {
    company: {
      type: String,
      required: [true, "Company name is required"],
      trim: true,
      maxlength: [120, "Company name must be at most 120 characters"],
    },
    role: {
      type: String,
      required: [true, "Job role is required"],
      trim: true,
      maxlength: [120, "Job role must be at most 120 characters"],
    },
    status: {
      type: String,
      enum: {
        values: JOB_STATUSES,
        message: "Status must be Applied, Interview, Offer, or Rejected",
      },
      default: "Applied",
    },
    appliedDate: {
      type: Date,
      default: Date.now,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [2000, "Notes must be at most 2000 characters"],
      default: "",
    },
    // Links each job application to the user who created it
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
  },
  { timestamps: true }
);

const Job = mongoose.model("Job", jobSchema);

export default Job;
