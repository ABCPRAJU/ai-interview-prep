const fetch = require("node-fetch-commonjs") || fetch; // Node 18+ has built in fetch
const { exec } = require("child_process");

async function runTest() {
  console.log("Starting server...");
  const server = exec("node server.js", { cwd: __dirname });
  
  await new Promise(res => setTimeout(res, 3000)); // Wait for server to start

  try {
    console.log("Sending first question request (normal)...");
    const res1 = await fetch("http://localhost:5000/api/ai/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Ask me a basic JS question." })
    });
    const data1 = await res1.json();
    console.log("Q1 AI Response:", data1);

    console.log("\nSending follow-up question request...");
    const res2 = await fetch("http://localhost:5000/api/ai/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "Ask me a basic JS question.",
        previousQuestion: data1.reply || "What is a closure?",
        previousAnswer: "It is a function combined with its lexical environment.",
        cvText: "Experience with React and Node.js."
      })
    });
    const data2 = await res2.json();
    console.log("Follow-up AI Response:", data2);
  } catch (err) {
    console.error("Test failed:", err);
  } finally {
    console.log("Killing server...");
    server.kill();
    process.exit(0);
  }
}

runTest();
