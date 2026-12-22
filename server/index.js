import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import authRoutes from "./routes/authRoutes.js";
import jobRoutes from "./routes/jobRoutes.js";
import { initSocket } from "./socket.js";

// Resolve server/.env reliably even if the server is started from the root folder
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, ".env") });

const app = express();
const httpServer = http.createServer(app);
initSocket(httpServer);
const PORT = process.env.PORT || 5000;

// Basic middleware
app.use(cors());
app.use(express.json());

// Basic health check routes
app.get("/", (req, res) => {
  res.json({ message: "Job Application & Placement Tracker API is running." });
});

app.get("/api/health", (req, res) => {
  const dbStatus =
    mongoose.connection.readyState === 1 ? "connected" : "disconnected";
  res.json({ status: "ok", database: dbStatus });
});

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/jobs", jobRoutes);

// Handle invalid JSON bodies with a clear 400 response
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ message: "Invalid JSON in request body." });
  }
  console.error("Unhandled server error:", err.message);
  return res.status(500).json({ message: "Internal server error." });
});

// Connect to MongoDB and start the server
const startServer = async () => {
  const mongoUri = process.env.MONGO_URI;
  const jwtSecret = process.env.JWT_SECRET;

  if (!jwtSecret || jwtSecret.includes("your_super_secret_jwt_key")) {
    console.warn(
      "Warning: JWT_SECRET in server/.env is missing or still a placeholder. Set a strong secret before using auth in production."
    );
  }

  if (!mongoUri || mongoUri.includes("your_mongodb_connection_string")) {
    console.warn(
      "Warning: MONGO_URI in server/.env is still a placeholder. Replace it with your MongoDB connection string to connect."
    );
  } else {
    try {
      await mongoose.connect(mongoUri);
      console.log("Connected to MongoDB");
    } catch (error) {
      console.error("MongoDB connection error:", error.message);
    }
  }

  httpServer.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
};

startServer();
