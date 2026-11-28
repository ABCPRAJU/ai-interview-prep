const Groq = require("groq-sdk");
const Attempt = require("../models/attemptModel");

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns true if the generated text is a valid single interview question.
 * Rules:
 *  - Must end with exactly one "?"
 *  - Must not contain more than one "?"
 *  - Must not be longer than 200 characters (sanity cap)
 *  - Must not start with "Sure", "Of course", "Certainly" (AI filler)
 */
function isValidQuestion(text, interviewType = "Technical") {
  if (!text || typeof text !== "string") return false;
  const trimmed = text.trim();

  const questionMarkCount = (trimmed.match(/\?/g) || []).length;
  if (questionMarkCount !== 1) return false;               // multiple questions
  if (!trimmed.endsWith("?")) return false;                // doesn't end cleanly
  if (trimmed.length > 200) return false;                  // too long / combined
  if (/^(sure|of course|certainly|great|absolutely)/i.test(trimmed)) return false; // filler

  // Interview type specific validation
  if (interviewType === "Behavioral" || interviewType === "HR") {
    // Reject explicit tech theory questions in non-technical interviews
    if (/\b(html|css|javascript|react|node|sql|database|api|http|explain how)\b/i.test(trimmed)) {
      return false;
    }
  }

  return true;
}

/**
 * Extract project names mentioned in the resume text so we can
 * prioritize them in the system prompt.
 */
function extractProjectHints(cvText) {
  if (!cvText) return "";
  // Grab lines that look like project titles (capitalised short phrases)
  const lines = cvText.split("\n").map(l => l.trim()).filter(Boolean);
  const projectLines = lines.filter(l =>
    /project|built|developed|created|implemented|designed/i.test(l) && l.length < 120
  );
  return projectLines.slice(0, 5).join(" | ");
}

/**
 * Core LLM call — returns raw string content from Groq.
 */
async function callGroq(systemMsg, userMsg, maxTokens = 120) {
  const response = await groq.chat.completions.create({
    model: "llama-3.3-70b-versatile",
    messages: [
      { role: "system", content: systemMsg },
      { role: "user",   content: userMsg  },
    ],
    max_tokens: maxTokens,
    temperature: 0.7,
  });
  return response.choices[0].message.content.trim();
}

// ─────────────────────────────────────────────────────────────────────────────
// SYSTEM PROMPT FACTORY
// ─────────────────────────────────────────────────────────────────────────────

