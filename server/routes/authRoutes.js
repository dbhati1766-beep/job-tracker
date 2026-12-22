import express from "express";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

const EMAIL_REGEX = /^[^\s@.]+(?:\.[^\s@.]+)*@[^\s@.]+(?:\.[^\s@.]+)+$/;
const MAX_EMAIL_LENGTH = 254;
const MAX_PASSWORD_LENGTH = 128;

const formatUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

const createToken = (userId) => {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.includes("your_super_secret_jwt_key")) {
    throw new Error("JWT_SECRET is missing or still a placeholder in server/.env");
  }

  return jwt.sign({ userId: String(userId) }, secret, {
    algorithm: "HS256",
    expiresIn: "7d",
  });
};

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

const validateRegisterInput = (body = {}) => {
  const errors = {};
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!name) {
    errors.name = "Name is required.";
  } else if (name.length < 2) {
    errors.name = "Name must be at least 2 characters.";
  } else if (name.length > 80) {
    errors.name = "Name must be at most 80 characters.";
  }

  if (!email) {
    errors.email = "Email is required.";
  } else if (email.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(email)) {
    errors.email = "Please enter a valid email address.";
  }

  if (!password) {
    errors.password = "Password is required.";
  } else if (password.length < 6) {
    errors.password = "Password must be at least 6 characters.";
  } else if (password.length > MAX_PASSWORD_LENGTH) {
    errors.password = "Password must be at most 128 characters.";
  }

  return { errors, cleanData: { name, email, password } };
};

const validateLoginInput = (body = {}) => {
  const errors = {};
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email) {
    errors.email = "Email is required.";
  } else if (email.length > MAX_EMAIL_LENGTH || !EMAIL_REGEX.test(email)) {
    errors.email = "Please enter a valid email address.";
  }

  if (!password) {
    errors.password = "Password is required.";
  } else if (password.length > MAX_PASSWORD_LENGTH) {
    errors.password = "Password must be at most 128 characters.";
  }

  return { errors, cleanData: { email, password } };
};

// POST /api/auth/register
router.post("/register", async (req, res) => {
  try {
    if (!ensureDatabaseConnected(res)) return;

    const { errors, cleanData } = validateRegisterInput(req.body);
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        message: "Validation failed.",
        errors,
      });
    }

    const existingUser = await User.findOne({ email: cleanData.email });
    if (existingUser) {
      return res.status(409).json({
        message: "An account with this email already exists.",
      });
    }

    const user = await User.create(cleanData);
    const token = createToken(user._id);

    return res.status(201).json({
      message: "User registered successfully.",
      token,
      user: formatUser(user),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "An account with this email already exists.",
      });
    }
    if (error.name === "ValidationError") {
      const errors = {};
      for (const [field, detail] of Object.entries(error.errors)) {
        errors[field] = detail.message;
      }
      return res.status(400).json({
        message: "Validation failed.",
        errors,
      });
    }
    console.error("Register error:", error.message);
    return res.status(500).json({
      message: "Server error during registration.",
    });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  try {
    if (!ensureDatabaseConnected(res)) return;

    const { errors, cleanData } = validateLoginInput(req.body);
    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        message: "Validation failed.",
        errors,
      });
    }

    // Explicitly include password because it has select: false in User model
    const user = await User.findOne({ email: cleanData.email }).select(
      "+password"
    );
    if (!user) {
      return res.status(401).json({
        message: "Invalid email or password.",
      });
    }

    const isPasswordMatch = await user.comparePassword(cleanData.password);
    if (!isPasswordMatch) {
      return res.status(401).json({
        message: "Invalid email or password.",
      });
    }

    const token = createToken(user._id);

    return res.status(200).json({
      message: "Login successful.",
      token,
      user: formatUser(user),
    });
  } catch (error) {
    console.error("Login error:", error.message);
    return res.status(500).json({
      message: "Server error during login.",
    });
  }
});

// GET /api/auth/me (protected)
router.get("/me", authMiddleware, (req, res) => {
  return res.status(200).json({
    user: formatUser(req.user),
  });
});

export default router;
