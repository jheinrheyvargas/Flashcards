/* =====================================================================
   db.js - the DATABASE file

   Our database has two TABLES. A table is a list of rows (records):

     subjects table:  { id: 1, name: "Biology" }
     cards table:     { id: 1, subjectId: 1, question: "...", answer: "..." }

   Every row has its own id number. A card's subjectId is the id of the
   subject it belongs to. That link is how the two tables are related.

   The tables are stored in the browser's own storage (localStorage), so
   the data is still there after you close the page.
   This file only saves and loads. It does not touch the screen.
   ===================================================================== */

/* Does: reads one table from the browser's storage and returns it as a list of rows.
   For: loading the saved subjects and cards when the page opens.
   tableName is the name it was saved under: 'subjects' or 'cards'. */
function loadTable(tableName) {
  try {                                             // "try" runs the code and catches any error
    const text = localStorage.getItem(tableName);   // storage only holds plain text
    if (text === null) {
      return [];                                    // nothing saved yet (first visit): return an empty table
    }
    return JSON.parse(text);                        // turn the saved text back into a real list
  } catch (error) {
    // Runs only if something went wrong. We print it so it can be debugged, and return an empty table.
    console.log('Could not load ' + tableName, error);
    return [];
  }
}

/* Does: saves a whole table (list of rows) into the browser's storage.
   For: keeping the data after every change, so nothing is lost when the page closes. */
function saveTable(tableName, rows) {
  try {
    // JSON.stringify turns the list into text, because storage can only hold text
    localStorage.setItem(tableName, JSON.stringify(rows));
  } catch (error) {
    console.log('Could not save ' + tableName, error);
  }
}

/* Does: gives a new row the next free id number (the biggest id so far + 1).
   For: making sure every row has its own unique id, so we can find, edit and delete it later. */
function makeNewId(rows) {
  let biggest = 0;                                  // start at 0, so the very first id will be 1
  for (let i = 0; i < rows.length; i++) {           // look at every row, one by one
    if (rows[i].id > biggest) {
      biggest = rows[i].id;                         // remember the biggest id found
    }
  }
  return biggest + 1;
}

/* Does: tests whether the browser lets us save data.
   For: some browsers (for example in private mode) block storage. Then the app shows a warning
   instead of silently losing the user's cards. */
function isStorageAvailable() {
  try {
    localStorage.setItem('studydeck-test', '1');    // try to save something tiny...
    localStorage.removeItem('studydeck-test');      // ...then remove it again
    return true;                                    // it worked, so storage is available
  } catch (error) {
    return false;                                   // the browser refused, so storage is blocked
  }
}