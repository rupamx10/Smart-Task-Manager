// ========== script.js (FULL UPDATED) ==========

// Constants
const CURRENT_USER = 'rupamx10';
const CURRENT_TIME = '2025-05-01 19:36:00';

// State
let tasks = JSON.parse(localStorage.getItem('tasks')) || [];
let showCompleted = true;
let rewards = parseInt(localStorage.getItem('rewards')) || 0;

// Audio fallback URLs
const completeSoundUrl = "https://cdn.pixabay.com/audio/2022/03/15/audio_113b6d7e0f.mp3";
const reminderSoundUrl = "https://cdn.pixabay.com/audio/2022/07/26/audio_124bfa5bfe.mp3";

/* ===========================
   TTS / Siya voice control
   =========================== */

// Global control flags & refs
let currentUtterance = null;
let isSpeaking = false;
let SIYA_TTS_ENABLED = true; // set false to fully mute Siya TTS

// Voice profile for "sweet girl"
let voiceProfile = {
  nameHints: ['samantha','aria','amy','emma','zira','maya','susan','girl','female'],
  langPrefix: 'en',
  pitch: 1.35,   // sweeter = higher pitch
  rate: 0.95,    // slightly slower for gentleness
  volume: 1.0,
  maxChars: 900
};

function setVoiceProfile(overrides = {}) {
  voiceProfile = { ...voiceProfile, ...overrides };
}

function stopSpeaking() {
  try {
    if (window.speechSynthesis && window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
    }
  } catch (e) {
    // ignore cancellation errors
  }
  currentUtterance = null;
  isSpeaking = false;
}

function pickSweetVoice(voices) {
  if (!voices || voices.length === 0) return null;
  const hints = voiceProfile.nameHints.map(h => h.toLowerCase());
  // 1) match hint in name + language prefix
  for (const hint of hints) {
    const v = voices.find(voice => (voice.name || '').toLowerCase().includes(hint) &&
                                   (voice.lang || '').toLowerCase().startsWith(voiceProfile.langPrefix));
    if (v) return v;
  }
  // 2) 'female' or 'girl' in name with lang
  let v = voices.find(voice => {
    const n = (voice.name || '').toLowerCase();
    return (n.includes('female') || n.includes('girl')) && (voice.lang || '').toLowerCase().startsWith(voiceProfile.langPrefix);
  });
  if (v) return v;
  // 3) any voice with desired langPrefix
  v = voices.find(voice => (voice.lang || '').toLowerCase().startsWith(voiceProfile.langPrefix));
  if (v) return v;
  // 4) fallback: first available
  return voices[0];
}

function siyaSpeak(text) {
  if (!SIYA_TTS_ENABLED) return;
  if (!window.speechSynthesis) return;
  if (typeof text !== 'string') text = String(text);
  let speakText = text.trim();
  if (!speakText) return;

  // Truncate very long text for safety
  if (speakText.length > voiceProfile.maxChars) {
    speakText = speakText.slice(0, voiceProfile.maxChars) + " ... (message truncated)";
  }

  // stop previous speech
  stopSpeaking();

  const utter = new SpeechSynthesisUtterance(speakText);
  utter.volume = voiceProfile.volume;
  utter.pitch = voiceProfile.pitch;
  utter.rate = voiceProfile.rate;

  // set event handlers
  utter.onend = () => {
    isSpeaking = false;
    currentUtterance = null;
  };
  utter.onerror = () => {
    isSpeaking = false;
    currentUtterance = null;
  };

  // Choose voice
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) {
    // wait for voices to load
    window.speechSynthesis.onvoiceschanged = function handler() {
      try {
        const vs = window.speechSynthesis.getVoices();
        const chosen = pickSweetVoice(vs);
        if (chosen) utter.voice = chosen;
        try { window.speechSynthesis.speak(utter); } catch (e) {}
      } finally {
        window.speechSynthesis.onvoiceschanged = null;
      }
    };
  } else {
    const chosen = pickSweetVoice(voices);
    if (chosen) utter.voice = chosen;
    try { window.speechSynthesis.speak(utter); } catch (e) {}
  }

  currentUtterance = utter;
  isSpeaking = true;
}

/* ===========================
   Voice recognition (mic)
   =========================== */

