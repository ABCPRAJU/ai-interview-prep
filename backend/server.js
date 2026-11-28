require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const connectDB = require("./config/db");

const app = express();
app.use(cors());
app.use(express.json());
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use(express.static(path.join(__dirname, "../frontend"))); // Serve frontend

// Connect MongoDB
connectDB();

// Routes
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/ai", require("./routes/aiRoutes"));
app.use("/api/data", require("./routes/dataRoutes"));
app.use("/api/interview", require("./routes/interviewRoutes"));
app.use("/api/cv", require("./routes/cvRoutes"));
app.use("/api/stt", require("./routes/sttRoutes"));

// Serve index.html for all non-API routes (SPA fallback)
// NOTE: Express 5 + path-to-regexp v8 requires named wildcard syntax.
// Bare "*" is no longer valid — use "/{*path}" instead.
app.get("/{*path}", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/index.html"));
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () =>
  console.log(`🚀 Server running on port ${PORT}`)
);
