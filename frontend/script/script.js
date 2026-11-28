/* =================================================================
   AI Interview Platform — script.js (REDESIGNED)
   Modern dashboard SPA with sidebar navigation + difficulty levels.
   ================================================================= */

/* ========= GLOBAL STATE ========= */
let currentInterviewId = null;
let questionCount = 0;
const MAX_QUESTIONS = 5;
let lastQuestion = '';
let lastAnswer = '';
let mediaRecorder = null;   // always fresh per recording session
let audioChunks = [];
let micStream   = null;    // mic getUserMedia stream — released after every session

/* ========= TEXT-TO-SPEECH ========= */
let isVoiceInterviewerEnabled = false;
let browserVoices = [];

if (window.speechSynthesis) {
  window.speechSynthesis.onvoiceschanged = () => {
    browserVoices = window.speechSynthesis.getVoices();
  };
}

/* ========= UTILITIES ========= */
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
  const icon = icons[type] || icons['info'];

  const toast = document.createElement('div');
  toast.className = `custom-toast ${type}`;
  toast.innerHTML = `<span style="font-size:1.1rem">${icon}</span><span>${message}</span>`;
  
  container.appendChild(toast);
  
  // Trigger animation
  requestAnimationFrame(() => {
    toast.classList.add('show');
  });

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

function openResumeModal() {
  const cvText = document.getElementById('cvText')?.value || '';
  const modalBody = document.getElementById('resumeModalBody');
  if (modalBody) {
    modalBody.textContent = cvText || 'No resume uploaded yet.';
  }
  
  if (window.bootstrap) {
    const modal = new bootstrap.Modal(document.getElementById('resumeModal'));
    modal.show();
  }
}

/* ========= ALL PANEL IDs ========= */
const ALL_PANELS = [
  'featureOverviewPanel',
  'startInterviewPanel',
  'performancePanel',
  'progressPanel',
  'activityPanel',
  'feedbackPanel',
  'mcqPanel',
  'notesPanel',
];

/* ========= AUTH / LOGIN ========= */
async function login() {
  const username = (document.getElementById('username')?.value || '').trim();
  const password = (document.getElementById('password')?.value || '').trim();

  if (!username || !password) {
    showToast('Please enter both username and password.', 'warning');
    return;
  }

  try {
    const loginRes = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });

    if (loginRes.ok) {
      const data = await loginRes.json();
      localStorage.setItem('token', data.token);
      localStorage.setItem('username', username);
      showDashboard(username);
      return;
    }

    // Auto-register if login fails
    const regRes = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });

    if (regRes.ok) {
      const newLoginRes = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const newData = await newLoginRes.json();
      localStorage.setItem('token', newData.token);
      localStorage.setItem('username', username);
      showDashboard(username);
      showToast('Registered & logged in!', 'success');
      return;
    }

    // Demo fallback
    showDashboard(username);
    showToast('Backend not reachable. Opened in demo mode.', 'error');
  } catch (err) {
    console.warn('Backend not reachable. Demo mode.', err);
    showDashboard(username);
    showToast('Backend not reachable. Opened in demo mode.', 'error');
  }
}

/* ========= SHOW DASHBOARD ========= */
function showDashboard(username) {
  const loginPage = document.getElementById('loginPage');
  const dashboardPage = document.getElementById('dashboardPage');
  if (!loginPage || !dashboardPage) return;

  loginPage.classList.remove('page-visible');
  dashboardPage.classList.add('page-visible');

  // Set username display and avatar initial
  const userDisplayEl = document.getElementById('userDisplay');
  const avatarInitial = document.getElementById('avatarInitial');
  if (userDisplayEl) userDisplayEl.innerText = username || 'User';
  if (avatarInitial) avatarInitial.innerText = (username || 'U')[0].toUpperCase();

  // Restore saved difficulty highlight
  const savedDiff = localStorage.getItem('interviewDifficulty') || 'basic';
  highlightDifficultyBtn(savedDiff);

  showPanel('featureOverviewPanel');
}

/* ========= PANEL NAVIGATION ========= */
function showPanel(panelId) {
  // Hide all panels
  ALL_PANELS.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.classList.add('panel-hidden');
      el.classList.remove('panel-enter');
    }
  });

  // Show target panel with animation
  const target = document.getElementById(panelId);
  if (target) {
    target.classList.remove('panel-hidden');
    // Trigger animation
    void target.offsetWidth;
    target.classList.add('panel-enter');
  }

  // Update sidebar active state
  const navItems = document.querySelectorAll('#sidebarNav li[data-panel]');
  navItems.forEach(li => {
    if (li.dataset.panel === panelId) {
      li.classList.add('active');
    } else {
      li.classList.remove('active');
    }
  });

  // Close user dropdown
  const dropdown = document.getElementById('userDropdown');
  if (dropdown) dropdown.classList.remove('active');

  // Load data when panels that need it become visible
  if (panelId === 'featureOverviewPanel' || panelId === 'performancePanel' || panelId === 'progressPanel') {
    if (window.renderProgress) window.renderProgress();
  }

  window.scrollTo(0, 0);
}

/* Backward-compatible helpers used by old inline onclick references in mock page */
function showMainSection()     { showPanel('featureOverviewPanel'); }
function showProgressPanel()   { showPanel('progressPanel'); }
function showActivityPanel()   { showPanel('activityPanel'); }
function showFeedbackPanel()   { showPanel('feedbackPanel'); }

/* ========= PAGE NAVIGATION (Dashboard ↔ Mock Test) ========= */
function goToMockPage() {
  const dashboardPage = document.getElementById('dashboardPage');
  const mockPage = document.getElementById('mockPage');
  if (!dashboardPage || !mockPage) return;

  // Update difficulty badge in mock navbar
  const diff = localStorage.getItem('interviewDifficulty') || 'basic';
  const badge = document.getElementById('mockDifficultyBadge');
  if (badge) {
    const labels = { basic: '🟢 Basic', moderate: '🟡 Moderate', tough: '🔴 Tough' };
    const classes = { basic: 'badge-basic', moderate: 'badge-moderate', tough: 'badge-tough' };
    badge.textContent = labels[diff] || '🟢 Basic';
    badge.className = 'badge-level ' + (classes[diff] || 'badge-basic');
  }

  dashboardPage.classList.remove('page-visible');
  mockPage.classList.add('page-visible');
  window.scrollTo(0, 0);
}

function goBackToDashboard() {
  const dashboardPage = document.getElementById('dashboardPage');
  const mockPage = document.getElementById('mockPage');
  if (!dashboardPage || !mockPage) return;
  mockPage.classList.remove('page-visible');
  dashboardPage.classList.add('page-visible');
  showPanel('featureOverviewPanel');
  window.scrollTo(0, 0);
}

/* ========= LOGOUT ========= */
function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('username');
  const dashboardPage = document.getElementById('dashboardPage');
  const mockPage = document.getElementById('mockPage');
  const loginPage = document.getElementById('loginPage');
  if (dashboardPage) dashboardPage.classList.remove('page-visible');
  if (mockPage) mockPage.classList.remove('page-visible');
  if (loginPage) loginPage.classList.add('page-visible');
}

/* ========= DIFFICULTY SELECTION ========= */
function setDifficulty(level) {
  localStorage.setItem('interviewDifficulty', level);
  highlightDifficultyBtn(level);

  const hints = {
    basic:    '🟢 Basic — Beginner-friendly questions covering core fundamentals.',
    moderate: '🟡 Moderate — Intermediate questions that test practical experience.',
    tough:    '🔴 Tough — Advanced/senior-level questions that challenge expertise.',
  };
  const hintEl = document.getElementById('difficultyHint');
  if (hintEl) hintEl.textContent = hints[level] || '';
}

function highlightDifficultyBtn(level) {
  ['basic', 'moderate', 'tough'].forEach(l => {
    const btn = document.getElementById('diff' + l.charAt(0).toUpperCase() + l.slice(1));
    if (btn) {
      btn.classList.toggle('active', l === level);
    }
  });
}

/* ========= FILE SELECT DISPLAY ========= */
function handleFileSelect(input) {
  const label = document.getElementById('selectedFileName');
  if (label && input.files.length) {
    label.textContent = '📎 ' + input.files[0].name;
  }
}

