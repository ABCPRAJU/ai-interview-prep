const Groq = require("groq-sdk");

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY
});

async function generateInterviewQuestion(domain) {

  const response = await groq.chat.completions.create({
    model: "llama-3.3-70b-versatile",
    messages: [
      {
        role: "system",
        content: "You are a professional technical interviewer."
      },
      {
        role: "user",
        content: `Ask one interview question for a ${domain} developer.`
      }
    ],
    temperature: 0.7
  });

  return response.choices[0].message.content;
}

module.exports = { generateInterviewQuestion };