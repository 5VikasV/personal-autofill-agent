console.log('[Personal Autofill Agent] Background Service Worker initialized.');

chrome.runtime.onInstalled.addListener(() => {
  console.log('[Personal Autofill Agent] Extension installed successfully.');
});