/* ========= CV UPLOAD ========= */
async function uploadCV() {
  const fileInput = document.getElementById('cvFile');
  const uploadStatus = document.getElementById('cvStatus');
  const cvPreview = document.getElementById('cvPreview');
  const cvTextEl = document.getElementById('cvText');
  const btn = document.getElementById('uploadCvBtn');

  if (!fileInput || !fileInput.files.length) {
    showToast('Please select a file to upload.', 'warning');
    return;
  }

  const file = fileInput.files[0];
  const formData = new FormData();
  formData.append('cv', file);

  if (btn) btn.disabled = true;
  if (uploadStatus) {
    uploadStatus.style.color = '#888';
    uploadStatus.innerText = '⏳ Uploading and parsing CV...';
  }

  try {
    const res = await fetch('/api/cv/upload', {
      method: 'POST',
      body: formData,
    });

    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.message || 'Failed to upload CV');
    }

    const data = await res.json();
    localStorage.setItem('cvText', data.text);

    if (uploadStatus) {
      uploadStatus.style.color = '#10b981';
      uploadStatus.innerText = '✅ CV uploaded and parsed successfully';
    }
    if (cvPreview) cvPreview.style.display = 'block';
    if (cvTextEl) cvTextEl.value = data.text;

  } catch (err) {
    console.error('CV Upload Error:', err);
    if (uploadStatus) {
      uploadStatus.style.color = '#ef4444';
      uploadStatus.innerText = `❌ ${err.message}`;
    }
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* ========= SAVE INFORMATION ========= */
function saveInfo() {
  const jobDesc      = (document.getElementById('jobDesc')?.value || '').trim();
  const interviewType = (document.getElementById('interviewType')?.value || '').trim();
  const language     = (document.getElementById('languageSelect')?.value || '').trim();

  if (!jobDesc) { showToast('Please enter the job description before saving.', 'warning'); return; }
  localStorage.setItem('initial_info', JSON.stringify({
    jobDesc, interviewType, language, savedAt: new Date().toISOString()
  }));
  showToast('Information saved successfully!', 'success');
}

/* ========= FEEDBACK ========= */
function submitFeedback() {
  const text = (document.getElementById('feedbackText')?.value || '').trim();
  if (!text) { showToast('Please enter your answer.', 'warning'); return; }
  showToast('Feedback submitted! AI will analyze it soon.', 'success');
}

/* ========= VOICE INTERVIEWER TOGGLE ========= */
function toggleVoiceInterviewer() {
  if (!window.speechSynthesis) {
    showToast('Your browser does not support Speech Synthesis (Text-to-Speech).', 'error');
    return;
  }
  isVoiceInterviewerEnabled = !isVoiceInterviewerEnabled;
  const btn = document.getElementById('ttsToggleBtn');
  if (!btn) return;
  if (isVoiceInterviewerEnabled) {
    btn.innerHTML = '🔇 Disable Voice';
    btn.classList.replace('btn-outline-primary', 'btn-danger');
  } else {
    btn.innerHTML = '🔊 Enable Voice';
    btn.classList.replace('btn-danger', 'btn-outline-primary');
    if (window.speechSynthesis.speaking) window.speechSynthesis.cancel();
  }
}

/* ========= LIVE FEEDBACK STATE ========= */
let liveChunks              = [];    // accumulate full-recording chunks for final Whisper
let ignoreOnStop            = false; // flag: skip Whisper when force-stopped between questions
let isLiveRecording         = false; // guard to skip stale async responses
const LIVE_PANEL_MAX        = 3;     // max coaching messages shown at once

let speechRecognition = null;
let lastSpeechTime = 0;
let liveWordsCount = 0;
let liveStartTime = 0;
let pauseCheckInterval = null;
let liveCooldowns = {
  wpm: 0,
  filler: 0,
  repetition: 0,
  offTopic: 0,
  examples: 0
};
let lastFullTranscript = "";


// Initialize SpeechRecognition if available
if (window.SpeechRecognition || window.webkitSpeechRecognition) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  speechRecognition = new SpeechRecognition();
  speechRecognition.continuous = true;
  speechRecognition.interimResults = true;
  
  speechRecognition.onresult = (event) => {
    if (!isLiveRecording) return;
    lastSpeechTime = Date.now();
    let interimTranscript = '';
    
    for (let i = event.resultIndex; i < event.results.length; ++i) {
      if (!event.results[i].isFinal) {
        interimTranscript += event.results[i][0].transcript;
      } else {
        const finalChunk = event.results[i][0].transcript;
        lastFullTranscript += " " + finalChunk;
        liveWordsCount += finalChunk.trim().split(/\s+/).filter(w => w.length > 0).length;
      }
    }
    const currentWordsCount = liveWordsCount + interimTranscript.trim().split(/\s+/).filter(w => w.length > 0).length;
    
    runHeuristics(interimTranscript, currentWordsCount);
  };
  
  speechRecognition.onend = () => {
    if (isLiveRecording) {
      try { speechRecognition.start(); } catch(e) {}
    }
  };
}

function extractKeywords(text) {
  if (!text) return [];
  const stopWords = ['the','is','in','at','of','on','and','a','to','it','for','with','as','by','this','that','from','your','you','can','me','tell','about','how','what','why','where','when','who','which','are','an'];
  const words = text.toLowerCase().replace(/[^\w\s]/g, '').split(/\s+/);
  return words.filter(w => w.length > 3 && !stopWords.includes(w));
}

function runHeuristics(interimTranscript, currentWordsCount) {
  const msgs = [];
  const lowerText = interimTranscript.toLowerCase();
  const now = Date.now();

  // Combine past final text and current interim for better analysis
  const fullText = (lastFullTranscript + " " + lowerText).trim();

  // WPM Check (after 10 seconds of speaking)
  const elapsedMs = now - liveStartTime;
  if (elapsedMs > 10000 && currentWordsCount > 10) {
    const wpm = (currentWordsCount / (elapsedMs / 1000)) * 60;
    if (wpm < 80 && (now - liveCooldowns.wpm > 15000)) {
      msgs.push({ type: 'warn', text: `Speaking too slowly (~${Math.round(wpm)} WPM). Try to pick up the pace.` });
      liveCooldowns.wpm = now;
    } else if (wpm > 170 && (now - liveCooldowns.wpm > 15000)) {
      msgs.push({ type: 'warn', text: `Speaking too quickly (~${Math.round(wpm)} WPM). Slow down.` });
      liveCooldowns.wpm = now;
    }
    // Removed the constant "Good speaking pace" to reduce UI spam
  }

  // Filler words
  const fillerMatches = (lowerText.match(/\b(um|uh|like|basically|you know|right)\b/gi) || []).length;
  if (fillerMatches >= 3 && (now - liveCooldowns.filler > 15000)) {
    msgs.push({ type: 'warn', text: `Try to reduce filler words (um, uh, like).` });
    liveCooldowns.filler = now;
  }

  // Repetition detection (simple sliding window of 4 words)
  if (currentWordsCount > 20 && (now - liveCooldowns.repetition > 20000)) {
    const words = fullText.split(/\s+/);
    if (words.length > 10) {
      const recentPhrase = words.slice(-4).join(" ");
      const previousText = words.slice(0, -4).join(" ");
      if (recentPhrase.length > 15 && previousText.includes(recentPhrase)) {
        msgs.push({ type: 'warn', text: `You are repeating the same point.` });
        liveCooldowns.repetition = now;
      }
    }
  }

  // Off-topic / Keywords detection
  if (currentWordsCount > 30 && (now - liveCooldowns.offTopic > 20000)) {
    const questionEl = document.getElementById('questionText');
    if (questionEl) {
      const qKeywords = extractKeywords(questionEl.innerText);
      if (qKeywords.length > 0) {
        // Check if candidate used ANY of the question keywords
        const aKeywords = extractKeywords(fullText);
        const overlap = qKeywords.some(kw => aKeywords.includes(kw));
        if (!overlap) {
          msgs.push({ type: 'warn', text: `Try to stay focused on the main question.` });
          liveCooldowns.offTopic = now;
        }
      }
    }
  }

  // Lack of examples
  if (currentWordsCount > 60 && (now - liveCooldowns.examples > 20000)) {
    const exampleWords = ['for example', 'instance', 'implemented', 'built', 'used', 'such as', 'like when'];
    const hasExample = exampleWords.some(ew => fullText.includes(ew));
    if (!hasExample) {
      // Changed 'info' to 'warn' so the panel handles it properly via updateLiveFeedbackPanel (type 'good' or 'warn')
      msgs.push({ type: 'warn', text: `Consider adding a specific example to support your answer.` });
      liveCooldowns.examples = now;
    }
  }

  if (msgs.length > 0) updateLiveFeedbackPanel(msgs);
}

