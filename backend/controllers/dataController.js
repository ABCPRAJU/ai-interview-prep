const Attempt = require("../models/attemptModel");

// GET /api/data/results — fetch last 10 interview attempts
exports.getResults = async (req, res) => {
  try {
    const results = await Attempt.find()
      .sort({ createdAt: -1 })
      .limit(10);
    res.json({ results });
  } catch (err) {
    console.error("Error fetching results:", err.message);
    res.status(500).json({ message: "Failed to fetch results" });
  }
};

exports.saveJobInfo = async (req, res) => {
  const { username, jobDesc, language, interviewType } = req.body;
  return res.json({
    message: "Job info saved successfully",
    data: { username, jobDesc, language, interviewType },
  });
};

exports.uploadCV = (req, res) => {
  if (!req.file)
    return res.status(400).json({ message: "No file uploaded" });

  res.json({
    message: "CV uploaded successfully",
    path: req.file.path,
  });
};
