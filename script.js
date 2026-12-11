/* =====================================================================
   script.js - everything the page DOES.

   The steps are always the same:
     1. The user clicks something.
     2. We change our lists (subjects / cards).
     3. We save the lists to the database (db.js).
     4. We redraw the screen from the lists (showEverything).
   ===================================================================== */

/* ===== 1. VARIABLES (what the page remembers) =====
   "let" makes a variable whose value can change later. */
let subjects = [];            // the subjects table (a list of subject rows)
let cards = [];               // the cards table (a list of card rows)
let selectedSubjectId = 0;    // which subject is chosen in the sidebar. 0 means "All subjects"
let searchText = '';          // what the user typed in the search box
let editingCardId = 0;        // id of the card being edited. 0 means "not editing"
let studyCards = [];          // the shuffled cards used in study mode
let studyIndex = 0;           // which study card is on screen (0 = the first)
let isFlipped = false;        // is the study card showing its answer?

/* ===== 2. SMALL HELPER FUNCTIONS =====
   Small tools that other functions use again and again. */

/* Does: looks through a list and returns the row with the given id (or null if none).
   For: finding a card or subject when we only know its id number. */
function findById(list, id) {
  for (let i = 0; i < list.length; i++) {     // check each row, one by one
    if (list[i].id === id) {
      return list[i];                         // found it, so stop and give it back
    }
  }
  return null;                                // looked at everything, nothing matched
}

/* Does: returns a NEW list that has every row except the one with this id.
   For: deleting a row from a table. */
function removeById(list, id) {
  const result = [];                          // start with an empty list
  for (let i = 0; i < list.length; i++) {
    if (list[i].id !== id) {                  // keep every row that is NOT the one to delete
      result.push(list[i]);                   // push adds an item to the end of a list
    }
  }
  return result;
}

/* Does: turns the special characters & < > " into harmless text codes.
   For: safety. If someone types <b> in a card, it shows as text instead of being treated as HTML,
   so it can't break or change the page. Quotes are escaped too, because a quote could break out of
   an HTML attribute such as aria-label="...". */
function escapeText(text) {
  text = String(text);                        // make sure we are working with text
  text = text.replace(/&/g, '&amp;');
  text = text.replace(/</g, '&lt;');
  text = text.replace(/>/g, '&gt;');
  text = text.replace(/"/g, '&quot;');
  return text;
}

/* Does: gives the name of the subject with this id.
   For: showing the subject name on each card (cards only store the subject's id number). */
function getSubjectName(id) {
  const subject = findById(subjects, id);
  if (subject === null) {
    return 'Unknown';                         // the subject was not found
  }
  return subject.name;
}

/* Does: counts how many cards belong to a subject.
   For: the number shown next to each subject in the sidebar, e.g. "Biology (3)". */
function countCards(subjectId) {
  let count = 0;
  for (let i = 0; i < cards.length; i++) {
    if (cards[i].subjectId === subjectId) {
      count = count + 1;
    }
  }
  return count;
}

/* Does: returns only the cards that match the chosen subject AND the search text.
   For: showing the right cards in the list, and choosing which cards to study. */
function getVisibleCards() {
  const result = [];
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    // Is the card in the chosen subject? (0 means "all subjects", so everything passes)
    const inSubject = (selectedSubjectId === 0 || card.subjectId === selectedSubjectId);
    // Put the question and answer together in lowercase, so the search ignores capital letters
    const words = (card.question + ' ' + card.answer).toLowerCase();
    // Does the text contain what the user searched for? (an empty search matches everything)
    const matchesSearch = words.includes(searchText);
    if (inSubject && matchesSearch) {
      result.push(card);                      // the card passed both checks, so keep it
    }
  }
  return result;
}

/* Does: saves both tables to the database.
   For: called after every change so the data is never lost. */
function saveAll() {
  saveTable('subjects', subjects);
  saveTable('cards', cards);
}

/* ===== 3. SUBJECTS ===== */

/* Does: adds a new subject from the "New subject" box.
   For: creating the groups that cards are sorted into. Runs when "Add subject" is clicked. */
function addSubject() {
  const input = document.getElementById('subjectName');   // find the text box on the page
  const name = input.value.trim();                        // read what was typed; trim() removes spaces at the start and end

  if (name === '') {                                      // nothing typed
    alert('Enter a subject name.');
    return;                                               // "return" stops the function here
  }
  // Refuse duplicates (capital letters ignored): check every existing subject
  for (let i = 0; i < subjects.length; i++) {
    if (subjects[i].name.toLowerCase() === name.toLowerCase()) {
      alert('That subject already exists.');
      return;
    }
  }

  const subject = { id: makeNewId(subjects), name: name };   // make the new row with its own id
  subjects.push(subject);                                    // add the new row to the table
  selectedSubjectId = subject.id;                            // select the new subject right away
  input.value = '';                                          // empty the text box
  saveAll();                                                 // save to the database
  showEverything();                                          // redraw the screen
}