let recognition = null;
function setupVoiceRecognition() {
  if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onresult = function(event) {
      const transcript = event.results[0][0].transcript;
      // when user speaks, stop Siya if speaking
      stopSpeaking();
      const aiInput = document.getElementById('aiInput');
      if (aiInput) {
        aiInput.value = transcript;
        handleAIChat();
      }
    };

    recognition.onerror = function() {
      appendToChat('assistant', "Sorry, I couldn't hear you. Please try again.");
    };
  } else {
    recognition = null;
    const micBtn = document.getElementById('voiceListenBtn');
    if (micBtn) micBtn.disabled = true;
  }
}

function setupMicButton() {
  const micBtn = document.getElementById('voiceListenBtn');
  if (!micBtn) return;
  micBtn.onclick = () => {
    // ensure Siya is silent before starting mic
    stopSpeaking();
    if (recognition) {
      try {
        recognition.start();
        micBtn.disabled = true;
        micBtn.textContent = "🎙️";
        recognition.onend = () => {
          micBtn.disabled = false;
          micBtn.textContent = "🎤";
        };
      } catch (e) {
        // ignore start errors
      }
    } else {
      appendToChat('assistant', "Voice input not supported on your browser.");
    }
  };
}

/* ===========================
   Chat UI / append
   =========================== */

function appendToChat(sender, message) {
  const chatLog = document.getElementById('chatLog');
  if (!chatLog) return;
  const messageDiv = document.createElement('div');
  messageDiv.className = `chat-message ${sender}`;
  messageDiv.textContent = message;
  chatLog.appendChild(messageDiv);
  chatLog.scrollTop = chatLog.scrollHeight;

  if (sender === 'assistant') {
    // speak with Siria once per assistant reply
    siyaSpeak(message);
  }
}

/* ===========================
   AI message processing
   (simple built-in replies + task helpers)
   =========================== */

function processAIMessage(message) {
  const lower = message.toLowerCase();
  if (lower.includes('who made you') || lower.includes('who created you')) {
    appendToChat('assistant', "My name is Siya! I was created by Mr. Rupam Mali,Souvik Dey,Parameshwar Barman . I'm your helpful and gentle AI friend.");
  } else if (lower.includes('joke')) {
    const jokes = [
      "Why can't a nose be 12 inches long? Because then it would be a foot.!",
      "Why did the computer go to the doctor? Because it had a virus!",
      "Which is faster, hot or cold? Hot, because you can catch cold."
    ];
    appendToChat('assistant', jokes[Math.floor(Math.random() * jokes.length)]);
  } else if (lower.includes('sing') || lower.includes('song')) {
    appendToChat('assistant', "Secrets I have held in my heart Are harder to hide than I thought Maybe I just wanna be yours I wanna be yours, I wanna be yourse");
  } else if (lower.includes('hi') || lower.includes('hello')) {
    appendToChat('assistant', "Hello! I'm Siya, your AI assistant. How can I help you today?");
  } else {
    processAIMessageCore(message);
  }
}

function processAIMessageCore(message) {
  const lower = message.toLowerCase();
  if (lower.includes('who is rupam') || lower.includes('about rupam')) {
    appendToChat('assistant', "Rupam Mali is a Diploma Engineering student in Computer Science and Technology. To contact: rupam7811002483@Outlook.com.");
  } else if (lower.includes('show') && lower.includes('today')) {
    showTodaysTasks();
  } else if (lower.includes('analyze')) {
    analyzeProductivity();
  } else if (lower.includes('suggest')) {
    provideSuggestions();
  } else if (lower.includes('add task')) {
    const taskText = message.replace(/add task/i, '').trim();
    if (taskText) {
      const input = document.getElementById('taskInput');
      if (input) {
        input.value = taskText;
        addTask();
      }
    }
  } else {
    provideGeneralHelp();
  }
}

/* ===========================
   Initialization
   =========================== */

document.addEventListener('DOMContentLoaded', () => {
  appendToChat('assistant', "Hello! I'm Siya, your AI assistant. You can talk or type to me.");
  setupVoiceRecognition();
  setupMicButton();

  if ("Notification" in window && Notification.permission !== "granted") {
    Notification.requestPermission();
  }

  checkReminders();
  setInterval(checkReminders, 60 * 1000);

  updateDateTime();
  updateUserInfo();
  renderTasks();
  updateStats();
  initializeAI();
  updateRewards();

  // ensure audio elements exist (if removed externally)
  if (!document.getElementById('completeSound')) {
    const audio = document.createElement('audio');
    audio.id = "completeSound";
    audio.src = completeSoundUrl;
    document.body.appendChild(audio);
  }
  if (!document.getElementById('reminderSound')) {
    const audio = document.createElement('audio');
    audio.id = "reminderSound";
    audio.src = reminderSoundUrl;
    document.body.appendChild(audio);
  }
});

