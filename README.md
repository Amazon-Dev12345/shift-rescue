# Shift Rescue

Find a replacement for a canceled volunteer assignment. The planner checks direct cover first. It also checks whether a qualified volunteer could move from an overlapping shift if a second available person took that shift.

**[Windows x64 ZIP](https://github.com/Amazon-Dev12345/shift-rescue/releases/latest/download/shift-rescue-windows-x64.zip)** · **[Single HTML download](https://github.com/Amazon-Dev12345/shift-rescue/releases/latest/download/shift-rescue.html)**

Extract the whole ZIP and start `shift-rescue.exe`. The unsigned Windows app uses the Microsoft Edge WebView2 Runtime. You can also open the HTML file directly in a modern browser, including on macOS and Linux.

![App preview with example data](docs/preview.png)

Open **index.html** with **style.css** and **app.js** beside it in a modern browser. No setup, accounts, browser storage or network calls are required.

## Walk through a swap

The fictional Saturday sound desk loses Sam. Nobody qualified is free for the full three hours. Nina can move to Audio if Zoe takes her café shift. The sample has three possible swaps.

1. Choose a plan. Expand **How were these matches chosen?** to see why people are available or excluded.
2. Open **Draft messages**. Edit and copy the requests, or download them together. Send them yourself. Reopening the dialog regenerates the text.
3. After the volunteers agree, check each confirmation. Only then can you download a new roster. Changing plans clears confirmations.
4. Select another roster row to explore a different cancellation. To apply a second change to an updated roster, reimport the downloaded file first.

## Use your own spreadsheets

Open **Import CSVs**. Replace both samples with comma-separated UTF-8 data, by file or paste. Downloadable examples are included. Keep the required headings in any order. Additional roster columns and row order are retained.

**Roster** has one row per assignment. Every id must be unique.

```csv
id,date,start,end,role,volunteer
Desk,2027-05-15,08:00,10:00,Audio,Alex
Gate,2027-05-15,09:00,11:00,Welcome,Blair
```

**Availability** has one row per continuous time window. Separate skills with a vertical bar.

```csv
volunteer,skills,date,start,end
Blair,Audio|Welcome,2027-05-15,08:00,11:00
Casey,Welcome,2027-05-15,09:00,11:00
```

- Use distinct, consistent names. Names and role matches ignore case and repeated spaces. People sharing the same name need distinct labels in both files.
- Dates are YYYY-MM-DD. Use 24-hour HH:MM times in one local timezone on the same day. An end of 24:00 is allowed. Adjacent shifts do not conflict. Existing overlaps for one person must be resolved first.
- Quote cells containing commas or quotes. Output prefixes formula-like cells with an apostrophe to reduce spreadsheet interpretation. Inspect any such changes before reuse.
- Files should be under 2 MB, with up to 3,000 rows each and 300 people in Availability. Each required field must fit on one line within 180 characters.

## Scope

Only a volunteered time window with the exact required skill covering the full shift qualifies. Partial windows are never merged. The person who canceled is excluded from all replacements. The planner releases at most one overlapping assignment. It does not evaluate travel time, workload, seniority, breaks or certification expiry. Check those details and confirm current availability directly. The tool records your checkboxes locally for this plan, without contacting anyone or verifying consent.

Refreshing discards changes. Keep downloaded rosters and drafts private, especially if they include real names or contact information.

Run `node --test` with a current Node.js version to test matching, overlaps, independent confirmations, import validation and CSV export.

## Rebuild the downloads

Run `node --test` and `node build.mjs` with a current Node.js installation. The latter creates a standalone HTML file in a clean checkout. On Windows x64, run `.\windows\build.ps1` from PowerShell with the .NET Framework 4 compiler installed. The script downloads the pinned WebView2 SDK, checks its digest, and packages the desktop app in `dist/`.

[MIT license](LICENSE)
