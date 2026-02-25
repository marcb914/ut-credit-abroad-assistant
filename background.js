// background.js — Automation engine for UT Credit Abroad Assistant
// Manages the full search loop: search → list → scrape → reset → repeat

const BASE_URL = 'https://utdirect.utexas.edu/apps/abroad/credit/list/nlogon/';

let searchTab    = null;  // The tab we reuse for all searches
let courseQueue  = [];    // Remaining courses to search
let totalCourses = 0;     // Total count for progress reporting
let currentCourse = '';   // The course code currently being searched (e.g. "BCH 339N")

// ── Entry point: receive START_SEARCH from popup ───────────────────────────
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'START_SEARCH') {
    courseQueue  = [...msg.courses];
    totalCourses = msg.courses.length;
    startSearchLoop();
  }
});

// ── Main loop controller ───────────────────────────────────────────────────
async function startSearchLoop() {
  if (searchTab) {
    try { await chrome.tabs.get(searchTab.id); }
    catch { searchTab = null; }
  }
  if (!searchTab) {
    searchTab = await chrome.tabs.create({ url: BASE_URL, active: false });
  }
  await waitForTabLoad(searchTab.id);
  processNextCourse();
}

async function processNextCourse() {
  if (courseQueue.length === 0) {
    chrome.runtime.sendMessage({ type: 'SEARCH_COMPLETE' });
    if (searchTab) {
      chrome.tabs.remove(searchTab.id).catch(() => {});
      searchTab = null;
    }
    return;
  }

  currentCourse = courseQueue.shift();
  const doneCount = totalCourses - courseQueue.length;

  chrome.runtime.sendMessage({
    type: 'SEARCH_PROGRESS',
    current: doneCount,
    total: totalCourses,
    course: currentCourse
  });

  // Parse "BCH 339N" → dept="BCH", number="339N"
  const parts = currentCourse.split(' ');
  if (parts.length < 2) {
    console.warn(`Skipping invalid course code: ${currentCourse}`);
    processNextCourse();
    return;
  }
  const dept   = parts[0].trim().toUpperCase();
  const number = parts.slice(1).join(' ').trim();

  try {
    // Step 1: Load search page, fill form, submit
    await chrome.tabs.update(searchTab.id, { url: BASE_URL });
    await waitForTabLoad(searchTab.id);

    await chrome.scripting.executeScript({
      target: { tabId: searchTab.id },
      func: fillSearchForm,
      args: [dept, number]
    });

    await delay(1500);
    await waitForTabLoad(searchTab.id);

    // Step 2: Click "List Courses" on intermediate page
    const clickedList = await chrome.scripting.executeScript({
      target: { tabId: searchTab.id },
      func: clickListCourses
    });

    if (!clickedList[0]?.result) {
      console.warn(`List Courses button not found for ${currentCourse}, skipping.`);
      await delay(1000);
      processNextCourse();
      return;
    }

    await delay(1500);
    await waitForTabLoad(searchTab.id);

    // Step 3: Scrape results — returns array of programName strings (already deduplicated)
    const scrapeResult = await chrome.scripting.executeScript({
      target: { tabId: searchTab.id },
      func: scrapeResultsTable
    });

    const universities = scrapeResult[0]?.result || [];

    // Send one message per unique university found for this course.
    // The popup aggregates: university → list of searched course codes.
    universities.forEach((programName) => {
      chrome.runtime.sendMessage({
        type: 'SEARCH_RESULT',
        courseCode: currentCourse,   // e.g. "BCH 339N" — what the student typed
        programName                  // e.g. "ETH ZURICH"
      });
    });

    console.log(`${currentCourse}: ${universities.length} universities with approved match`);

  } catch (err) {
    console.error(`Error processing ${currentCourse}:`, err);
    chrome.runtime.sendMessage({
      type: 'SEARCH_ERROR',
      message: `Error on ${currentCourse}: ${err.message}`
    });
  }

  await delay(1500);
  processNextCourse();
}

// ── Functions injected into the UT page ───────────────────────────────────

// Step 1: Fill department dropdown + course number field, then submit
function fillSearchForm(dept, number) {
  const deptSelect   = document.querySelector('#id_search_dept_abbrev');
  const numberInput  = document.querySelector('#id_search_course_nbr');
  const searchButton = document.querySelector('#search_button');

  if (!deptSelect || !numberInput || !searchButton) {
    console.warn('Search form elements not found');
    return false;
  }

  deptSelect.value = dept;
  deptSelect.dispatchEvent(new Event('change', { bubbles: true }));

  numberInput.value = number;
  numberInput.dispatchEvent(new Event('input', { bubbles: true }));

  searchButton.click();
  return true;
}

// Step 2: Click "List Courses" on the intermediate page
function clickListCourses() {
  const btn = document.querySelector('#list_button');
  if (!btn) return false;
  btn.click();
  return true;
}

// Step 3: Scrape #equivTable — return deduplicated list of university/program names
// Table columns: 0=Status | 1=UT Course Equivalent | 2=Title | 3=Foreign Course#
//                4=See Note | 5=Program Name | 6=Location | 7=City | 8=Country
function scrapeResultsTable() {
  const table = document.querySelector('#equivTable');
  if (!table) return [];

  // Dynamically detect which column is "Program Name" from the header
  // so the scraper survives if UT ever reorders columns
  let statusIdx = 0;
  let programIdx = 5;  // default based on observed HTML
  const headers = table.querySelectorAll('thead th');
  headers.forEach((th, i) => {
    const t = th.textContent.toLowerCase();
    if (t.includes('status'))  statusIdx  = i;
    if (t.includes('program')) programIdx = i;
  });

  const seenPrograms = new Set();
  const rows = table.querySelectorAll('tbody tr');

  rows.forEach(row => {
    if (row.classList.contains('not_apprv')) return;

    const cells = row.querySelectorAll('td');
    if (cells.length <= programIdx) return;

    const status = cells[statusIdx].textContent.trim();
    if (status !== 'Approved') return;

    // University/program name is in span.left > a inside the program column
    const progLink = cells[programIdx].querySelector('span.left a');
    const programName = progLink
      ? progLink.textContent.trim()
      : cells[programIdx].textContent.trim();

    if (programName) seenPrograms.add(programName);
  });

  // Return as array — one entry per unique university for this course
  return Array.from(seenPrograms);
}

// ── Utilities ──────────────────────────────────────────────────────────────
function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function waitForTabLoad(tabId, timeout = 15000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      reject(new Error(`Tab ${tabId} load timed out`));
    }, timeout);

    function listener(updatedTabId, info) {
      if (updatedTabId === tabId && info.status === 'complete') {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        setTimeout(resolve, 300);
      }
    }

    chrome.tabs.get(tabId, (tab) => {
      if (tab.status === 'complete') {
        clearTimeout(timer);
        resolve();
      } else {
        chrome.tabs.onUpdated.addListener(listener);
      }
    });
  });
}
