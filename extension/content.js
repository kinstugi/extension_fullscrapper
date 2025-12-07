// Content script that runs on macmap.org pages
// Makes requests from page context so they appear in Network tab

// Listen for messages from background script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'ping') {
        // Respond to ping to confirm content script is ready
        sendResponse({ ready: true });
        return true;
    }
    
    if (message.type === 'makeApiRequest') {
        makeApiRequest(message.url, message.headers)
            .then(result => sendResponse({ success: true, data: result }))
            .catch(error => sendResponse({ success: false, error: error.message }));
        return true; // Keep channel open for async response
    }
    
    return false;
});

// Make API request from page context (will appear in Network tab)
async function makeApiRequest(url, headers) {
    try {
        const response = await fetch(url, {
            method: 'GET',
            headers: headers,
            credentials: 'include' // Include cookies automatically
        });
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        return await response.json();
    } catch (error) {
        throw error;
    }
}