/* ========= RENDER LIVE PANEL ========= */
function updateLiveFeedbackPanel(messages) {
  const panel = document.getElementById('liveFeedbackPanel');
  if (!panel) return;

  const msgContainer = document.getElementById('liveCoachingMessages');
  if (!msgContainer) return;

  if (panel.style.display === 'none') {
    panel.style.display = 'block';
    requestAnimationFrame(() => panel.classList.add('coaching-visible'));
  }

  // Deduplicate messages by prefix
  const uniqueMsgs = [];
  messages.reverse().forEach(m => {
    if (!uniqueMsgs.some(u => u.text.substring(0,10) === m.text.substring(0,10))) uniqueMsgs.push(m);
  });

  const slice = uniqueMsgs.slice(0, LIVE_PANEL_MAX);

  msgContainer.innerHTML = slice.map(m => {
    const icon  = m.type === 'good' ? '✅' : '⚠';
    const cls   = m.type === 'good' ? 'live-msg-good' : 'live-msg-warn';
    return `<div class="live-coaching-msg ${cls}">${icon} ${m.text}</div>`;
  }).join('');
}

/* ========= RESET INTERVIEW SESSION ========= */
// Forcefully tears down recording, intervals, and mic stream.
// Sets ignoreOnStop=true so the onstop handler skips Whisper transcription.
function resetInterviewSession() {
  ignoreOnStop = true;                                      // skip Whisper in onstop
  isLiveRecording  = false;

  if (pauseCheckInterval) { clearInterval(pauseCheckInterval); pauseCheckInterval = null; }
  if (speechRecognition) { try { speechRecognition.stop(); } catch(e) {} }

  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    try { mediaRecorder.stop(); } catch(e) { /* already stopped */ }
  }
  mediaRecorder = null;

  // Release mic — removes the browser recording indicator
  if (micStream) {
    micStream.getTracks().forEach(t => { try { t.stop(); } catch(e){} });
    micStream = null;
  }

  audioChunks         = [];
  liveChunks          = [];
  lastFullTranscript  = "";
  liveCooldowns       = { wpm: 0, filler: 0, repetition: 0, offTopic: 0, examples: 0 };
}

/* ========= WHISPER SPEECH-TO-TEXT ========= */
async function startAudioRecording() {
  // Always reset first — ensures no stale handlers or intervals from previous sessions
  resetInterviewSession();

  try {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });

    // Fresh MediaRecorder every session — prevents duplicate ondataavailable/onstop listeners
    let mimeType = 'audio/webm;codecs=opus';
    if (!MediaRecorder.isTypeSupported(mimeType)) {
      mimeType = 'audio/webm'; // Fallback
    }
    mediaRecorder       = new MediaRecorder(micStream, { mimeType });
    audioChunks         = [];
    liveChunks          = [];
    isLiveRecording     = true;
    ignoreOnStop        = false;   // this is a real session — onstop should transcribe

    // Start WebKit Speech Recognition
    if (speechRecognition) {
      liveStartTime = Date.now();
      lastSpeechTime = Date.now();
      liveWordsCount = 0;
      try { speechRecognition.start(); } catch(e) {}
      
      pauseCheckInterval = setInterval(() => {
        if (!isLiveRecording) return;
        if (Date.now() - lastSpeechTime > 6000 && (Date.now() - liveStartTime > 6000)) {
          updateLiveFeedbackPanel([{ type: 'warn', text: 'Long pause detected. Try to keep your flow.' }]);
          // Reset speech time to avoid repetitive messages
          lastSpeechTime = Date.now();
        }
      }, 1000);
    }

    const startBtn  = document.getElementById('startRecordBtn');
    const stopBtn   = document.getElementById('stopRecordBtn');
    const status    = document.getElementById('recordStatus');
    const submitBtn = document.getElementById('submitAnswerBtn');

    if (startBtn)  startBtn.style.display  = 'none';
    if (stopBtn)   stopBtn.style.display   = 'block';
    if (submitBtn) submitBtn.disabled      = true;   // block submit while mic is active
    if (status) {
      status.style.display = 'block';
      status.style.color   = '#4f46e5';
      status.innerHTML     = '<span class="live-pulse-dot"></span>🎙️ Listening… ⚡ Live Coaching Active';
    }

    // ── CHUNK handler: fires every 3 s ────────────────────────────────────
    mediaRecorder.ondataavailable = event => {
      if (event.data && event.data.size > 0) {
        audioChunks.push(event.data);   // accumulate for final Whisper blob
      }
    };

    // ── STOP handler: full blob → Whisper → fills answerInput ────────────
    mediaRecorder.onstop = async () => {
      // Force-stopped by resetInterviewSession() — skip Whisper, UI already reset elsewhere
      if (ignoreOnStop) { ignoreOnStop = false; return; }

      isLiveRecording = false;
      if (pauseCheckInterval) { clearInterval(pauseCheckInterval); pauseCheckInterval = null; }
      if (speechRecognition) { try { speechRecognition.stop(); } catch(e) {} }

      // Release mic tracks now that we have all the chunks
      if (micStream) {
        micStream.getTracks().forEach(t => { try { t.stop(); } catch(e){} });
        micStream = null;
      }

      const audioBlob = new Blob(audioChunks, { type: 'audio/webm;codecs=opus' });
      console.log("Final audio blob size:", audioBlob.size);

      // Minimum blob size validation before sending
      if (audioBlob.size < 5000) {
        console.warn("Audio blob too small, skipping transcription.");
        if (status) { status.style.color = '#ef4444'; status.innerText = '❌ Recording too short. Please try again.'; }
        if (startBtn)  startBtn.style.display = 'block';
        if (stopBtn)   stopBtn.style.display  = 'none';
        if (submitBtn) submitBtn.disabled      = false;
        audioChunks = [];
        return;
      }

      const formData  = new FormData();
      formData.append('audio', audioBlob, 'recording.webm');

      if (status) { status.innerText = '⏳ Finalising transcription…'; status.style.color = '#888'; }

      try {
        const response = await fetch('/api/stt/transcribe', {
          method: 'POST', body: formData,
        });
        if (!response.ok) throw new Error('Transcription request failed.');
        const data      = await response.json();
        const answerInput = document.getElementById('answerInput');
        if (answerInput && data.text) {
          answerInput.value = data.text.trim();
        }
        if (status) status.style.display = 'none';
      } catch (err) {
        console.error('Final Transcription Error:', err);
        if (status) { status.style.color = '#ef4444'; status.innerText = '❌ Failed to transcribe. Please type your answer.'; }
      } finally {
        if (startBtn)  startBtn.style.display = 'block';
        if (stopBtn)   stopBtn.style.display  = 'none';
        if (submitBtn) submitBtn.disabled      = false;   // re-enable submit after STT
        audioChunks         = [];
        liveChunks          = [];
      }
    };

    // 3-second timeslices for live chunk feedback
    mediaRecorder.start(3000);

  } catch (err) {
    console.error('Microphone Access Error:', err);
    isLiveRecording = false;
    if (micStream) { micStream.getTracks().forEach(t => t.stop()); micStream = null; }
    showToast('Could not access microphone. Please ensure microphone permissions are allowed.', 'error');
  }
}

// Graceful stop — onstop will fire and perform final Whisper transcription
function stopAudioRecording() {
  isLiveRecording = false;
  if (pauseCheckInterval) { clearInterval(pauseCheckInterval); pauseCheckInterval = null; }
  if (speechRecognition) { try { speechRecognition.stop(); } catch(e) {} }
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    try { mediaRecorder.stop(); } catch(e) { console.warn('stopAudioRecording:', e); }
  }
}

