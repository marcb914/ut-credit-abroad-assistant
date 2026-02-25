// popup.js — UI controller for UT Credit Abroad Assistant

const startBtn       = document.getElementById('startBtn');
const courseInput    = document.getElementById('courseInput');
const statusBox      = document.getElementById('statusBox');
const statusLabel    = document.getElementById('statusLabel');
const statusText     = document.getElementById('statusText');
const progressBar    = document.getElementById('progressBar');
const resultsSection = document.getElementById('resultsSection');
const resultsTitle   = document.getElementById('resultsTitle');
const resultsBody    = document.getElementById('resultsBody');
const exportBtn      = document.getElementById('exportBtn');

// aggregatedResults shape:
//   { "ETH ZURICH": ["BCH 339N", "BCH 370"], "UNIVERSITY OF MELBOURNE": ["BCH 339N"] }
let aggregatedResults = {};

// ── On open: restore any saved results ────────────────────────────────────
chrome.storage.local.get(['searchResults', 'searchStatus'], (data) => {
  if (data.searchResults && Object.keys(data.searchResults).length > 0) {
    aggregatedResults = data.searchResults;
    renderResults(aggregatedResults);
  }
  if (data.searchStatus) {
    const s = data.searchStatus;
    showStatus(s.label, s.text, s.progress);
  }
});

// ── Listen for messages from background script ─────────────────────────────
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'SEARCH_PROGRESS') {
    showStatus(
      `Searching ${msg.current} of ${msg.total}`,
      `Current: ${msg.course}`,
      (msg.current / msg.total) * 100
    );
  }

  if (msg.type === 'SEARCH_RESULT') {
    const { programName, courseCode } = msg;

    // Group by university: each university maps to the list of searched course codes found there
    if (!aggregatedResults[programName]) {
      aggregatedResults[programName] = [];
    }
    // Only add the course code once per university (guard against duplicate messages)
    if (!aggregatedResults[programName].includes(courseCode)) {
      aggregatedResults[programName].push(courseCode);
    }

    renderResults(aggregatedResults);
    chrome.storage.local.set({ searchResults: aggregatedResults });
  }

  if (msg.type === 'SEARCH_COMPLETE') {
    const count = Object.keys(aggregatedResults).length;
    showStatus('✅ Done!', `Found matches at ${count} universit${count === 1 ? 'y' : 'ies'}.`, 100);
    startBtn.disabled = false;
    startBtn.textContent = '🔍 Start New Search';
  }

  if (msg.type === 'SEARCH_ERROR') {
    showStatus('⚠️ Error', msg.message, null);
    startBtn.disabled = false;
    startBtn.textContent = '🔍 Start Search';
  }
});

// ── Start button ───────────────────────────────────────────────────────────
startBtn.addEventListener('click', () => {
  const raw = courseInput.value.trim();
  if (!raw) { alert('Please enter at least one course code.'); return; }

  const courses = raw
    .split('\n')
    .map(c => c.trim().toUpperCase())
    .filter(c => c.length > 0);

  if (courses.length === 0) { alert('No valid course codes found.'); return; }

  // Reset everything
  aggregatedResults = {};
  resultsBody.innerHTML = '';
  resultsSection.classList.remove('visible');
  chrome.storage.local.remove(['searchResults', 'searchStatus']);

  startBtn.disabled = true;
  startBtn.textContent = '⏳ Searching...';
  showStatus('Starting...', `Preparing to search ${courses.length} course(s)...`, 0);

  chrome.runtime.sendMessage({ type: 'START_SEARCH', courses });
});

// ── Export CSV ─────────────────────────────────────────────────────────────
exportBtn.addEventListener('click', () => {
  if (Object.keys(aggregatedResults).length === 0) return;

  const rows = [['University / Program', 'Total Matches', 'Courses Found']];
  sortedEntries(aggregatedResults).forEach(([prog, courses]) => {
    rows.push([prog, courses.length, courses.join(' | ')]);
  });

  const csv  = rows.map(r => r.map(cell => `"${cell}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = 'ut_credit_abroad_results.csv';
  a.click();
  URL.revokeObjectURL(url);
});

// ── Helpers ────────────────────────────────────────────────────────────────
function showStatus(label, text, progress) {
  statusBox.classList.add('visible');
  statusLabel.textContent = label;
  statusText.textContent  = text;
  if (progress !== null) {
    progressBar.style.width = Math.min(100, progress) + '%';
  }
  chrome.storage.local.set({ searchStatus: { label, text, progress } });
}

// Sort universities by number of matched courses, descending
function sortedEntries(data) {
  return Object.entries(data).sort((a, b) => b[1].length - a[1].length);
}

function renderResults(data) {
  const entries = sortedEntries(data);
  resultsSection.classList.add('visible');
  resultsTitle.textContent =
    `Results — ${entries.length} universit${entries.length === 1 ? 'y' : 'ies'} found`;
  resultsBody.innerHTML = '';

  if (entries.length === 0) {
    resultsBody.innerHTML =
      '<tr><td colspan="3" class="no-results">No approved matches found yet.</td></tr>';
    return;
  }

  entries.forEach(([university, courses]) => {
    const tr = document.createElement('tr');

    // Column 1: University name
    const tdUni = document.createElement('td');
    tdUni.textContent = university;
    tdUni.style.fontWeight = '600';

    // Column 2: Total number of matched courses
    const tdCount = document.createElement('td');
    tdCount.className = 'match-count';
    tdCount.textContent = courses.length;

    // Column 3: The searched course codes found at this university
    const tdCourses = document.createElement('td');
    const tagWrap = document.createElement('div');
    tagWrap.className = 'course-tags';
    courses.forEach(code => {
      const tag = document.createElement('span');
      tag.className = 'course-tag';
      tag.textContent = code;
      tagWrap.appendChild(tag);
    });
    tdCourses.appendChild(tagWrap);

    tr.appendChild(tdUni);
    tr.appendChild(tdCount);
    tr.appendChild(tdCourses);
    resultsBody.appendChild(tr);
  });
}
