/**
 * Google Apps Script for Timing Sheet completed entries.
 *
 * SETUP:
 * 1. Create a Google Sheet with a tab named "Entries".
 * 2. Extensions > Apps Script.
 * 3. Paste this file.
 * 4. Deploy > New deployment > Web app.
 * 5. Execute as: Me.
 * 6. Who has access: Anyone with the link.
 * 7. Copy the Web App URL into the Timing Sheet "Completed Entries Web App URL" field.
 */

function doPost(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName("Entries") || ss.insertSheet("Entries");

  var data = {};
  try {
    data = JSON.parse(e.postData.contents || "{}");
  } catch (err) {
    data = {};
  }

  if (sheet.getLastRow() === 0) {
    sheet.appendRow([
      "Completed At",
      "Job Number",
      "Machine",
      "Process",
      "Status",
      "Quantity",
      "Final Quantity",
      "Task / Comment",
      "Corner",
      "Tile Side",
      "Normal Time",
      "Gluing Time",
      "Taping Time",
      "Total Time",
      "Start Time",
      "End Time"
    ]);
  }

  sheet.appendRow([
    data.completedAt || new Date(),
    data.jobNumber || "",
    data.machine || "",
    data.process || "",
    data.status || "",
    data.quantity || "",
    data.finalQuantity || "",
    data.taskComment || "",
    data.corner || "",
    data.tileSide || "",
    data.normalTime || "",
    data.gluingTime || "",
    data.tapingTime || "",
    data.totalTime || "",
    data.startTime || "",
    data.endTime || ""
  ]);

  return ContentService.createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}
