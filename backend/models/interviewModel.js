const mongoose = require("mongoose");

const interviewSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  role: {
    type: String,
    default: "General",
  },
  questions: [
    {
      question: String,
      answer: String,
      score: Number,
      confidence: String,
      feedback: String,
      strengths: [String],
      improvements: [String],
    },
  ],
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model("Interview", interviewSchema);
