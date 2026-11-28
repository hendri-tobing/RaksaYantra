const CONTEXT_MENU_ID = 'raksayantra-sanitize-selection';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: CONTEXT_MENU_ID,
    title: 'Sanitize & Analyze with Raksayantra Airlock',
    contexts: ['selection']
  });

  if (chrome.sidePanel?.setPanelBehavior) {
    void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  }
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === CONTEXT_MENU_ID && info.selectionText) {
    void chrome.storage.local.set({
      raksayantraPendingSelection: {
        text: info.selectionText,
        pageUrl: tab?.url || '',
        capturedAt: new Date().toISOString()
      }
    });

    if (tab?.id && chrome.sidePanel?.open) {
      void chrome.sidePanel.open({ tabId: tab.id });
    }
  }
});
