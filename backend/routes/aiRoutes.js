const express = require("express");
const router = express.Router();
const {
  generateResponse,
  evaluateAnswer,
} = require("../controllers/aiController");

router.post("/generate", generateResponse);
router.post("/evaluate", evaluateAnswer);

module.exports = router;
