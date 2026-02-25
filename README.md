# UT Credit Abroad Assistant
> A Chrome extension that automates searching UT Austin's MyCredit Abroad system so students can instantly see which study abroad universities have the most approved equivalents for their required courses.

---

## The Problem It Solves
UT students planning to study abroad have to manually search every course code one by one on MyCredit Abroad to find out which universities have approved equivalents. With 10+ required courses this takes 30+ minutes of repetitive clicking. This extension does all of that automatically in the background and outputs a single sorted table.

---

## How To Install

### Prerequisites
- Google Chrome browser
- Must have a UT EID and be able to log into [UT Direct](https://utdirect.utexas.edu)

### Steps
1. Download or clone this repository
2. Open Chrome and go to `chrome://extensions/`
3. Enable **Developer Mode** (toggle in the top-right corner)
4. Click **Load unpacked**
5. Select the root folder of this project (the one containing `manifest.json`)
6. The UT burnt orange extension icon appears in your Chrome toolbar

### Updating After Code Changes
After editing any file locally in VS Code, just go to `chrome://extensions/` and click the **refresh icon** on the extension. Chrome reloads from your local files instantly — no reinstall needed.

---

## How To Use

1. **Log into MyCredit Abroad first** — go to [utdirect.utexas.edu](https://utdirect.utexas.edu/apps/abroad/credit/list/nlogon/) and sign in with your UT EID. The extension cannot bypass UT authentication.
2. Click the extension icon in your Chrome toolbar
3. Paste your required UT course codes into the text box, one per line:
   ```
   BCH 339N
   BCH 370
   CH 310C
   MBS 344
   ```
4. Click **Start Search**
5. A background tab opens and automatically runs every search — you can keep working in other tabs
6. Results populate in real time, sorted by most matches at the top
7. Click **Export CSV** to download the results for your advisor

---

## Output Format

The results table has three columns:

| University / Program | Matches | Courses Found |
|---|---|---|
| ETH ZURICH | 3 | `BCH 339N` `BCH 370` `CH 310C` |
| UNIVERSITY OF MELBOURNE | 1 | `BCH 339N` |

- **University / Program** — the name of the study abroad program as listed in MyCredit Abroad
- **Matches** — how many of your searched course codes have an approved equivalent there
- **Courses Found** — the specific course codes from your list that are approved at that university
- Sorted descending by Matches so the best options are always at the top

---

## Architecture & File Structure

```
ut-credit-abroad-assistant/
├── manifest.json       ← Extension config, permissions, host access
├── background.js       ← Automation engine: drives the full search loop
├── popup.html          ← User interface (the popup window)
├── popup.js            ← UI logic, result aggregation, rendering
├── icons/              ← Extension icons (UT burnt orange)
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md
```

### manifest.json
- Manifest v3 (current Chrome standard)
- Permissions: `storage`, `tabs`, `scripting`, `activeTab`
- Host permissions: `https://utdirect.utexas.edu/*`
- Registers `background.js` as the service worker

### background.js
The core automation engine. Manages a queue of course codes and drives the browser through each search step without requiring user interaction. Key responsibilities:
- Receives `START_SEARCH` message from popup with array of course codes
- Opens a single background tab and reuses it for all searches
- Parses each course code into dept + number (e.g. `BCH 339N` → `BCH` + `339N`)
- Injects scripts into the tab to fill forms and click buttons
- Scrapes the results table and sends matches back to popup
- Handles rate limiting with 1.5 second delays between searches

### popup.html / popup.js
The user-facing interface. Responsibilities:
- Text area for course code input
- Start Search button that sends course list to background.js
- Live status indicator showing current search progress
- Real-time results table that updates as each search completes
- Aggregates results by university (keyed by program name)
- Export to CSV button
- Persists results to `chrome.storage.local` so they survive popup close/reopen

---

## Search Flow (Exact Steps)

The extension replicates this exact manual workflow on MyCredit Abroad:

```
Step 1 — Search Page
  URL: https://utdirect.utexas.edu/apps/abroad/credit/list/nlogon/
  Selector: #id_search_dept_abbrev  → set dropdown value to dept (e.g. "BCH")
  Selector: #id_search_course_nbr   → type course number (e.g. "339N")
  Selector: #search_button          → click to submit

Step 2 — Intermediate Page
  Selector: #list_button            → click "List Courses" (no program selection needed)
                                      this returns ALL programs with that course

Step 3 — Results Page
  Selector: #equivTable tbody tr    → iterate all rows
  Filter:   cells[0] === "Approved" → skip Expired Approved and other statuses
  Skip:     rows with class "not_apprv"
  Extract:  cells[5] → span.left > a → textContent = university/program name
  Column detection is dynamic from thead th text in case UT reorders columns

Step 4 — Reset
  Selector: div.center a            → click "New Search" to return to Step 1
```

---

## Data Structure

```javascript
// aggregatedResults in popup.js
// Key: university/program name (string)
// Value: array of searched course codes found at that university
aggregatedResults = {
  "ETH ZURICH": ["BCH 339N", "BCH 370", "CH 310C"],
  "UNIVERSITY OF MELBOURNE": ["BCH 339N"],
  "UNIVERSITY OF AMSTERDAM": ["BCH 370"]
}

// Messages passed between background.js and popup.js
{ type: 'START_SEARCH',    courses: ["BCH 339N", "BCH 370"] }
{ type: 'SEARCH_PROGRESS', current: 2, total: 5, course: "BCH 370" }
{ type: 'SEARCH_RESULT',   courseCode: "BCH 339N", programName: "ETH ZURICH" }
{ type: 'SEARCH_COMPLETE' }
{ type: 'SEARCH_ERROR',    message: "..." }
```

---

## Key Selectors Reference

| Selector | Page | Purpose |
|---|---|---|
| `#id_search_dept_abbrev` | Search | Department dropdown |
| `#id_search_course_nbr` | Search | Course number input |
| `#search_button` | Search | Submit search form |
| `#list_button` | Intermediate | List all courses button |
| `#equivTable tbody tr` | Results | Result rows to scrape |
| `div.center a` | Results | New Search / reset link |

---

## Known Limitations

- Only collects **Approved** status rows — Expired Approved are ignored
- If a university appears multiple times for the same course (different foreign equivalents), it is only counted once per course code
- No handling for paginated results if a search returns more than one page
- Relies on UT's existing session — user must be logged in before running
- 1.5 second delays between steps mean large course lists take time (10 courses ≈ ~45 seconds)
- Program names are matched by exact string so "ETH Zurich" and "ETH ZURICH" would count as different universities if UT is inconsistent

---

## Planned Features

- [ ] Filter results table by country
- [ ] Filter results table by semester availability (Fall / Spring / Summer)
- [ ] Toggle to include Expired Approved courses
- [ ] Import course codes directly from a degree audit PDF
- [ ] Show which courses had zero results (currently silently skipped)
- [ ] Adjustable delay setting for slower connections
- [ ] Save and reload previous search sessions by name
- [ ] Handle pagination if results exceed one page
- [ ] Chrome Web Store publication for campuswide distribution

---

## Development Workflow

### Setup
```bash
git clone https://github.com/marcb914/ut-credit-abroad-assistant.git
cd ut-credit-abroad-assistant
# Open folder in VS Code, load unpacked in chrome://extensions/
```

### Edit → Test Loop
```
1. Edit file in VS Code → Ctrl+S
2. Go to chrome://extensions/ → click refresh icon on extension
3. Test in browser
4. Repeat
```

### Saving Changes to GitHub
```bash
git add .
git commit -m "describe what you changed"
git push
```

### Working with GitHub Copilot
When adding a new feature, open Copilot chat and reference files directly:
```
@README.md @background.js @popup.js
[describe what you want to add or fix]
```
The `@filename` syntax gives Copilot full context of the current codebase before it responds.

---

## Sharing the Extension

**For technical users** — share the GitHub link. They clone/download, load unpacked in developer mode.

**For non-technical users** — go to `chrome://extensions/` → Pack Extension → share the generated `.crx` file.

**For campuswide distribution** — publish to the Chrome Web Store (one-time $5 developer fee, requires review).

---

## Contributing

This project was built for UT Austin students. If you want to add features or fix bugs:
1. Fork the repo
2. Create a branch: `git checkout -b feature/your-feature-name`
3. Make your changes and test them
4. Push and open a Pull Request

---

*Built for UT Austin students · Uses only approved public search interfaces · Requires valid UT EID login*
