const DEFAULT_ORIGINS = ["http://localhost:5173"];

export const getAllowedOrigins = () => {
  const configured = process.env.CLIENT_URL;
  if (!configured || !configured.trim()) {
    return DEFAULT_ORIGINS;
  }

  return configured
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
};

export const createCorsOptions = () => {
  const allowedOrigins = getAllowedOrigins();

  return {
    origin: (origin, callback) => {
      // Allow same-origin / non-browser clients (curl, PowerShell, Postman)
      if (!origin) {
        return callback(null, true);
      }

      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      const corsError = new Error("Not allowed by CORS");
      corsError.status = 403;
      return callback(corsError);
    },
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  };
};
