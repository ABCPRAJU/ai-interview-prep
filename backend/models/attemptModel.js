const mongoose = require("mongoose");

const attemptSchema = new mongoose.Schema({
  username: {
    type: String,
    default: "guest",
  },
  question: {
    type: String,
    required: true,
  },
  answer: {
    type: String,
    required: true,
  },
  score: {
    type: Number,
  },
  confidence: {
    type: String,
  },
  feedback: {
    type: String,
  },
  strengths: {
    type: [String],
    default: [],
  },
  improvements: {
    type: [String],
    default: [],
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model("Attempt", attemptSchema);
