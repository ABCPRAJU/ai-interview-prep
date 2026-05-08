const express = require("express");
const router = express.Router();
const upload = require("../middleware/upload");
const { uploadCV } = require("../controllers/cvController");

// Use upload.single("cv") -> matching the FormData field name from frontend
router.post("/upload", upload.single("cv"), uploadCV);

module.exports = router;