/* ========= INTERVIEW SESSION ========= */
async function startInterviewSession() {
  try {
    const info = JSON.parse(localStorage.getItem('initial_info') || '{}');
    const role = info.interviewType || 'General';

    const token   = localStorage.getItem('token');
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch('/api/interview/start', {
      method: 'POST', headers, body: JSON.stringify({ role }),
    });
    
    if (!res.ok) {
        let errorMessage = 'Failed to start interview session';
        try {
            const errorObj = await res.json();
            errorMessage = errorObj.message || errorObj.error || errorMessage;
        } catch(e) {}
        throw new Error(errorMessage);
    }

    const data = await res.json();
    currentInterviewId = data.interviewId;
    questionCount = 0;
    lastQuestion  = '';
    lastAnswer    = '';

    // Reset UI
    ['finalResultsBox', 'evaluationResult', 'liveFeedbackPanel', 'nextQuestionBtn'].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.style.display = 'none'; el.classList.remove('coaching-visible'); }
    });
    // Clear live coaching message container
    const liveMsg = document.getElementById('liveCoachingMessages');
    if (liveMsg) liveMsg.innerHTML = '';
    // Full teardown: stops MediaRecorder, releases mic, clears interval & timeouts
    resetInterviewSession();

    const answerInput = document.getElementById('answerInput');
    if (answerInput) answerInput.value = '';
    const subBtn = document.getElementById('submitAnswerBtn');
    if (subBtn) { subBtn.style.display = 'block'; subBtn.disabled = false; }
    const startRecord = document.getElementById('startRecordBtn');
    const stopRecord  = document.getElementById('stopRecordBtn');
    if (startRecord) startRecord.style.display = 'block';
    if (stopRecord)  stopRecord.style.display  = 'none';

    if (window.speechSynthesis) window.speechSynthesis.cancel();
    fetchInterviewQuestion();
  } catch (err) {
    console.error('Start Interview Error:', err);
    const isNetworkDown = err.message === 'Failed to fetch';
    const displayMsg = isNetworkDown 
      ? '❌ Backend is completely unreachable. Please check if Node is running.' 
      : `⚠️ Backend Error: ${err.message}`;
    showToast(displayMsg, 'error');
  }
}

async function fetchInterviewQuestion() {
  const qBox  = document.getElementById('questionBox');
  const qText = document.getElementById('questionText');
  const aInput = document.getElementById('answerInput');
  const subBtn = document.getElementById('submitAnswerBtn');
  const startBtn = document.getElementById('startRecordBtn');
  const stopBtn  = document.getElementById('stopRecordBtn');
  const recordStatus = document.getElementById('recordStatus');

  if (qBox)  qBox.style.display = 'block';
  if (qText) { 
    qText.style.color = '#888'; 
    qText.innerHTML = `<span class="spinner-border spinner-border-sm text-primary me-2" role="status"></span>Generating question ${questionCount + 1} of ${MAX_QUESTIONS}...`; 
  }
  if (aInput) aInput.value = '';

  const evalResult = document.getElementById('evaluationResult');
  if (evalResult) evalResult.style.display = 'none';

  // Force-stop any active recording without triggering Whisper transcription
  resetInterviewSession();

  // Reset live coaching panel for new question
  const coach = document.getElementById('liveFeedbackPanel');
  if (coach) { coach.style.display = 'none'; coach.classList.remove('coaching-visible'); }
  const liveMsg = document.getElementById('liveCoachingMessages');
  if (liveMsg) liveMsg.innerHTML = '';

  const nextBtn = document.getElementById('nextQuestionBtn');
  if (nextBtn) nextBtn.style.display = 'none';
  if (subBtn)  { subBtn.style.display = 'block'; subBtn.disabled = true; }

  // ── VOICE RECORDING RESET ──────────────────────────────────────────────────
  // evaluateAnswer() hides startRecordBtn via display:none. We must restore it
  // here for every question (2–5), not just the first one. Simply re-enabling
  // the button (disabled = true/false) is not enough — display must be reset.
  if (startBtn)     { startBtn.style.display = 'block'; startBtn.disabled = true; }
  if (stopBtn)      { stopBtn.style.display  = 'none'; }
  if (recordStatus) { recordStatus.style.display = 'none'; recordStatus.innerText = ''; }
  // ──────────────────────────────────────────────────────────────────────────

  try {
    const info      = JSON.parse(localStorage.getItem('initial_info') || '{}');
    const role      = info.interviewType || 'General';
    const jobDesc   = info.jobDesc || 'Software Engineer';
    const language  = info.language || 'English';
    const cvText    = localStorage.getItem('cvText') || '';

    // Difficulty modifier
    const difficulty = localStorage.getItem('interviewDifficulty') || 'basic';
    const diffMap = {
      basic:    'Basic',
      moderate: 'Moderate',
      tough:    'Tough',
    };
    const diffLabel = diffMap[difficulty] || 'Basic';

    const requestBody = {
      interviewType: role,
      jobDesc: jobDesc,
      language: language,
      difficulty: diffLabel,
      questionCount: questionCount
    };

    // Add weaknesses from memory
    const weaknessesStr = localStorage.getItem('interviewWeaknesses');
    if (weaknessesStr) {
      try {
        const wMap = JSON.parse(weaknessesStr);
        const topWeaknesses = Object.entries(wMap).sort((a,b)=>b[1]-a[1]).slice(0,3).map(w=>w[0]);
        if (topWeaknesses.length > 0) requestBody.weaknesses = topWeaknesses;
      } catch(e) {}
    }

    // Follow-up question logic (also language-aware)
    if (questionCount > 0 && lastQuestion && lastAnswer) {
      requestBody.previousQuestion = lastQuestion;
      requestBody.previousAnswer   = lastAnswer;
      if (cvText) requestBody.cvText = cvText;
    }

    const res = await fetch('/api/ai/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    });
    if (!res.ok) throw new Error('Failed to fetch from backend API');
    const data = await res.json();

    let questionText = data.reply || '';
    // Fallback if LLM generated something empty or obviously multi-part (lists, many newlines)
    if (!questionText || questionText.split('\n').length > 3 || questionText.match(/^\d\./m)) {
      console.warn("LLM returned invalid format, using fallback question.");
      questionText = "Could you walk me through your background and the most relevant experience for this role?";
    }

    if (qText) { qText.style.color = '#0f172a'; qText.innerText = questionText; }
    if (subBtn)  subBtn.disabled  = false;
    if (startBtn) startBtn.disabled = false;

    // TTS
    if (isVoiceInterviewerEnabled && window.speechSynthesis && data.reply) {
      window.speechSynthesis.cancel();
      const cleanedQuestion = data.reply.split('\n')[0];
      const utterThis = new SpeechSynthesisUtterance(cleanedQuestion);
      utterThis.rate = 1.05; utterThis.pitch = 1; utterThis.volume = 1;
      if (browserVoices.length > 0) utterThis.voice = browserVoices[0];
      window.speechSynthesis.speak(utterThis);
    }
  } catch (err) {
    console.error('AI Question Fetch Error:', err);
    if (qText)  { qText.style.color = '#ef4444'; qText.innerText = '❌ Error fetching question. Please ensure backend is running.'; }
    if (subBtn)  subBtn.disabled  = false;
    if (startBtn) startBtn.disabled = false;
  }
}

/* ========= EVALUATE ANSWER ========= */
async function evaluateAnswer() {
  const qText     = document.getElementById('questionText');
  const aInput    = document.getElementById('answerInput');
  const evalResult = document.getElementById('evaluationResult');
  const subBtn    = document.getElementById('submitAnswerBtn');
  const nextBtn   = document.getElementById('nextQuestionBtn');

  if (!qText || !aInput || !evalResult || !subBtn) return;

  const question = qText.innerText.trim();
  const answer   = aInput.value.trim();

  if (!answer)   { showToast('Please enter an answer before submitting.', 'warning'); return; }
  if (question.startsWith('⏳') || question.startsWith('❌')) { showToast('Please wait for a valid question.', 'warning'); return; }

  // Stop recording gracefully if still active (user submitted without pressing Stop)
  if (isLiveRecording) stopAudioRecording();
  if (window.speechSynthesis) window.speechSynthesis.cancel();

  evalResult.style.display = 'block';
  evalResult.innerHTML = "<p class='p-3 text-muted mb-0'><span class='spinner-border spinner-border-sm text-primary me-2' role='status'></span>Analyzing your answer...</p>";
  subBtn.disabled = true;
  const startBtn = document.getElementById('startRecordBtn');
  if (startBtn) startBtn.style.display = 'none';

  try {
    const evalRes = await fetch('/api/ai/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, answer, username: localStorage.getItem('username') || 'guest' }),
    });
    if (!evalRes.ok) throw new Error('Failed to evaluate answer.');

    const data      = await evalRes.json();
    const resultObj = data.result || {};
    const score     = parseInt(resultObj.score) || 0;
    const confidence = resultObj.confidence || 'medium';
    const strengths = Array.isArray(resultObj.strengths) ? resultObj.strengths : [];
    const improvements = Array.isArray(resultObj.improvements) ? resultObj.improvements : [];
    const feedback  = resultObj.feedback || 'No feedback provided.';

    // Session Memory Tracking
    if (improvements.length > 0) {
      try {
        const weaknessesMap = JSON.parse(localStorage.getItem('interviewWeaknesses') || '{}');
        improvements.forEach(imp => weaknessesMap[imp] = (weaknessesMap[imp] || 0) + 1);
        localStorage.setItem('interviewWeaknesses', JSON.stringify(weaknessesMap));
      } catch(e) {}
    }

    // Save to DB
    const token   = localStorage.getItem('token');
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const saveRes = await fetch('/api/interview/save', {
      method: 'POST', headers,
      body: JSON.stringify({ interviewId: currentInterviewId, question, answer, score, confidence, feedback, strengths, improvements }),
    });
    if (!saveRes.ok) throw new Error('Failed to save answer.');

    questionCount++;
    lastQuestion = question;
    lastAnswer   = answer;

    const scoreColor = score >= 7 ? '#059669' : score >= 5 ? '#d97706' : '#dc2626';
    const scoreBg    = score >= 7 ? 'rgba(16,185,129,0.08)' : score >= 5 ? 'rgba(245,158,11,0.08)' : 'rgba(239,68,68,0.08)';
    
    let stringsHtml = '';
    if (strengths.length > 0) stringsHtml += `<p class="mb-1 text-success"><strong>Strengths:</strong> ${strengths.join(', ')}</p>`;
    if (improvements.length > 0) stringsHtml += `<p class="mb-1 text-danger"><strong>Improvement areas:</strong> ${improvements.join(', ')}</p>`;

    evalResult.innerHTML = `
      <div class="p-4">
        <h5 class="fw-bold mb-3">📋 Evaluation Result</h5>
        <p class="mb-2"><strong>Score:</strong>
          <span style="display:inline-block;padding:4px 16px;border-radius:8px;background:${scoreBg};font-size:1.15rem;font-weight:800;color:${scoreColor};">${score}/10</span>
          <span class="badge bg-secondary ms-2">${confidence} confidence</span>
        </p>
        <p class="mb-2"><strong>Feedback:</strong><br>
          <span style="line-height:1.6;color:#334155;">${feedback}</span></p>
        ${stringsHtml}
      </div>`;

    // Coach panel reset
    const coachPanel = document.getElementById('liveFeedbackPanel');
    if (coachPanel) {
      coachPanel.style.display = 'none';
      coachPanel.classList.remove('coaching-visible');
    }

    subBtn.style.display = 'none';
    if (nextBtn) {
      nextBtn.style.display = 'block';
      nextBtn.innerText = questionCount >= MAX_QUESTIONS ? 'Finish & See Results' : 'Next Question →';
    }

  } catch (err) {
    console.error('Error evaluating or saving:', err);
    evalResult.innerHTML = "<p class='p-3 text-danger mb-0'>❌ Error processing answer. Please ensure backend is running.</p>";
    subBtn.disabled = false;
  }
}