/* Does: deletes a subject and all the cards inside it.
   For: removing a subject you no longer need. Runs when a subject's ✕ is clicked. */
function deleteSubject(id) {
  // confirm() shows an OK / Cancel box. It protects against accidental deletes.
  const ok = confirm('Delete "' + getSubjectName(id) + '" and all of its cards?');
  if (!ok) {
    return;                                    // the user pressed Cancel, so do nothing
  }
  // Keep every card that does NOT belong to this subject. A card can't exist without its subject.
  const keptCards = [];
  for (let i = 0; i < cards.length; i++) {
    if (cards[i].subjectId !== id) {
      keptCards.push(cards[i]);
    }
  }
  cards = keptCards;
  subjects = removeById(subjects, id);         // now remove the subject itself

  if (selectedSubjectId === id) {
    selectedSubjectId = 0;                     // the chosen subject is gone, so go back to "All subjects"
  }
  saveAll();
  showEverything();
}

/* Does: remembers which subject the user clicked in the sidebar.
   For: showing only that subject's cards. */
function selectSubject(id) {
  selectedSubjectId = id;
  showEverything();
}

/* ===== 4. CARDS ===== */

/* Does: saves a card. If we are editing, it changes the existing card; otherwise it creates a new one.
   For: runs when "Save card" / "Update card" is clicked. */
function saveCard() {
  // Read the form. Number() turns the dropdown's text value into a number.
  const subjectId = Number(document.getElementById('cardSubject').value);
  const question = document.getElementById('cardQuestion').value.trim();
  const answer = document.getElementById('cardAnswer').value.trim();
  const message = document.getElementById('formMessage');   // the red message area

  // Validation: check the input before saving, and show a message if something is missing
  if (subjectId === 0) {
    message.textContent = 'Add a subject first, then pick it.';
    return;
  }
  if (question === '' || answer === '') {
    message.textContent = 'Both question and answer are required.';
    return;
  }

  if (editingCardId === 0) {
    // NEW card: add a row to the cards table with its own id
    cards.push({ id: makeNewId(cards), subjectId: subjectId, question: question, answer: answer });
  } else {
    // EXISTING card: find it and change its values
    const card = findById(cards, editingCardId);
    card.subjectId = subjectId;
    card.question = question;
    card.answer = answer;
    editingCardId = 0;                         // editing is finished
  }

  clearCardForm();
  saveAll();
  showEverything();
}

/* Does: deletes one card.
   For: removing a card you no longer need. Runs when a card's Delete button is clicked. */
function deleteCard(id) {
  if (!confirm('Delete this card?')) {
    return;                                    // the user pressed Cancel
  }
  cards = removeById(cards, id);
  if (editingCardId === id) {
    editingCardId = 0;                         // the card being edited no longer exists
  }
  saveAll();
  showEverything();
}

/* Does: puts a card's values into the form and switches the form to "edit" mode.
   For: changing a card. Runs when a card's Edit button is clicked. */
function startEdit(id) {
  const card = findById(cards, id);
  editingCardId = id;                          // remember which card we are editing
  document.getElementById('cardSubject').value = card.subjectId;
  document.getElementById('cardQuestion').value = card.question;
  document.getElementById('cardAnswer').value = card.answer;
  showFormTitle();                             // change the form title and buttons to "Edit" mode
}

/* Does: leaves edit mode without saving.
   For: runs when "Cancel edit" is clicked. */
function cancelEdit() {
  editingCardId = 0;
  clearCardForm();
  showFormTitle();
}

/* Does: empties the question box, answer box, and error message.
   For: getting the form ready for the next card. */
function clearCardForm() {
  document.getElementById('cardQuestion').value = '';
  document.getElementById('cardAnswer').value = '';
  document.getElementById('formMessage').textContent = '';
}

/* Does: filters the cards by what the user typed in the search box.
   For: finding a card quickly. Runs every time a letter is typed. */
function searchCards() {
  searchText = document.getElementById('searchInput').value.toLowerCase();
  startStudy();                                // the study deck must follow the search too
  showStudyCard();
  showCards();
}

/* ===== 5. STUDY MODE ===== */

/* Does: returns a shuffled copy of a list.
   For: studying the cards in a different random order each time.
   How: go from the end to the start and swap each card with a random card at or before it (Fisher-Yates). */