/* ===========================
   TASK MANAGEMENT & UI
   =========================== */

function addTask() {
  const taskInput = document.getElementById('taskInput');
  const dateInput = document.getElementById('dateInput');
  const priorityInput = document.getElementById('priorityInput');
  const reminderInput = document.getElementById('reminderTimeInput');

  const text = taskInput ? taskInput.value.trim() : '';
  if (!text) return;

  let reminderTime = null;
  if (dateInput && dateInput.value && reminderInput && reminderInput.value) {
    reminderTime = dateInput.value + 'T' + reminderInput.value;
  }

  const task = {
    id: Date.now(),
    text,
    completed: false,
    important: false,
    date: dateInput && dateInput.value ? dateInput.value : null,
    priority: priorityInput ? priorityInput.value : 'low',
    reminderTime,
    _reminded: false,
    createdAt: CURRENT_TIME,
    createdBy: CURRENT_USER
  };

  tasks.unshift(task);
  saveTasks();
  renderTasks();

  // reset inputs
  if (taskInput) taskInput.value = '';
  if (dateInput) dateInput.value = '';
  if (priorityInput) priorityInput.value = 'low';
  if (reminderInput) reminderInput.value = '';

  appendToChat('assistant', `✅ Added new task: "${task.text}"`);
}

function deleteTask(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  if (confirm(`Are you sure you want to delete "${task.text}"?`)) {
    tasks = tasks.filter(t => t.id !== id);
    saveTasks();
    renderTasks();
    appendToChat('assistant', `🗑️ Deleted task: "${task.text}"`);
  }
}

function toggleComplete(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  const wasCompleted = task.completed;
  task.completed = !task.completed;
  task.completedAt = task.completed ? CURRENT_TIME : null;
  saveTasks();
  renderTasks();

  if (!wasCompleted && task.completed) {
    setTimeout(() => {
      const li = document.querySelector(`.task-item[data-id="${id}"]`);
      if (li) {
        li.classList.add('completing');
        setTimeout(() => li.classList.remove('completing'), 700);
      }
    }, 30);
    playCompleteSound();
  }

  if (task.completed) {
    incrementRewards(1);
    appendToChat('assistant', `✅ Marked "${task.text}" as complete\n🏅 You earned 1 reward point! Total: ${rewards}`);
  } else {
    appendToChat('assistant', `↩️ Marked "${task.text}" as incomplete`);
  }
}

function toggleImportant(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  task.important = !task.important;
  saveTasks();
  renderTasks();
  appendToChat('assistant', task.important ? `⭐ Marked "${task.text}" as important` : `Removed important status from "${task.text}"`);
}

function editTask(id) {
  const task = tasks.find(t => t.id === id);
  if (!task) return;
  const newText = prompt('Edit task:', task.text);
  if (newText !== null && newText.trim() !== '') {
    const oldText = task.text;
    task.text = newText.trim();
    task.updatedAt = CURRENT_TIME;

    const newReminder = prompt('Set new reminder time (YYYY-MM-DDTHH:MM), blank to clear:\nCurrent: ' + (task.reminderTime || 'none'), task.reminderTime || '');
    if (newReminder !== null) {
      task.reminderTime = newReminder.trim() || null;
      task._reminded = false;
    }

    saveTasks();
    renderTasks();
    appendToChat('assistant', `✏️ Updated task from "${oldText}" to "${task.text}"`);
  }
}

function playCompleteSound() {
  const completeSound = document.getElementById('completeSound');
  if (completeSound) {
    completeSound.currentTime = 0;
    completeSound.play().catch(()=>{});
  }
}

function incrementRewards(points) {
  rewards += points;
  localStorage.setItem('rewards', rewards);
  updateRewards();
}

function updateRewards() {
  const el = document.getElementById('rewardsCount');
  if (el) el.textContent = rewards;
}

/* ===========================
   AI helper & input handling
   =========================== */

function initializeAI() {
  const aiInput = document.getElementById('aiInput');
  if (aiInput) {
    aiInput.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        // stop Siya speaking immediately when user asks new question
        stopSpeaking();
        handleAIChat();
      }
    });
  }
}

