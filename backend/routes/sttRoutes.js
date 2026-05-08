const express = require("express");
const router = express.Router();
const multer = require("multer");
const { transcribeAudio } = require("../controllers/sttController");

// Configure multer for memory storage (no permanent files)
const storage = multer.memoryStorage();
const upload = multer({ storage });

router.post("/transcribe", upload.single("audio"), transcribeAudio);

module.exports = router;
