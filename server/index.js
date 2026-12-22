import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import dotenv from "dotenv";
import authRoutes from "./routes/authRoutes.js";
import jobRoutes from "./routes/jobRoutes.js";
import { createCorsOptions } from "./config/cors.js";
import { initSocket } from "./socket.js";

// Resolve server/.env reliably even if the server is started from the root folder
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, ".env") });

const app = express();
// Trust Render's reverse proxy so rate limiting reads the real client IP
app.set("trust proxy", 1);

const httpServer = http.createServer(app);
initSocket(httpServer);
const PORT = process.env.PORT || 5000;

// Security and parsing middleware
app.use(helmet());
app.use(cors(createCorsOptions()));
app.use(express.json({ limit: "100kb" }));

// Rate-limit authentication endpoints to slow down brute-force attempts
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many authentication requests. Please try again later.",
  },
});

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
app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/jobs", jobRoutes);

// JSON 404 handler for unknown API routes
app.use("/api", (req, res) => {
  return res.status(404).json({ message: "API route not found." });
});

// Global error handler
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ message: "Invalid JSON in request body." });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ message: "Request body is too large." });
  }
  if (err.message === "Not allowed by CORS") {
    return res.status(403).json({ message: "Origin not allowed by CORS." });
  }
  console.error("Unhandled server error:", err.message);
  return res.status(500).json({ message: "Internal server error." });
});

// Connect to MongoDB and start the server
const startServer = async () => {
  const mongoUri = process.env.MONGO_URI;
  const jwtSecret = process.env.JWT_SECRET;

  if (!jwtSecret || jwtSecret.includes("your_super_secret_jwt_key")) {
    console.error(
      "Error: JWT_SECRET in server/.env is missing or still a placeholder. Set a strong secret before starting the server."
    );
    process.exit(1);
  }

  if (jwtSecret.length < 32) {
    console.warn(
      "Warning: JWT_SECRET is shorter than 32 characters. Use a longer random secret in production."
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
    console.log(`Server running on port ${PORT}`);
  });
};

startServer();