function nextQuestion() {
  if (questionCount >= MAX_QUESTIONS) {
    finishInterview();
  } else {
    fetchInterviewQuestion();
  }
}

/* ========= FINISH INTERVIEW ========= */
async function finishInterview() {
  const qBox          = document.getElementById('questionBox');
  const finalResultsBox = document.getElementById('finalResultsBox');
  const resultsList   = document.getElementById('resultsList');
  const scoreDisplay  = document.getElementById('finalScoreDisplay');
  const totalDisplay  = document.getElementById('totalQuestionsDisplay');

  if (qBox)          qBox.style.display = 'none';
  if (finalResultsBox) finalResultsBox.style.display = 'block';
  if (resultsList)   resultsList.innerHTML = "<p class='text-muted p-2'>⏳ Loading final results...</p>";
  if (window.speechSynthesis) window.speechSynthesis.cancel();

  try {
    const res = await fetch(`/api/interview/result/${currentInterviewId}`);
    if (!res.ok) throw new Error('Failed to fetch results');

    const data = await res.json();
    const { interview, totalScore, totalQuestions } = data;

    if (scoreDisplay) scoreDisplay.innerText = totalScore;
    if (totalDisplay) totalDisplay.innerText = totalQuestions * 10;

    let html = '';
    interview.questions.forEach((q, idx) => {
      const bg    = q.score >= 7 ? '#e8f5e9' : q.score >= 5 ? '#fff3e0' : '#ffebee';
      const color = q.score >= 7 ? '#059669'  : q.score >= 5 ? '#d97706'  : '#dc2626';
      let extraHtml = '';
      if (q.strengths && q.strengths.length > 0) extraHtml += `<p class="mb-1 text-success mb-0" style="font-size:14px;"><strong>Strengths:</strong> ${q.strengths.join(', ')}</p>`;
      if (q.improvements && q.improvements.length > 0) extraHtml += `<p class="mb-1 text-danger mb-0" style="font-size:14px;"><strong>Improvements:</strong> ${q.improvements.join(', ')}</p>`;

      html += `
        <div class="mb-4 pb-3 border-bottom">
          <h5 class="fw-bold">Q${idx + 1}: ${q.question}</h5>
          <p class="text-muted"><strong>Your Answer:</strong> ${q.answer}</p>
          <div style="background:${bg};padding:12px;border-radius:10px;">
            <p class="mb-1"><strong>Score:</strong> <span style="font-weight:800;color:${color};">${q.score}/10</span></p>
            <p class="mb-1" style="font-size:14px;"><strong>Feedback:</strong> ${q.feedback}</p>
            ${extraHtml}
          </div>
        </div>`;
    });
    if (resultsList) resultsList.innerHTML = html;
  } catch (err) {
    console.error('Error fetching final results:', err);
    if (resultsList) resultsList.innerHTML = "<p class='text-danger p-2'>❌ Error loading final results.</p>";
  }
}

/* ========= SAVE NOTES ========= */
function handleSaveNotes() {
  const notesArea = document.getElementById('notesArea');
  if (!notesArea) { showToast('Notes box not found.', 'error'); return; }
  const notes = (notesArea.value || '').trim();
  if (!notes) { showToast('Please write something before saving!', 'warning'); return; }
  localStorage.setItem('daily_notes', notes);
  showToast('Notes saved successfully!', 'success');
}

