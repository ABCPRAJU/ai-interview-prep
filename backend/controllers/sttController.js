const Groq = require("groq-sdk");
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

exports.transcribeAudio = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No audio file uploaded" });
    }

    console.log("Uploaded file size:", req.file.size);
    console.log("Uploaded file mimetype:", req.file.mimetype);

    // Reject very small files (< 5KB)
    if (req.file.size < 5120) {
      console.warn("File rejected: too small.");
      return res.status(400).json({ error: "Audio file too small or empty" });
    }

    // 3. FILE SIZE VALIDATION (10MB limit)
    if (req.file.size > 10 * 1024 * 1024) {
      return res.status(400).json({ error: "Audio file too large" });
    }

    // Since the Groq SDK expects a file stream (or something fs.createReadStream can read), 
    // we need to temporarily dump the memory buffer to disk to pass it.
    const tempFileName = `audio-${crypto.randomBytes(6).toString("hex")}.webm`;
    const tempFilePath = path.join(os.tmpdir(), tempFileName);

    fs.writeFileSync(tempFilePath, req.file.buffer);

    // Call Groq Whisper API
    // 4. IMPROVED WHISPER TRANSCRIPTION PARAMETERS
    const response = await groq.audio.transcriptions.create({
      file: fs.createReadStream(tempFilePath),
      model: "whisper-large-v3",
      response_format: "json",
      language: "en" 
    });

    // Cleanup the temporary file
    fs.unlinkSync(tempFilePath);

    res.status(200).json({
      text: response.text
    });
  } catch (error) {
    console.error("Transcription Error:", error);
    res.status(500).json({ message: "Failed to transcribe audio" });
  }
};