function buildSystemPrompt(lang, cvText, interviewType) {
  const langRules = {
    Hindi:   "You MUST write ONLY in Hindi (Devanagari script). No English words.",
    Marathi: "You MUST write ONLY in Marathi (Devanagari script). No English words.",
    English: "You MUST write ONLY in English.",
  };
  const langRule = langRules[lang] || langRules["English"];
  const projectHints = extractProjectHints(cvText);

  let typeSpecificInstructions = "";
  let typeSpecificExamples = "";

  if (interviewType === "Behavioral") {
    typeSpecificInstructions = `
FOCUS: Behavioral and situational questions.
- Ask about teamwork, conflict resolution, dealing with challenges, or problem-solving experiences.
- NEVER ask technical theory questions (like explaining HTML/CSS or syntax).
- Ask about real-world situations.`;
    typeSpecificExamples = `
BAD EXAMPLES:
- "Can you explain how React hooks work?"
- "What is the difference between SQL and NoSQL?"

GOOD EXAMPLES:
- "Tell me about a challenge you faced during a recent project."
- "Describe a situation where your team disagreed on an approach."
- "How did you manage tight deadlines during development?"`;
  } else if (interviewType === "HR") {
    typeSpecificInstructions = `
FOCUS: HR and personality questions.
- Ask about career goals, strengths/weaknesses, motivations, or company fit.
- NEVER ask coding, technical, or architecture questions.
- Keep it conversational, professional, and high-level.`;
    typeSpecificExamples = `
BAD EXAMPLES:
- "How did you structure the backend API?"
- "What algorithms did you use to parse the resume?"

GOOD EXAMPLES:
- "Tell me about yourself and your background."
- "Why do you want to work in the AI field?"
- "What would you say is your biggest professional weakness?"`;
  } else {
    // Default to Technical
    typeSpecificInstructions = `
FOCUS: Technical, architectural, and implementation questions.
- Focus on projects, architecture, and coding choices.
${projectHints ? `FIRST PRIORITY — Ask about these specific projects from their resume:\n"${projectHints}"` : "Ask practical, scenario-based domain questions."}
- SECOND PRIORITY — Ask about specific technologies or tools in their resume.
- Avoid generic definitions.`;
    typeSpecificExamples = `
BAD EXAMPLES:
- "Can you explain semantic HTML tags with an example?"
- "What is the difference between == and ===?"

GOOD EXAMPLES:
- "How did you handle real-time updates in your project?"
- "Why did you choose MongoDB over a SQL database for this?"
- "What was the trickiest bug you ran into while building this feature?"`;
  }

  return `You are a friendly, senior interviewer conducting a real job interview.

LANGUAGE RULE: ${langRule}

INTERVIEW TYPE: ${interviewType || "Technical"}
${typeSpecificInstructions}

YOUR ONLY JOB: Ask EXACTLY ONE interview question per response.

STRICT OUTPUT RULES — violating any rule is a failure:
1. Output ONLY the question text. No intro, no explanation.
2. The question MUST end with exactly one "?". Never output two questions.
3. Maximum 1 sentence OR 2 very short lines. No long multi-part questions.
4. Do NOT combine multiple concepts: "Explain X and give an example" is FORBIDDEN.
5. Sound like a real human interviewer.
${typeSpecificExamples}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// GENERATE RESPONSE  (POST /api/ai/generate)
// ─────────────────────────────────────────────────────────────────────────────

exports.generateResponse = async (req, res) => {
  try {
    const {
      interviewType,
      jobDesc,
      previousQuestion,
      previousAnswer,
      cvText,
      weaknesses,
      language,
      difficulty
    } = req.body;

    const lang = (language || "English").trim();
    const role = interviewType || "Technical";
    const systemMsg = buildSystemPrompt(lang, cvText, role);

    // ── Build the user-facing prompt ─────────────────────────────────────────
    let userMsg;

    if (previousQuestion && previousAnswer) {
      // Follow-up question based on last answer
      userMsg = `Resume context:\n${cvText || "Not provided"}

The candidate just answered this question:
"${previousQuestion}"

Their answer was:
"${previousAnswer}"

${weaknesses && weaknesses.length > 0
  ? `Note: they have shown weakness in: ${weaknesses.join(", ")}. You may probe that area.`
  : ""}

Ask ONE short follow-up ${role} interview question that digs into their answer or explores a related area. Return ONLY the question.`;

    } else if (jobDesc || role) {
      // First question
      userMsg = `Resume / Context provided:\n${cvText || "Not provided"}

Domain / Job Description: ${jobDesc || "Not provided"}
Difficulty Level: ${difficulty || "Basic"}

${weaknesses && weaknesses.length > 0
  ? `Areas to potentially explore: ${weaknesses.join(", ")}`
  : ""}

Ask ONE opening ${role} interview question. Return ONLY the question.`;

    } else {
      return res.status(400).json({ message: "Job description or interview type is required." });
    }

    // ── Call LLM with auto-retry if question is invalid ──────────────────────
    const MAX_RETRIES = 3;
    let question = "";
    let attempts = 0;

    while (attempts < MAX_RETRIES) {
      attempts++;
      const raw = await callGroq(systemMsg, userMsg, 120);
      // Strip any accidental quotes the model wraps around the question
      question = raw.replace(/^["']|["']$/g, "").trim();

      if (isValidQuestion(question, role)) break;

      console.warn(`[AI] Retry ${attempts}: Invalid question generated: "${question}"`);

      // On last retry, forcibly truncate to first sentence ending in "?"
      if (attempts === MAX_RETRIES) {
        const firstQ = question.split("?")[0];
        question = firstQ ? firstQ.trim() + "?" : question;
        console.warn(`[AI] Force-truncated to: "${question}"`);
      }
    }

    return res.json({ reply: question });

  } catch (err) {
    console.error("AI Generation Error:", err);
    return res.status(500).json({ message: "AI generation failed. Please try again." });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// EVALUATE ANSWER  (POST /api/ai/evaluate)
// ─────────────────────────────────────────────────────────────────────────────

exports.evaluateAnswer = async (req, res) => {
  try {
    const { question, answer, username } = req.body;

    if (!question || !answer)
      return res.status(400).json({ message: "Both question and answer are required." });

    // Guard: too short to evaluate meaningfully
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

    const evalPrompt = `You are an expert technical interviewer. Evaluate the following candidate answer.
Return ONLY valid JSON in this exact shape — no extra text:
{
  "score": <number 1-10>,
  "confidence": "<high|medium|low>",
  "strengths": ["<one short strength>"],
  "improvements": ["<one short improvement>"],
  "feedback": "<exactly 1 sentence of encouraging, specific, human-like feedback>"
}

Question: ${question}
Candidate Answer: ${answer}`;

    const response = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [{ role: "user", content: evalPrompt }],
      max_tokens: 250,
      temperature: 0.4,
      response_format: { type: "json_object" },
    });

    const content = response.choices[0].message.content;
    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch {
      parsed = { feedback: content };
    }

    // Persist attempt (non-fatal if DB write fails)
    if (parsed.score != null) {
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
        console.error("Failed to save attempt:", saveErr.message);
      }
    }

    return res.json({ result: parsed });

  } catch (err) {
    console.error("AI Evaluation Error:", err);
    return res.status(500).json({ message: "Evaluation failed. Please try again." });
  }
};