/* ========= PERFORMANCE DASHBOARD ========= */
(function () {
  let scoreChartInstance = null;
  let improvementChartInstance = null;

  async function renderProgress() {
    const listEl  = document.getElementById('scoreList');
    const totalEl = document.getElementById('totalInterviewsDisplay');
    const avgEl   = document.getElementById('averageScoreDisplay');
    const bestEl  = document.getElementById('bestScoreDisplay');

    if (listEl) listEl.innerHTML = "<li style='color:var(--text-muted);font-size:0.9rem;'>Loading performance data...</li>";

    try {
      const token   = localStorage.getItem('token');
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/interview/history', { headers });
      if (!res.ok) throw new Error('Failed to fetch interview history');

      const data = await res.json();
      if (totalEl) totalEl.innerText = data.totalInterviews;
      if (avgEl)   avgEl.innerText = data.averageScore;

      // Update dashboard smart widgets
      const dashTotal = document.getElementById('dashTotalInterviews');
      const dashAvg = document.getElementById('dashAvgScore');
      if (dashTotal) dashTotal.innerText = data.totalInterviews;
      if (dashAvg) dashAvg.innerText = data.averageScore;

      // Compute best score
      const scores = data.history.map(h => parseFloat(h.averageScore));
      const best   = scores.length > 0 ? Math.max(...scores).toFixed(1) : '—';
      if (bestEl) bestEl.innerText = best;

      if (data.history.length === 0) {
        if (listEl) listEl.innerHTML = "<li style='color:var(--text-muted);font-size:0.9rem;'>No interviews recorded yet. Start a Mock Interview!</li>";
        const dashRecent = document.getElementById('dashRecentSession');
        if (dashRecent) dashRecent.innerHTML = "<li style='color:var(--text-muted);font-size:0.9rem;padding-top:6px;'>No recent sessions found. Start practicing!</li>";
        return;
      }

      // Render history list (used in My Progress panel)
      if (listEl) {
        listEl.innerHTML = data.history.map(item => {
          const sc    = parseFloat(item.averageScore);
          const cls   = sc >= 7 ? 'score-high' : sc >= 5 ? 'score-mid' : 'score-low';
          return `
            <li>
              <div class="history-info">
                <strong>${item.scoreTitle} <span style="font-size:0.78rem;color:var(--text-muted);">(${item.role})</span></strong>
                <small>${new Date(item.createdAt).toLocaleString()}</small>
              </div>
              <span class="history-score ${cls}">${item.averageScore} / 10</span>
            </li>`;
        }).join('');
      }

      const dashRecent = document.getElementById('dashRecentSession');
      if (dashRecent && data.history.length > 0) {
        const item = data.history[0]; // most recent
        const sc    = parseFloat(item.averageScore);
        const cls   = sc >= 7 ? 'score-high' : sc >= 5 ? 'score-mid' : 'score-low';
        dashRecent.innerHTML = `
          <li>
            <div class="history-info">
              <strong>${item.scoreTitle} <span style="font-size:0.78rem;color:var(--text-muted);">(${item.role})</span></strong>
              <small>${new Date(item.createdAt).toLocaleString()}</small>
            </div>
            <span class="history-score ${cls}">${item.averageScore} / 10</span>
          </li>`;
      }

      renderCharts(data.history);
    } catch (err) {
      console.error('Progress Fetch Error:', err);
      if (listEl) listEl.innerHTML = "<li style='color:#ef4444;font-size:0.9rem;'>❌ Failed to load performance data. Is the backend running?</li>";
    }
  }

  function renderCharts(historyData) {
    if (!window.Chart) return;

    const labels = historyData.map(h => h.scoreTitle);
    const scores = historyData.map(h => h.averageScore);

    const barCtx = document.getElementById('scoreBarChart');
    if (barCtx) {
      if (scoreChartInstance) scoreChartInstance.destroy();
      scoreChartInstance = new Chart(barCtx, {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: 'Avg Score (out of 10)',
            data: scores,
            backgroundColor: 'rgba(79,70,229,0.55)',
            borderColor: 'rgba(79,70,229,1)',
            borderWidth: 1,
            borderRadius: 6,
          }],
        },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, max: 10 } } },
      });
    }

    const lineCtx = document.getElementById('improvementLineChart');
    if (lineCtx) {
      if (improvementChartInstance) improvementChartInstance.destroy();
      improvementChartInstance = new Chart(lineCtx, {
        type: 'line',
        data: {
          labels,
          datasets: [{
            label: 'Score Trend',
            data: scores,
            fill: true,
            backgroundColor: 'rgba(6,182,212,0.1)',
            borderColor: '#06b6d4',
            borderWidth: 2.5,
            tension: 0.35,
            pointBackgroundColor: '#06b6d4',
            pointRadius: 5,
          }],
        },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, max: 10 } } },
      });
    }
  }

  window.renderProgress = renderProgress;

  // Auto-render when performance or progress panel becomes visible
  document.addEventListener('DOMContentLoaded', () => {
    ['featureOverviewPanel', 'performancePanel', 'progressPanel'].forEach(panelId => {
      const panel = document.getElementById(panelId);
      if (!panel) return;
      const obs = new MutationObserver(() => {
        if (!panel.classList.contains('panel-hidden')) renderProgress();
      });
      obs.observe(panel, { attributes: true, attributeFilter: ['class'] });
    });
  });
})();

/* ========= EXPOSE GLOBALS ========= */
window.login                 = login;
window.logout                = logout;
window.showPanel             = showPanel;
window.showMainSection       = showMainSection;
window.showProgressPanel     = showProgressPanel;
window.showActivityPanel     = showActivityPanel;
window.showFeedbackPanel     = showFeedbackPanel;
window.goToMockPage          = goToMockPage;
window.goBackToDashboard     = goBackToDashboard;
window.saveInfo              = saveInfo;
window.submitFeedback        = submitFeedback;
window.evaluateAnswer        = evaluateAnswer;
window.nextQuestion          = nextQuestion;
window.uploadCV              = uploadCV;
window.handleFileSelect      = handleFileSelect;
window.setDifficulty         = setDifficulty;
window.toggleVoiceInterviewer = toggleVoiceInterviewer;
window.startAudioRecording   = startAudioRecording;
window.stopAudioRecording    = stopAudioRecording;