function handleAIChat() {
  const input = document.getElementById('aiInput');
  if (!input) return;
  const message = input.value.trim();
  if (!message) return;

  // stop Siya if she is mid-speech
  stopSpeaking();

  appendToChat('user', message);
  input.value = '';
  processAIMessage(message);
}

function applySuggestion(suggestion) {
  const aiInput = document.getElementById('aiInput');
  if (aiInput) aiInput.value = suggestion;
  stopSpeaking();
  handleAIChat();
}

/* ===========================
   Render & Stats
   =========================== */

function renderTasks() {
  const taskList = document.getElementById('taskList');
  if (!taskList) return;
  const searchQueryElem = document.getElementById('searchInput');
  const priorityFilterElem = document.getElementById('priorityFilter');
  const searchQuery = searchQueryElem ? searchQueryElem.value.toLowerCase() : '';
  const filterPriority = priorityFilterElem ? priorityFilterElem.value : 'all';

  taskList.innerHTML = '';

  tasks
    .filter(task => {
      const matchesSearch = task.text.toLowerCase().includes(searchQuery || '');
      const matchesPriority = filterPriority === 'all' || task.priority === filterPriority;
      const matchesCompleted = showCompleted || !task.completed;
      return matchesSearch && matchesPriority && matchesCompleted;
    })
    .forEach(task => {
      const isDueSoon = task.date && new Date(task.date) <= new Date(Date.now() + 24*60*60*1000);
      const dueSoonClass = isDueSoon && !task.completed ? ' due-soon' : '';
      const li = document.createElement('li');
      li.className = `task-item${task.completed ? ' completed' : ''}${task.important ? ' important' : ''}${dueSoonClass}`;
      li.setAttribute('data-id', task.id);

      li.innerHTML = `
        <div class="task-content">
          <div class="task-text">${escapeHtml(task.text)}</div>
          <small>
            Priority: ${task.priority}
            ${task.date ? ` | Due: ${task.date}` : ''}
            ${task.reminderTime ? ` | ⏰ Reminder: ${task.reminderTime.replace('T',' ')}` : ''}
            <br>Created: ${task.createdAt}
            ${task.completedAt ? `<br>Completed: ${task.completedAt}` : ''}
          </small>
        </div>
        <div class="task-buttons">
          <button onclick="toggleComplete(${task.id})" title="Toggle Complete">${task.completed ? '❌' : '✅'}</button>
          <button onclick="toggleImportant(${task.id})" title="Toggle Important">${task.important ? '⭐' : '☆'}</button>
          <button onclick="editTask(${task.id})" title="Edit Task">✏️</button>
          <button onclick="deleteTask(${task.id})" title="Delete Task">🗑️</button>
        </div>
      `;
      taskList.appendChild(li);
    });

  updateStats();
}

function updateStats() {
  const total = tasks.length;
  const completed = tasks.filter(t => t.completed).length;
  const important = tasks.filter(t => t.important).length;
  const pending = total - completed;

  const elTotal = document.getElementById('totalTasks');
  const elCompleted = document.getElementById('completedTasks');
  const elPending = document.getElementById('pendingTasks');
  const elImportant = document.getElementById('importantTasks');

  if (elTotal) elTotal.textContent = total;
  if (elCompleted) elCompleted.textContent = completed;
  if (elPending) elPending.textContent = pending;
  if (elImportant) elImportant.textContent = important;
}

function toggleCompletedTasks() {
  showCompleted = !showCompleted;
  const btn = document.getElementById('toggleCompletedBtn');
  if (btn) btn.textContent = showCompleted ? 'Hide Completed' : 'Show Completed';
  renderTasks();
}

function updateDateTime() {
  const el = document.getElementById('currentDateTime');
  if (el) el.textContent = CURRENT_TIME;
}

function updateUserInfo() {
  const el = document.getElementById('currentUser');
  if (el) el.textContent = CURRENT_USER;
}

