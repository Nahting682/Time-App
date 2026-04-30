TIMING SHEET - TEAM SHARING NOTES

CSV IMPORT
1. Open your schedule in Excel.
2. Save As -> CSV UTF-8 (Comma delimited).
3. Open the Timing Sheet app.
4. Upload the CSV in the Schedule section.
5. Choose Machine, then type/select Job Number to prefill.

IMPORTANT ABOUT MULTIPLE IPADS
This current app stores data in localStorage, which means:
- Each iPad saves its own entries only.
- Entries do NOT automatically appear on other iPads.
- GitHub Pages can host the app, but it does not share live data by itself.

TO MAKE IT SHARED FOR A TEAM
You need one shared database/backend.

BEST OPTIONS:
1. Google Sheets backend
   - Good if you want simple spreadsheet records.
   - Each iPad submits entries to the same Google Sheet.
   - Needs Google Apps Script.

2. Firebase / Supabase backend
   - Best for live team use.
   - Multiple iPads can see shared jobs/entries.
   - Better for real-time status.

3. Microsoft Excel Online / OneDrive
   - Possible, but more complex with login/API.

RECOMMENDED NEXT STEP
Use Google Sheets as the shared storage:
- Schedule is stored in Google Sheets.
- App loads jobs from the Sheet.
- Completed entries are submitted back to the Sheet.
- All iPads see the same shared data.

Current version included here is still local/offline, but the import area has been made clearer.
