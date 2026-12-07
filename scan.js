const router = require("express").Router();
const upload = require("../middleware/upload");
const { protect, optionalAuth } = require("../middleware/auth");
const {
  uploadScan,
  getHistory,
  getScanById,
  deleteScan,
} = require("../controllers/scanController");

// Upload — works for both guests and logged-in users
router.post("/upload", optionalAuth, upload.single("image"), uploadScan);

// History — requires auth
router.get("/scans", protect, getHistory);

// Single scan — optional auth
router.get("/scans/:id", optionalAuth, getScanById);

// Delete — requires auth
router.delete("/scans/:id", protect, deleteScan);

module.exports = router;
