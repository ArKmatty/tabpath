// First click starts, second click stops (recorder.js toggles itself).
chrome.action.onClicked.addListener((tab) => {
  chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['recorder.js'] });
});
