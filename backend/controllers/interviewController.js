const Interview = require("../models/interviewModel");
const jwt = require("jsonwebtoken");

// Helper to get userId from token if provided
const getUserId = (req) => {
  const token = req.headers.authorization?.split(" ")[1];
  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || "default_secret");
      return decoded.id;
    } catch (e) {
      return null;
    }
  }
  return null;
};

// Start a new interview
exports.startInterview = async (req, res) => {
  try {
    const { role } = req.body;
    let userId = getUserId(req);
    
    // Fallback logic for development if token is missing
    if (!userId) {
      // 24-byte hex string placeholder for MongoDB ObjectId
      userId = "000000000000000000000000"; 
    }

    const newInterview = await Interview.create({
      userId,
      role: role || "General",
      questions: [],
    });

    res.status(201).json({
      message: "Interview started successfully",
      interviewId: newInterview._id,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Save an answer
exports.saveAnswer = async (req, res) => {
  try {
    const { interviewId, question, answer, score, confidence, feedback, strengths, improvements } = req.body;

    if (!interviewId) {
      return res.status(400).json({ message: "interviewId is required" });
    }

    const interview = await Interview.findById(interviewId);
    if (!interview) {
      return res.status(404).json({ message: "Interview not found" });
    }

    if (interview.questions.length >= 5) {
      return res.status(400).json({ message: "Interview already contains maximum questions (5)" });
    }

    // Push new object into questions array
    interview.questions.push({
      question,
      answer,
      score,
      confidence,
      feedback,
      strengths: strengths || [],
      improvements: improvements || [],
    });

    await interview.save();

    res.status(200).json({ 
      message: "Answer saved successfully", 
      currentCount: interview.questions.length 
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Get final interview result
exports.getInterviewResult = async (req, res) => {
  try {
    const { id } = req.params;
    const interview = await Interview.findById(id);

    if (!interview) {
      return res.status(404).json({ message: "Interview not found" });
    }

    const totalQuestions = interview.questions.length;
    // Calculate totalScore using reduce()
    const totalScore = interview.questions.reduce((acc, q) => acc + (q.score || 0), 0);

    res.status(200).json({
      interview,
      totalScore,
      totalQuestions,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
};

// Get interview history for dashboard
exports.getInterviewHistory = async (req, res) => {
  try {
    let userId = getUserId(req);
    if (!userId) {
      userId = "000000000000000000000000"; // Fallback demo user
    }

    const interviews = await Interview.find({ userId }).sort({ createdAt: 1 });

    if (!interviews || interviews.length === 0) {
      return res.status(200).json({
        totalInterviews: 0,
        averageScore: 0,
        history: [],
      });
    }

    let globalScoreSum = 0;
    let validInterviewCount = 0;
    const historyData = [];

    // Map each interview into a stat block
    interviews.forEach((interview, index) => {
       if (interview.questions.length > 0) {
         // average score of this particular interview out of 10
         const localSum = interview.questions.reduce((acc, q) => acc + (q.score || 0), 0);
         const localAvg = localSum / interview.questions.length;
         
         globalScoreSum += localAvg;
         validInterviewCount++;

         historyData.push({
           interviewNumber: index + 1,
           role: interview.role,
           createdAt: interview.createdAt,
           scoreTitle: `Interview #${index + 1}`,
           averageScore: parseFloat(localAvg.toFixed(1))
         });
       }
    });

    const overallAverage = validInterviewCount > 0 ? (globalScoreSum / validInterviewCount) : 0;

    res.status(200).json({
      totalInterviews: validInterviewCount,
      averageScore: parseFloat(overallAverage.toFixed(1)),
      history: historyData,
    });

  } catch (error) {
    res.status(500).json({ message: "Failed to fetch interview history", error: error.message });
  }
};