function saveTasks() {
  localStorage.setItem('tasks', JSON.stringify(tasks));
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/* ===========================
   Reminders
   =========================== */

function shouldTriggerReminder(reminderTime) {
  if (!reminderTime) return false;
  const reminderDate = new Date(reminderTime);
  const now = new Date();
  const diff = Math.abs(reminderDate - now);
  return diff < 60 * 1000 && reminderDate <= now;
}

function playReminderSound() {
  const reminderSound = document.getElementById('reminderSound');
  if (reminderSound) {
    reminderSound.currentTime = 0;
    reminderSound.play().catch(()=>{});
  }
}

function checkReminders() {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);

  const dueSoon = tasks.filter(task => {
    if (!task.date) return false;
    const dueDate = new Date(task.date);
    return !task.completed && task.date && dueDate >= now && dueDate <= tomorrow;
  });

  tasks.forEach(task => {
    if (task.reminderTime && !task.completed && !task._reminded && shouldTriggerReminder(task.reminderTime)) {
      task._reminded = true;
      saveTasks();
      playReminderSound();
      if (Notification.permission === "granted") {
        new Notification("⏰ Custom Task Reminder", {
          body: `Task: ${task.text}\nTime: ${task.reminderTime.replace('T',' ')}`,
          icon: "https://cdn-icons-png.flaticon.com/512/2910/2910791.png"
        });
      }
      alert(`⏰ Custom Reminder:\n${task.text}\nTime: ${task.reminderTime.replace('T',' ')}`);
    }
  });

  if (dueSoon.length > 0) {
    playReminderSound();
    if (Notification.permission === "granted") {
      new Notification("⏰ Task Reminder", {
        body: `You have ${dueSoon.length} task(s) due soon.`,
        icon: "https://cdn-icons-png.flaticon.com/512/2910/2910791.png"
      });
    }
    alert(`⏰ Reminder:\n${dueSoon.map(t => `• ${t.text} (Due: ${t.date})`).join('\n')}`);
  }
}

/* ===========================
   Productivity helpers
   =========================== */

function showTodaysTasks() {
  const today = new Date(CURRENT_TIME).toISOString().split('T')[0];
  const todayTasks = tasks.filter(t => t.date === today);
  if (!todayTasks.length) {
    appendToChat('assistant', "You don't have any tasks scheduled for today!");
  } else {
    let response = "Here are your tasks for today:\n\n";
    todayTasks.forEach(t => response += `• ${t.text} (${t.priority} priority)\n`);
    appendToChat('assistant', response);
  }
}

function analyzeProductivity() {
  const total = tasks.length;
  const completed = tasks.filter(t => t.completed).length;
  const completion_rate = total ? ((completed / total) * 100).toFixed(1) : 0;
  const response = `📊 Productivity Analysis:
• Total Tasks: ${total}
• Completed: ${completed}
• Completion Rate: ${completion_rate}%
• High Priority Tasks: ${tasks.filter(t => t.priority === 'high').length}
• Tasks Due Today: ${tasks.filter(t => t.date === new Date(CURRENT_TIME).toISOString().split('T')[0]).length}

${generateProductivityTip()}`;
  appendToChat('assistant', response);
}

function provideSuggestions() {
  const suggestions = [
    "Break down large tasks into smaller ones",
    "Set specific deadlines for important tasks",
    "Prioritize high-priority tasks first",
    "Review your task list regularly",
    "Mark important tasks with a star"
  ];
  appendToChat('assistant', "Here are some suggestions:\n\n" + suggestions.map(s => `• ${s}`).join('\n'));
}

function provideGeneralHelp() {
  const help = `I can help you with:
• Showing today's tasks
• Analyzing your productivity
• Providing task suggestions
• Adding new tasks

Try saying:
• "Show my tasks for today"
• "Analyze my productivity"
• "Give me suggestions"
• "Add task [task description]"`;
  appendToChat('assistant', help);
}

function generateProductivityTip() {
  const tips = [
    "💡 Try to complete high priority tasks first",
    "💡 Take regular breaks to maintain productivity",
    "💡 Review your tasks at the start of each day",
    "💡 Break down complex tasks into smaller steps",
    "💡 Set realistic deadlines for your tasks"
  ];
  return tips[Math.floor(Math.random() * tips.length)];
}

/* ===========================
   Misc helpers
   =========================== */

function updateDateTime() {
  const el = document.getElementById('currentDateTime');
  if (el) el.textContent = CURRENT_TIME;
}

function updateUserInfo() {
  const el = document.getElementById('currentUser');
  if (el) el.textContent = CURRENT_USER;
}

function updateRewards() {
  const el = document.getElementById('rewardsCount');
  if (el) el.textContent = (rewards || 0);
}

/* ===========================
   End of file
   =========================== */
