const express = require("express");
const router = express.Router();
const { startInterview, saveAnswer, getInterviewResult, getInterviewHistory } = require("../controllers/interviewController");

router.post("/start", startInterview);
router.post("/save", saveAnswer);
router.get("/result/:id", getInterviewResult);
router.get("/history", getInterviewHistory);

module.exports = router;
