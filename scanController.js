const fs = require("fs");
const path = require("path");
const axios = require("axios");
const FormData = require("form-data");
const Scan = require("../models/Scan");

const AI_URL = process.env.AI_SERVICE_URL || "http://localhost:5001";

// Detect scan type from filename heuristic
const detectScanType = (filename) => {
  const lower = filename.toLowerCase();
  if (lower.includes("mri")) return "MRI";
  if (lower.includes("ct")) return "CT";
  if (lower.includes("xray") || lower.includes("x-ray") || lower.includes("chest"))
    return "X-Ray";
  return "Unknown";
};

// POST /api/upload
const uploadScan = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No image uploaded" });

  const filePath = req.file.path;

  try {
    // Forward image to Python AI service
    const form = new FormData();
    form.append("image", fs.createReadStream(filePath), req.file.originalname);

    const aiResponse = await axios.post(`${AI_URL}/predict`, form, {
      headers: form.getHeaders(),
      timeout: 30000,
    });

    const { prediction, confidence, all_probabilities, model_type } =
      aiResponse.data;

    // Persist to MongoDB
    const scan = await Scan.create({
      userId: req.user?.id || null,
      imagePath: req.file.filename,
      originalName: req.file.originalname,
      prediction,
      confidence,
      allProbabilities: all_probabilities || {},
      modelType: model_type || "simulation",
      scanType: detectScanType(req.file.originalname),
    });

    res.json({
      scanId: scan._id,
      prediction,
      confidence,
      allProbabilities: all_probabilities || {},
      scanType: scan.scanType,
      modelType: model_type,
      timestamp: scan.createdAt,
    });
  } catch (err) {
    // Clean up uploaded file on error
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    if (err.code === "ECONNREFUSED" || err.code === "ENOTFOUND") {
      return res
        .status(503)
        .json({ error: "AI service unavailable. Is the Python server running?" });
    }
    console.error("Upload error:", err.message);
    res.status(500).json({ error: "Analysis failed", detail: err.message });
  }
};

// GET /api/scans — paginated history
const getHistory = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(50, parseInt(req.query.limit) || 10);
    const skip = (page - 1) * limit;

    const filter = req.user ? { userId: req.user.id } : {};

    const [scans, total] = await Promise.all([
      Scan.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Scan.countDocuments(filter),
    ]);

    res.json({
      scans,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch history" });
  }
};

// GET /api/scans/:id
const getScanById = async (req, res) => {
  try {
    const scan = await Scan.findById(req.params.id);
    if (!scan) return res.status(404).json({ error: "Scan not found" });
    res.json(scan);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch scan" });
  }
};

// DELETE /api/scans/:id
const deleteScan = async (req, res) => {
  try {
    const scan = await Scan.findById(req.params.id);
    if (!scan) return res.status(404).json({ error: "Scan not found" });

    // Only owner can delete
    if (req.user && scan.userId && scan.userId.toString() !== req.user.id) {
      return res.status(403).json({ error: "Not authorized" });
    }

    // Remove image file
    const filePath = path.join(__dirname, "../uploads", scan.imagePath);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    await scan.deleteOne();
    res.json({ message: "Scan deleted" });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete scan" });
  }
};

module.exports = { uploadScan, getHistory, getScanById, deleteScan };
