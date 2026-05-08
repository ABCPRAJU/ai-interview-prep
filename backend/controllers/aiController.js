const Groq = require("groq-sdk");
const Attempt = require("../models/attemptModel");
const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

// ✅ Generate AI Response
exports.generateResponse = async (req, res) => {
  try {
    const { prompt, previousQuestion, previousAnswer, cvText, weaknesses, language } = req.body;

    // Resolve language for follow-up enforcement
    const lang = (language || 'English').trim();
    const langInstructions = {
      Hindi:   'You MUST respond ONLY in Hindi (Devanagari script). Any English words or sentences will cause an immediate failure.',
      Marathi: 'You MUST respond ONLY in Marathi (Devanagari script). Any English words or sentences will cause an immediate failure.',
      English: 'You MUST respond ONLY in English.',
    };
    const langRule = langInstructions[lang] || langInstructions['English'];

    let systemMessage = `You are an expert AI Technical Interviewer.
CRITICAL INSTRUCTION: ${langRule}
If you output any text in a different language or mix languages, it is a severe failure. Always follow the language rule strictly.`;

    let finalPrompt = prompt;

    // If both previousQuestion and previousAnswer exist, generate a follow-up
    if (previousQuestion && previousAnswer) {
      finalPrompt = `Candidate's Resume:\n${cvText || 'Not provided'}\n
The candidate has answered the following interview question.

Previous Question:
${previousQuestion}

Candidate Answer:
${previousAnswer}

Ask EXACTLY ONE short follow-up interview question that probes deeper into the candidate's understanding based on their previous answer. Keep it to a maximum of 1-2 lines. Return ONLY the question text in ${lang}, no conversational filler or multiple questions.`;
    }

    if (weaknesses && weaknesses.length > 0) {
      finalPrompt += `\n\nNote: The candidate recently struggled with: ${weaknesses.join(", ")}. If appropriate, tailor your question to test these areas.`;
    }

    if (!finalPrompt)
      return res.status(400).json({ message: "A prompt or context is required to generate a question" });

    const response = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [
        { role: "system", content: systemMessage },
        { role: "user", content: finalPrompt }
      ],
      max_tokens: 300,
    });

    res.json({
      reply: response.choices[0].message.content,
    });
  } catch (err) {
    console.error("AI Error:", err);
    res.status(500).json({ message: "AI generation failed" });
  }
};

// ✅ Evaluate Candidate Answer
exports.evaluateAnswer = async (req, res) => {
  try {
    const { question, answer, username } = req.body;
    if (!question || !answer)
      return res
        .status(400)
        .json({ message: "Both question and answer required" });

    // ── Guard: partial/live chunks that are too short ──────────────────────────
    // Avoids calling the LLM for a few words mid-speech (no junk low scores).
    if (answer.trim().length < 30) {
      return res.json({
        result: {
          score: null,
          feedback: "Keep speaking — your answer is too short to evaluate yet.",
          tips: [],
          partial: true,
        },
      });
    }
    // ──────────────────────────────────────────────────────────────────────────

    const prompt = `You are an expert interviewer. Evaluate the candidate's answer based on clarity, relevance, confidence, and completeness. Return strict JSON format:
{"score": number(1-10), "confidence": "high/medium/low", "strengths": ["short point 1"], "improvements": ["short point 2"], "feedback": "Provide exactly 1 line of human-like, encouraging, and dynamic feedback (don't be repetitive). Avoid generic phrases."}.
Question: ${question}
Answer: ${answer}`;

    const response = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 250,
      response_format: { type: "json_object" },
    });

    const content = response.choices[0].message.content;
    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch {
      parsed = { feedback: content };
    }

    // Save attempt to MongoDB (only for non-partial, scored answers)
    if (parsed.score !== null && parsed.score !== undefined) {
      try {
        await Attempt.create({
          username: username || "guest",
          question,
          answer,
          score: parsed.score,
          confidence: parsed.confidence || "medium",
          feedback: parsed.feedback || "",
          strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
          improvements: Array.isArray(parsed.improvements) ? parsed.improvements : [],
        });
      } catch (saveErr) {
        console.error("Failed to save attempt to DB:", saveErr.message);
        // Non-fatal: still return the evaluation result to the client
      }
    }

    res.json({ result: parsed });
  } catch (err) {
    console.error("AI Evaluation Error:", err);
    res.status(500).json({ message: "Evaluation failed" });
  }
};
