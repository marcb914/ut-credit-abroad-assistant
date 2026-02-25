# UT Credit Abroad Assistant — Chrome Extension

## How to Install

1. Open Chrome and go to `chrome://extensions/`
2. Enable **Developer Mode** (toggle in top-right corner)
3. Click **"Load unpacked"**
4. Select this entire `ut-credit-abroad-extension` folder
5. The extension icon (🤘) will appear in your toolbar

---

## How to Use

1. **Log into MyCredit Abroad first** at [utdirect.utexas.edu](https://utdirect.utexas.edu/apps/abroad/credit/list/nlogon/)
2. Click the extension icon in your toolbar
3. Paste your required UT course codes — one per line:
   ```
   BCH 339N
   BCH 370
   CH 310C
   ```
4. Click **Start Search**
5. A background tab will open and automatically run every search
6. Results appear in real-time, sorted by most matches
7. Click **Export CSV** to download results for your advisor

---

## What It Does

For each course code you enter, the extension:
1. Navigates to the MyCredit Abroad search page
2. Selects the correct department from the dropdown
3. Enters the course number
4. Clicks Search → then "List Courses"
5. Scrapes only **Approved** course equivalents
6. Aggregates results by university/program

The final table shows which universities have the most approved equivalents for your required courses.

---

## Notes

- You **must be logged in** to UT Direct / MyCredit Abroad before running a search
- A 1.5 second delay is built in between searches to avoid rate limiting
- Only "Approved" status courses are counted (not "Expired Approved")
- Results are saved locally and persist if you close/reopen the popup

---

## File Structure

```
ut-credit-abroad-extension/
├── manifest.json       ← Extension config & permissions
├── background.js       ← Automation engine (search loop)
├── popup.html          ← User interface
├── popup.js            ← UI logic & result rendering
├── icons/              ← Extension icons (add your own)
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md
```

---

## Troubleshooting

**"List Courses button not found"** — The search returned no programs. The course may not exist in the system or the dept abbreviation is wrong.

**Results not loading** — Make sure you're logged into UT Direct. The extension cannot bypass authentication.

**Extension crashes mid-search** — Click "Start New Search" to retry. Previously found results are cleared on each new search.