function shuffle(list) {
  const copy = list.slice();                       // slice() makes a copy, so the original order is kept
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1)); // a random whole number from 0 to i
    const temp = copy[i];                          // swap copy[i] and copy[j] using a temporary spot
    copy[i] = copy[j];
    copy[j] = temp;
  }
  return copy;
}

/* Does: builds a new shuffled study deck from the cards that match the subject and search.
   For: the start of every study session, or after anything changes. */
function startStudy() {
  studyCards = shuffle(getVisibleCards());
  studyIndex = 0;                                  // begin at the first card
  isFlipped = false;                               // begin showing the question side
  document.getElementById('flashcard').classList.remove('flipped');
}

/* Does: puts the current study card's text on the screen (or shows the "no cards" message).
   For: showing which card the user is on. */
function showStudyCard() {
  const hasCards = studyCards.length > 0;
  document.getElementById('studyEmpty').hidden = hasCards;     // show the message only when there are no cards
  document.getElementById('studyBody').hidden = !hasCards;     // hide the card area when there are no cards
  if (!hasCards) {
    return;
  }

  const card = studyCards[studyIndex];
  // textContent puts plain text on the page (safe: it never runs typed HTML)
  document.getElementById('studyCounter').textContent = 'Card ' + (studyIndex + 1) + ' of ' + studyCards.length;
  document.getElementById('studySubject').textContent = getSubjectName(card.subjectId);
  document.getElementById('studyQuestion').textContent = card.question;
  document.getElementById('studyAnswer').textContent = card.answer;
}

/* Does: flips the card over (question to answer, or back).
   For: runs when the card is clicked.
   How: adds or removes the class "flipped". The CSS does the flip animation. */
function flipCard() {
  isFlipped = !isFlipped;                          // "!" reverses true to false and false to true
  document.getElementById('flashcard').classList.toggle('flipped', isFlipped);
}

/* Does: lets the keyboard flip the card (Enter or Space).
   For: people who cannot use a mouse, and anyone who prefers the keyboard.
   "event" is information the browser gives us about the key that was pressed. */
function flipKey(event) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();                        // stops the page from scrolling when Space is pressed
    flipCard();
  }
}

/* Does: shows a different card.
   For: Next and Previous. If the answer is showing, flip back first and change the
   text after 300 milliseconds, so the next answer is not seen while it turns. */
function changeStudyCard() {
  if (isFlipped) {
    isFlipped = false;
    document.getElementById('flashcard').classList.remove('flipped');
    setTimeout(showStudyCard, 300);                // setTimeout runs a function after a delay (in milliseconds)
  } else {
    showStudyCard();
  }
}

/* Does: moves to the next card. */
function nextCard() {
  studyIndex = studyIndex + 1;
  if (studyIndex >= studyCards.length) {
    studyIndex = 0;                                // after the last card, go back to the first
  }
  changeStudyCard();
}

/* Does: moves to the previous card. */
function previousCard() {
  studyIndex = studyIndex - 1;
  if (studyIndex < 0) {
    studyIndex = studyCards.length - 1;            // before the first card, go to the last
  }
  changeStudyCard();
}

/* Does: shuffles the study cards again and starts from the first.
   For: runs when "Shuffle" is clicked. */
function reshuffle() {
  const wasFlipped = isFlipped;                    // remember if the answer was showing
  startStudy();
  if (wasFlipped) {
    setTimeout(showStudyCard, 300);                // wait for the flip back, then show the new card
  } else {
    showStudyCard();
  }
}

/* ===== 6. TABS ===== */

/* Does: shows the Manage panel and hides the Study panel.
   For: runs when the "Manage cards" tab is clicked. */
function showManageMode() {
  document.getElementById('managePanel').hidden = false;
  document.getElementById('studyPanel').hidden = true;
  document.getElementById('manageTab').className = 'tab active';   // "active" makes the tab look selected
  document.getElementById('studyTab').className = 'tab';
}

/* Does: starts a fresh shuffled study session and shows the Study panel.
   For: runs when the "Study mode" tab is clicked. */
function showStudyMode() {
  startStudy();
  showStudyCard();
  document.getElementById('managePanel').hidden = true;
  document.getElementById('studyPanel').hidden = false;
  document.getElementById('manageTab').className = 'tab';
  document.getElementById('studyTab').className = 'tab active';
}

/* ===== 7. DRAWING THE SCREEN =====
   We build HTML as text and put it inside an element with innerHTML.
   These functions only DRAW. They never change the data. */

/* Does: redraws every part of the page from the current data.
   For: called after any change, so the screen always matches the data. */
