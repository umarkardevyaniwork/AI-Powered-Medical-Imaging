const mongoose = require("mongoose");

const scanSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null, // allow anonymous scans
    },
    imagePath: { type: String, required: true },
    originalName: { type: String, required: true },
    prediction: { type: String, required: true },
    confidence: { type: Number, required: true },
    allProbabilities: { type: Map, of: Number, default: {} },
    modelType: { type: String, default: "simulation" },
    scanType: {
      type: String,
      enum: ["X-Ray", "MRI", "CT", "Unknown"],
      default: "Unknown",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Scan", scanSchema);