/* ========= MCQ QUESTION BANK ========= */
const MCQ_BANK = {
  java: [
    { q: 'Which keyword is used to prevent a method from being overridden in Java?', opts: ['static', 'final', 'private', 'abstract'], ans: 1 },
    { q: 'What is the output of: System.out.println(10 / 3)?', opts: ['3.33', '3', '4', 'Compile error'], ans: 1 },
    { q: 'Which collection class does NOT allow duplicate elements?', opts: ['ArrayList', 'LinkedList', 'HashSet', 'Vector'], ans: 2 },
    { q: 'What is the parent class of all Java classes?', opts: ['Class', 'Object', 'Base', 'Super'], ans: 1 },
    { q: 'Which access modifier makes a member accessible only within its own class?', opts: ['public', 'protected', 'default', 'private'], ans: 3 },
  ],
  python: [
    { q: 'What does the `//` operator do in Python?', opts: ['Division', 'Floor division', 'Modulus', 'Exponentiation'], ans: 1 },
    { q: 'Which data type is immutable in Python?', opts: ['List', 'Dictionary', 'Tuple', 'Set'], ans: 2 },
    { q: 'What is the output of: print(type([]))?', opts: ['<class list>', "<class 'list'>", 'list', 'Array'], ans: 1 },
    { q: 'Which keyword is used to define a generator function?', opts: ['return', 'yield', 'generate', 'async'], ans: 1 },
    { q: 'What does the `*args` syntax allow?', opts: ['Keyword arguments', 'Variable positional arguments', 'Default arguments', 'Type annotations'], ans: 1 },
  ],
  dbms: [
    { q: 'Which ACID property ensures a transaction is either fully completed or not done at all?', opts: ['Consistency', 'Isolation', 'Atomicity', 'Durability'], ans: 2 },
    { q: 'Which normal form eliminates transitive dependencies?', opts: ['1NF', '2NF', '3NF', 'BCNF'], ans: 2 },
    { q: 'What is a foreign key?', opts: ['A key from another table', 'Primary key of a child table', 'Unique key', 'Composite key'], ans: 0 },
    { q: 'Which JOIN returns all rows from both tables including unmatched rows?', opts: ['INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'FULL OUTER JOIN'], ans: 3 },
    { q: 'What does DDL stand for?', opts: ['Data Definition Language', 'Data Dynamic Language', 'Database Definition Layer', 'Data Design Logic'], ans: 0 },
  ],
  os: [
    { q: 'Which scheduling algorithm can cause starvation?', opts: ['Round Robin', 'FCFS', 'Priority Scheduling', 'SJF (non-preemptive)'], ans: 2 },
    { q: 'What is a deadlock?', opts: ['Process crash', 'Infinite loop', 'Circular wait for resources', 'Memory overflow'], ans: 2 },
    { q: 'Which memory management technique eliminates external fragmentation?', opts: ['Paging', 'Segmentation', 'Swapping', 'Compaction'], ans: 0 },
    { q: 'What does the OS use the page table for?', opts: ['CPU scheduling', 'Virtual to physical address mapping', 'Disk scheduling', 'File indexing'], ans: 1 },
    { q: 'Which signal is sent to a process when the user presses Ctrl+C?', opts: ['SIGTERM', 'SIGKILL', 'SIGINT', 'SIGHUP'], ans: 2 },
  ],
  networks: [
    { q: 'Which layer of the OSI model is responsible for routing?', opts: ['Data Link', 'Network', 'Transport', 'Session'], ans: 1 },
    { q: 'What does DNS stand for?', opts: ['Dynamic Network System', 'Domain Name System', 'Data Node Service', 'Direct Node Server'], ans: 1 },
    { q: 'Which protocol is used to assign IP addresses automatically?', opts: ['FTP', 'SMTP', 'DHCP', 'ICMP'], ans: 2 },
    { q: 'What is the maximum segment size in TCP called?', opts: ['Window Size', 'MSS', 'MTU', 'RTT'], ans: 1 },
    { q: 'Which protocol uses a three-way handshake?', opts: ['UDP', 'TCP', 'IP', 'HTTP'], ans: 1 },
  ],
  oop: [
    { q: 'Which OOP concept allows a class to inherit from multiple parent classes?', opts: ['Encapsulation', 'Polymorphism', 'Multiple Inheritance', 'Abstraction'], ans: 2 },
    { q: 'What is the purpose of the abstract keyword?', opts: ['Hide implementation', 'Prevent instantiation', 'Allow multiple inheritance', 'Override methods'], ans: 1 },
    { q: 'Which SOLID principle states that a class should have only one reason to change?', opts: ['Open/Closed', 'Single Responsibility', 'Liskov Substitution', 'Interface Segregation'], ans: 1 },
    { q: 'What is method overloading?', opts: ['Same name, different class', 'Same name, different parameters', 'Same name, same parameters', 'Redefining parent method'], ans: 1 },
    { q: 'Which design pattern ensures only one instance of a class is created?', opts: ['Factory', 'Observer', 'Singleton', 'Decorator'], ans: 2 },
  ],
  aptitude: [
    { q: 'What is 15% of 200?', opts: ['25', '30', '35', '40'], ans: 1 },
    { q: 'If a train travels 360 km in 4 hours, what is its speed in km/h?', opts: ['80', '90', '100', '70'], ans: 1 },
    { q: 'Find the next term: 2, 6, 12, 20, ?', opts: ['28', '30', '32', '36'], ans: 1 },
    { q: 'A can do a work in 10 days, B in 15 days. Together they finish in how many days?', opts: ['5', '6', '7', '8'], ans: 1 },
    { q: 'What is the LCM of 12 and 18?', opts: ['24', '36', '6', '72'], ans: 1 },
  ],
};

/* ========= MCQ STATE ========= */
let mcqQuestions = [];
let mcqCurrent  = 0;
let mcqScore    = 0;
let mcqAnswered = false;

function startMCQTest() {
  const topic = document.getElementById('mcqTopic')?.value || 'java';
  mcqQuestions = [...(MCQ_BANK[topic] || MCQ_BANK.java)];
  // Shuffle
  mcqQuestions.sort(() => Math.random() - 0.5);
  mcqCurrent  = 0;
  mcqScore    = 0;
  mcqAnswered = false;

  document.getElementById('mcqQuizArea').style.display    = 'block';
  document.getElementById('mcqResultsArea').style.display = 'none';
  renderMCQQuestion();
}

function renderMCQQuestion() {
  const q         = mcqQuestions[mcqCurrent];
  const total     = mcqQuestions.length;
  const progress  = ((mcqCurrent + 1) / total * 100).toFixed(0);

  document.getElementById('mcqProgressLabel').textContent = `Question ${mcqCurrent + 1} / ${total}`;
  document.getElementById('mcqProgressFill').style.width  = progress + '%';
  document.getElementById('mcqQuestionText').textContent  = `Q${mcqCurrent + 1}. ${q.q}`;

  const optEl = document.getElementById('mcqOptions');
  optEl.innerHTML = q.opts.map((opt, i) => `
    <button class="mcq-option" id="mcqOpt${i}" onclick="selectMCQOption(${i})">
      <span class="mcq-opt-letter">${String.fromCharCode(65+i)}</span>
      <span>${opt}</span>
    </button>`).join('');

  const fb   = document.getElementById('mcqFeedback');
  const next = document.getElementById('mcqNextBtn');
  fb.style.display   = 'none';
  fb.innerHTML       = '';
  next.style.display = 'none';
  mcqAnswered        = false;
}

function selectMCQOption(selectedIdx) {
  if (mcqAnswered) return;
  mcqAnswered = true;

  const q          = mcqQuestions[mcqCurrent];
  const isCorrect  = selectedIdx === q.ans;
  if (isCorrect) mcqScore++;

  // Colour buttons
  q.opts.forEach((_, i) => {
    const btn = document.getElementById('mcqOpt' + i);
    if (!btn) return;
    btn.disabled = true;
    if (i === q.ans) {
      btn.classList.add('mcq-correct');
    } else if (i === selectedIdx) {
      btn.classList.add('mcq-wrong');
    }
  });

  // Feedback message
  const fb = document.getElementById('mcqFeedback');
  fb.style.display = 'block';
  fb.innerHTML = isCorrect
    ? `<div class="mcq-fb-correct">✅ Correct! Well done.</div>`
    : `<div class="mcq-fb-wrong">❌ Incorrect. The correct answer is <strong>${q.opts[q.ans]}</strong>.</div>`;

  document.getElementById('mcqNextBtn').style.display = 'inline-block';
}

function mcqNext() {
  mcqCurrent++;
  if (mcqCurrent >= mcqQuestions.length) {
    showMCQResults();
  } else {
    renderMCQQuestion();
  }
}

function showMCQResults() {
  document.getElementById('mcqQuizArea').style.display    = 'none';
  document.getElementById('mcqResultsArea').style.display = 'block';
  const total = mcqQuestions.length;
  document.getElementById('mcqFinalScore').textContent = `${mcqScore} / ${total}`;
}

function resetMCQ() {
  document.getElementById('mcqQuizArea').style.display    = 'none';
  document.getElementById('mcqResultsArea').style.display = 'none';
}

/* ========= NOTES VIEWER ========= */
const NOTES_CONTENT = {
  java: {
    title: 'Java Interview Notes',
    body: `<strong>Key Concepts:</strong>
<ul>
  <li><strong>OOP Pillars:</strong> Encapsulation, Inheritance, Polymorphism, Abstraction</li>
  <li><strong>JVM vs JRE vs JDK:</strong> JVM runs bytecode | JRE = JVM + libraries | JDK = JRE + tools</li>
  <li><strong>Collections:</strong> List (ordered, duplicates) → ArrayList, LinkedList; Set (no duplicates) → HashSet, TreeSet; Map (key-value) → HashMap, TreeMap</li>
  <li><strong>Multithreading:</strong> Runnable vs Thread | synchronized keyword | volatile | wait/notify</li>
  <li><strong>Exception Hierarchy:</strong> Throwable → Error / Exception → RuntimeException (unchecked)</li>
  <li><strong>final / finally / finalize:</strong> variable constant | try-catch block | GC method</li>
  <li><strong>String Pool:</strong> String literals are interned; use .equals() not == for comparison</li>
  <li><strong>Java 8 Features:</strong> Lambda, Stream API, Optional, default methods, method references</li>
</ul>`,
  },
  python: {
    title: 'Python Cheat Sheet',
    body: `<strong>Key Concepts:</strong>
<ul>
  <li><strong>Data Types:</strong> int, float, str, list, tuple, set, dict, bool, None</li>
  <li><strong>List Comprehension:</strong> [x*2 for x in range(5) if x%2==0]</li>
  <li><strong>Generators:</strong> Use yield; lazy evaluation; memory efficient</li>
  <li><strong>Decorators:</strong> Functions that wrap other functions; @decorator syntax</li>
  <li><strong>GIL:</strong> Global Interpreter Lock — only one thread runs Python bytecode at a time</li>
  <li><strong>*args and **kwargs:</strong> Variable positional and keyword arguments</li>
  <li><strong>Mutable vs Immutable:</strong> Lists, dicts mutable | Tuples, strings, ints immutable</li>
  <li><strong>__dunder__ methods:</strong> __init__, __str__, __repr__, __len__, __eq__</li>
</ul>`,
  },
  sql: {
    title: 'SQL Queries Guide',
    body: `<strong>Key Concepts:</strong>
<ul>
  <li><strong>JOINs:</strong> INNER (matching), LEFT (all left), RIGHT (all right), FULL OUTER (all rows)</li>
  <li><strong>Aggregates:</strong> COUNT, SUM, AVG, MAX, MIN — always used with GROUP BY</li>
  <li><strong>Subqueries:</strong> Nested SELECT inside WHERE / FROM / HAVING</li>
  <li><strong>Indexes:</strong> Speed up reads; slow down writes; clustered vs non-clustered</li>
  <li><strong>Normalization:</strong> 1NF (atomic) → 2NF (no partial deps) → 3NF (no transitive deps)</li>
  <li><strong>HAVING vs WHERE:</strong> WHERE filters rows before grouping; HAVING filters after</li>
  <li><strong>Transactions:</strong> BEGIN → operations → COMMIT or ROLLBACK</li>
  <li><strong>Window Functions:</strong> ROW_NUMBER(), RANK(), DENSE_RANK(), LAG(), LEAD() OVER(...)</li>
</ul>`,
  },
  dbms: {
    title: 'DBMS Quick Notes',
    body: `<strong>Key Concepts:</strong>
<ul>
  <li><strong>ACID:</strong> Atomicity, Consistency, Isolation, Durability</li>
  <li><strong>ER Diagram:</strong> Entity, Attribute, Relationship, Cardinality (1:1, 1:N, M:N)</li>
  <li><strong>Concurrency Issues:</strong> Dirty Read, Non-repeatable Read, Phantom Read</li>
  <li><strong>Isolation Levels:</strong> READ UNCOMMITTED → READ COMMITTED → REPEATABLE READ → SERIALIZABLE</li>
  <li><strong>Deadlock:</strong> Circular wait; Prevention (ordering), Detection (wait-for graph), Recovery</li>
  <li><strong>Hashing vs B-Tree Index:</strong> Hash for equality; B-Tree for range queries</li>
  <li><strong>Two-Phase Locking:</strong> Growing phase (acquire locks) + Shrinking phase (release locks)</li>
  <li><strong>Recovery:</strong> Log-based (undo/redo), checkpointing, shadow paging</li>
</ul>`,
  },
  oop: {
    title: 'OOP Concepts Summary',
    body: `<strong>Key Concepts:</strong>
<ul>
  <li><strong>Encapsulation:</strong> Bundle data + methods; use private fields with getters/setters</li>
  <li><strong>Inheritance:</strong> Child class extends parent; promotes code reuse</li>
  <li><strong>Polymorphism:</strong> Overloading (compile-time) | Overriding (run-time)</li>
  <li><strong>Abstraction:</strong> Abstract classes and interfaces hide implementation details</li>
  <li><strong>SOLID:</strong> Single Responsibility, Open/Closed, Liskov Substitution, Interface Segregation, Dependency Inversion</li>
  <li><strong>Design Patterns (Creational):</strong> Singleton, Factory, Abstract Factory, Builder, Prototype</li>
  <li><strong>Design Patterns (Structural):</strong> Adapter, Bridge, Composite, Decorator, Proxy, Facade</li>
  <li><strong>Design Patterns (Behavioural):</strong> Observer, Strategy, Command, Iterator, Template Method</li>
</ul>`,
  },
  os: {
    title: 'OS Interview Notes',
    body: `<strong>Key Concepts:</strong>
<ul>
  <li><strong>Process vs Thread:</strong> Process = independent; Thread = lightweight, shares memory</li>
  <li><strong>Scheduling:</strong> FCFS, SJF, Round Robin, Priority — know avg waiting time calc</li>
  <li><strong>Deadlock Conditions:</strong> Mutual Exclusion, Hold & Wait, No Preemption, Circular Wait</li>
  <li><strong>Paging:</strong> Fixed-size frames; eliminates external fragmentation; causes internal fragmentation</li>
  <li><strong>Segmentation:</strong> Variable-size; logical view; external fragmentation possible</li>
  <li><strong>Virtual Memory:</strong> Demand paging; page faults; Belady's anomaly in FIFO</li>
  <li><strong>IPC Mechanisms:</strong> Pipes, Message Queues, Semaphores, Shared Memory, Sockets</li>
  <li><strong>Critical Section:</strong> Mutex, Semaphore, Monitors ensure mutual exclusion</li>
</ul>`,
  },
};

function viewNotes(topic) {
  const data    = NOTES_CONTENT[topic];
  if (!data) return;
  const viewer  = document.getElementById('notesViewer');
  const title   = document.getElementById('notesViewerTitle');
  const content = document.getElementById('notesViewerContent');
  title.textContent = data.title;
  content.innerHTML = data.body;
  viewer.style.display = 'block';
  viewer.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function closeNotesViewer() {
  const viewer = document.getElementById('notesViewer');
  if (viewer) viewer.style.display = 'none';
}

function downloadPDF(topic) {
  // Generate a simple printable page in a new tab (no server needed)
  const data = NOTES_CONTENT[topic];
  if (!data) return;
  const win = window.open('', '_blank');
  win.document.write(`
    <!DOCTYPE html><html><head><title>${data.title}</title>
    <style>body{font-family:Arial,sans-serif;padding:40px;max-width:700px;margin:auto;}
    h1{color:#4f46e5;}ul{line-height:2;}@media print{button{display:none;}}</style>
    </head><body>
    <h1>${data.title}</h1>${data.body}
    <br><button onclick="window.print()">🖨️ Print / Save as PDF</button>
    </body></html>`);
  win.document.close();
}

/* ========= GLOBAL EXPORTS ========= */
window.startMCQTest        = startMCQTest;
window.selectMCQOption     = selectMCQOption;
window.mcqNext             = mcqNext;
window.resetMCQ            = resetMCQ;
window.viewNotes           = viewNotes;
window.closeNotesViewer    = closeNotesViewer;
window.downloadPDF         = downloadPDF;

/* =======================================================================
   DOMContentLoaded — attach event listeners AFTER DOM is fully parsed
   ======================================================================= */
document.addEventListener('DOMContentLoaded', () => {

  /* -- User Avatar Dropdown -- */
  const avatarBtn    = document.getElementById('avatarBtn');
  const userDropdown = document.getElementById('userDropdown');
  if (avatarBtn && userDropdown) {
    avatarBtn.addEventListener('click', e => {
      e.stopPropagation();
      userDropdown.classList.toggle('active');
    });
    document.addEventListener('click', e => {
      if (!avatarBtn.contains(e.target)) userDropdown.classList.remove('active');
    });
  }

  /* -- Start Practice Button → Mock Page -- */
  const startPracticeBtn = document.getElementById('startPracticeBtn');
  const dashboardPage    = document.getElementById('dashboardPage');
  const mockPage         = document.getElementById('mockPage');

  if (startPracticeBtn && dashboardPage && mockPage) {
    startPracticeBtn.addEventListener('click', e => {
      e.preventDefault();
      goToMockPage();
      startInterviewSession();
    });
  }

  /* -- Save Notes Button -- */
  const saveNotesBtn = document.getElementById('saveNotesBtn');
  if (saveNotesBtn) saveNotesBtn.addEventListener('click', handleSaveNotes);

  /* -- Restore saved notes -- */
  const notesArea = document.getElementById('notesArea');
  if (notesArea) {
    const saved = localStorage.getItem('daily_notes');
    if (saved) notesArea.value = saved;
  }

  /* -- Set default difficulty label on load -- */
  const savedDiff = localStorage.getItem('interviewDifficulty') || 'basic';
  setDifficulty(savedDiff);
});