function showEverything() {
  startStudy();
  showSubjects();
  showSubjectDropdown();
  showCards();
  showFormTitle();
  showStudyCard();
}

/* Does: builds the HTML text for ONE row of the subject list.
   For: used by showSubjects. name is the label, id is the subject's id (0 = All), count is the number of cards. */
function makeSubjectRow(name, id, count) {
  let css = 'subject-pick';
  if (id === selectedSubjectId) {
    css = 'subject-pick active';                   // highlight the chosen subject
  }
  let html = '<li>';
  // "+=" adds more text to the end. onclick="selectSubject(3)" calls our function with the id.
  html += '<button class="' + css + '" onclick="selectSubject(' + id + ')">' + escapeText(name) + ' (' + count + ')</button>';
  if (id !== 0) {                                  // "All subjects" cannot be deleted
    // title and aria-label give the ✕ button a name (for mouse hover and for screen readers)
    html += '<button class="subject-delete" title="Delete subject" aria-label="Delete subject ' + escapeText(name) + '" onclick="deleteSubject(' + id + ')">✕</button>';
  }
  html += '</li>';
  return html;
}

/* Does: draws the whole subject list in the sidebar.
   For: showing "All subjects" plus every subject with its card count. */
function showSubjects() {
  let html = makeSubjectRow('All subjects', 0, cards.length);
  for (let i = 0; i < subjects.length; i++) {
    html += makeSubjectRow(subjects[i].name, subjects[i].id, countCards(subjects[i].id));
  }
  document.getElementById('subjectList').innerHTML = html;   // put the finished HTML on the page
}

/* Does: fills the Subject dropdown inside the card form.
   For: choosing which subject a new card belongs to. */
function showSubjectDropdown() {
  const select = document.getElementById('cardSubject');
  const previous = Number(select.value);           // what was chosen before redrawing, so we can keep it
  let html = '';
  for (let i = 0; i < subjects.length; i++) {
    html += '<option value="' + subjects[i].id + '">' + escapeText(subjects[i].name) + '</option>';
  }
  select.innerHTML = html;

  // Pick the subject selected in the sidebar; if that is "All" (or a card is being edited), keep the previous choice
  let wanted = selectedSubjectId;
  if (wanted === 0 || editingCardId !== 0) {
    wanted = previous;
  }
  if (findById(subjects, wanted) !== null) {       // only choose it if that subject still exists
    select.value = wanted;
  }
}

/* Does: draws the cards (the ones that match the subject and search) in the Manage panel.
   For: seeing, editing and deleting your cards. */
function showCards() {
  const visible = getVisibleCards();
  let html = '';

  // If there is nothing to show, display a helpful message
  if (visible.length === 0) {
    if (cards.length === 0) {
      html = '<p class="empty">No cards yet. Add a subject, then write your first card.</p>';
    } else {
      html = '<p class="empty">No cards match your search.</p>';
    }
  }

  // Build one card box for each visible card
  for (let i = 0; i < visible.length; i++) {
    const card = visible[i];
    html += '<article class="card">';
    html += '<p class="card-subject">' + escapeText(getSubjectName(card.subjectId)) + '</p>';
    html += '<p class="card-question">' + escapeText(card.question) + '</p>';
    html += '<p class="card-answer">' + escapeText(card.answer) + '</p>';
    html += '<div class="card-actions">';
    html += '<button onclick="startEdit(' + card.id + ')">Edit</button>';
    html += '<button onclick="deleteCard(' + card.id + ')">Delete</button>';
    html += '</div>';
    html += '</article>';
  }
  document.getElementById('cardList').innerHTML = html;
}

/* Does: sets the form title and buttons for "Add" mode or "Edit" mode.
   For: so the user always knows whether they are creating or changing a card. */
function showFormTitle() {
  if (editingCardId === 0) {
    document.getElementById('formTitle').textContent = 'Add a card';
    document.getElementById('saveBtn').textContent = 'Save card';
    document.getElementById('cancelBtn').hidden = true;      // no need to cancel when adding
  } else {
    document.getElementById('formTitle').textContent = 'Edit card';
    document.getElementById('saveBtn').textContent = 'Update card';
    document.getElementById('cancelBtn').hidden = false;     // show Cancel while editing
  }
}

/* ===== 8. START: load the database, then draw the screen =====
   This runs once when the page opens. Everything above only defines functions. */
subjects = loadTable('subjects');                  // read the saved subjects (or an empty list the first time)
cards = loadTable('cards');                        // read the saved cards
document.getElementById('storageWarning').hidden = isStorageAvailable();   // show the warning only if saving is blocked
showEverything();                                  // draw the page