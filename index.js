require("dotenv").config();
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const mongoose = require("mongoose");
const path = require("path");

const authRoutes = require("./routes/auth");
const scanRoutes = require("./routes/scan");

const app = express();

// CORS — allow the central nginx proxy (port 80) and local dev (port 3000)
const allowedOrigins = [
  "http://localhost",        // central nginx reverse proxy (port 80)
  "http://localhost:80",
  "http://localhost:3000",   // local dev without Docker
  "http://nginx",            // internal Docker service name
  process.env.CLIENT_URL,
].filter(Boolean);

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json());
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

// Serve uploaded images statically
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Routes
app.use("/api/auth", authRoutes);
app.use("/api", scanRoutes);

// Health check
app.get("/api/health", (req, res) =>
  res.json({ status: "ok", service: "server", env: process.env.NODE_ENV })
);

// Global error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(err.status || 500).json({ error: err.message || "Internal server error" });
});

// MongoDB connection with retry
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI;
const MAX_RETRIES = 10;
const RETRY_DELAY_MS = 3000;

const connectWithRetry = async (attempt = 1) => {
  try {
    await mongoose.connect(MONGO_URI);
    console.log("✅ MongoDB connected");
    app.listen(PORT, "0.0.0.0", () =>
      console.log(`🚀 Server running on port ${PORT}`)
    );
  } catch (err) {
    if (attempt >= MAX_RETRIES) {
      console.error(`❌ MongoDB failed after ${MAX_RETRIES} attempts:`, err.message);
      process.exit(1);
    }
    console.warn(`⏳ MongoDB not ready (attempt ${attempt}/${MAX_RETRIES}), retrying in ${RETRY_DELAY_MS / 1000}s...`);
    setTimeout(() => connectWithRetry(attempt + 1), RETRY_DELAY_MS);
  }
};

connectWithRetry();
