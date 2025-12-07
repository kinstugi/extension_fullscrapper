// Background service worker for scraping
// This keeps running even when popup is closed

let scrapingState = {
    isScraping: false,
    cancelled: false,
    progress: 0,
    currentProduct: 0,
    totalProducts: 0,
    log: [],
    results: {},
    config: null
};

// Load state from storage on startup
chrome.runtime.onStartup.addListener(() => {
    loadState();
});

chrome.runtime.onInstalled.addListener(() => {
    loadState();
});

// Load state from storage
async function loadState() {
    try {
        const stored = await chrome.storage.local.get(['scrapingState']);
        if (stored.scrapingState) {
            scrapingState = { ...scrapingState, ...stored.scrapingState };
        }
    } catch (error) {
        console.error('Error loading state:', error);
    }
}

// Save state to storage
async function saveState() {
    try {
        await chrome.storage.local.set({ scrapingState });
    } catch (error) {
        console.error('Error saving state:', error);
    }
}

// Add log entry
function addLog(message, type = 'info') {
    const timestamp = new Date().toLocaleTimeString();
    scrapingState.log.push({
        timestamp,
        message,
        type
    });
    // Keep only last 100 log entries
    if (scrapingState.log.length > 100) {
        scrapingState.log.shift();
    }
    saveState();
    
    // Notify popup if it's open
    chrome.runtime.sendMessage({
        type: 'log',
        data: { timestamp, message, type }
    }).catch(() => {
        // Popup might be closed, ignore error
    });
}

// Sleep function
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Get cookies from macmap.org domain
async function getMacMapCookies() {
    try {
        const cookies = await chrome.cookies.getAll({ domain: 'macmap.org' });
        if (cookies.length === 0) {
            addLog('Warning: No cookies found for macmap.org. Make sure you have the site open and logged in.', 'info');
            return '';
        }
        
        // Build cookie string
        const cookieString = cookies.map(cookie => `${cookie.name}=${cookie.value}`).join('; ');
        return cookieString;
    } catch (error) {
        addLog(`Error getting cookies: ${error.message}`, 'error');
        return '';
    }
}

// Get current tab URL if macmap.org is open
async function getMacMapTabUrl() {
    try {
        const tabs = await chrome.tabs.query({ url: 'https://www.macmap.org/*' });
        if (tabs.length > 0 && tabs[0].url) {
            return tabs[0].url;
        }
        return 'https://www.macmap.org/';
    } catch (error) {
        return 'https://www.macmap.org/';
    }
}

// Build headers dynamically using browser cookies
async function buildApiHeaders() {
    const cookies = await getMacMapCookies();
    const referer = await getMacMapTabUrl();
    
    // Get User-Agent from navigator (service worker context)
    const userAgent = navigator.userAgent;
    
    // Extract sec-ch-ua from User-Agent or use defaults
    let secChUa = '"Chromium";v="142", "Google Chrome";v="142", "Not_A Brand";v="99"';
    let secChUaMobile = '?0';
    let secChUaPlatform = '"macOS"';
    
    // Try to extract from User-Agent
    if (userAgent.includes('Chrome')) {
        const chromeMatch = userAgent.match(/Chrome\/(\d+)/);
        if (chromeMatch) {
            const version = chromeMatch[1];
            secChUa = `"Chromium";v="${version}", "Google Chrome";v="${version}", "Not_A Brand";v="99"`;
        }
    }
    
    if (userAgent.includes('Mac')) {
        secChUaPlatform = '"macOS"';
    } else if (userAgent.includes('Windows')) {
        secChUaPlatform = '"Windows"';
    } else if (userAgent.includes('Linux')) {
        secChUaPlatform = '"Linux"';
    }
    
    const headers = {
        'Accept': 'application/json, text/javascript, */*; q=0.01',
        'Accept-Language': 'en-US,en;q=0.9',
        'Content-Type': 'application/json; charset=utf-8',
        'Referer': referer,
        'User-Agent': userAgent,
        'X-Requested-With': 'XMLHttpRequest',
        'sec-ch-ua': secChUa,
        'sec-ch-ua-mobile': secChUaMobile,
        'sec-ch-ua-platform': secChUaPlatform
    };
    
    // Add cookies if available
    if (cookies) {
        headers['Cookie'] = cookies;
    }
    
    return headers;
}

// Cache headers to avoid fetching cookies on every request
let cachedHeaders = null;
let headersCacheTime = 0;
const HEADERS_CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

// Cached headers for API requests (shared across batch)
let cachedApiHeaders = null;

async function getApiHeaders() {
    const now = Date.now();
    // Refresh headers if cache is expired or doesn't exist
    if (!cachedHeaders || (now - headersCacheTime) > HEADERS_CACHE_DURATION) {
        cachedHeaders = await buildApiHeaders();
        cachedApiHeaders = cachedHeaders; // Sync with API cache
        headersCacheTime = now;
    }
    return cachedHeaders;
}

// Check if macmap.org tab is open and has content script ready
async function isMacMapTabReady() {
    try {
        const tabs = await chrome.tabs.query({ url: 'https://www.macmap.org/*' });
        if (tabs.length === 0) return null;
        
        const tabId = tabs[0].id;
        
        // Try to ping the content script
        try {
            const response = await chrome.tabs.sendMessage(tabId, { type: 'ping' });
            if (response && response.ready) {
                return tabId;
            }
        } catch (error) {
            // Content script not ready, try to inject it
            try {
                await chrome.scripting.executeScript({
                    target: { tabId: tabId },
                    files: ['content.js']
                });
                // Wait a bit for script to initialize
                await new Promise(resolve => setTimeout(resolve, 200));
                
                // Verify it's ready
                try {
                    const response = await chrome.tabs.sendMessage(tabId, { type: 'ping' });
                    if (response && response.ready) {
                        return tabId;
                    }
                } catch (pingError) {
                    // Still not ready
                    return null;
                }
            } catch (injectError) {
                // Can't inject script
                return null;
            }
        }
        
        return null;
    } catch (error) {
        return null;
    }
}

// Make API request - tries content script first, falls back to background
async function makeApiRequest(url, headers) {
    // Try to use content script if macmap.org is open
    const tabId = await isMacMapTabReady();
    
    if (tabId) {
        try {
            // Use content script (requests will appear in Network tab)
            const response = await chrome.tabs.sendMessage(tabId, {
                type: 'makeApiRequest',
                url: url,
                headers: headers
            });
            
            if (response && response.success) {
                return response.data;
            } else {
                throw new Error(response?.error || 'Content script request failed');
            }
        } catch (error) {
            // Fall back to background fetch if content script fails
            console.log('Content script request failed, using background fetch:', error);
        }
    }
    
    // Fallback: make request from background (won't appear in Network tab)
    const response = await fetch(url, {
        method: 'GET',
        headers: headers
    });
    
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
}

// API functions - use cached headers for better performance
async function getCustomDuties(reporter, partner, product) {
    const url = `https://www.macmap.org/api/results/customduties?reporter=${reporter}&partner=${partner}&product=${product}`;
    try {
        const headers = cachedApiHeaders || await getApiHeaders();
        return await makeApiRequest(url, headers);
    } catch (error) {
        return { error: error.message };
    }
}

async function getNtmMeasures(reporter, partner, product) {
    const url = `https://www.macmap.org/api/results/ntm-measures?reporter=${reporter}&partner=${partner}&product=${product}`;
    try {
        const headers = cachedApiHeaders || await getApiHeaders();
        return await makeApiRequest(url, headers);
    } catch (error) {
        return { error: error.message };
    }
}

async function getTradeRemedy(reporter, partner, product) {
    const url = `https://www.macmap.org/api/results/traderemedy?reporter=${reporter}&partner=${partner}&product=${product}`;
    try {
        const headers = cachedApiHeaders || await getApiHeaders();
        return await makeApiRequest(url, headers);
    } catch (error) {
        return { error: error.message };
    }
}

async function getTaxReport(reporter, partner, product) {
    const url = `https://www.macmap.org/api/results/taxes?reporter=${reporter}&partner=${partner}&product=${product}`;
    try {
        const headers = cachedApiHeaders || await getApiHeaders();
        return await makeApiRequest(url, headers);
    } catch (error) {
        return { error: error.message };
    }
}

// Fetch all data for a product - all API calls in parallel
async function fetchAllDataForProduct(reporterCode, partnerCode, productCode) {
    const combinedData = {};
    
    try {
        // Get headers once for all requests in this batch
        if (!cachedApiHeaders) {
            cachedApiHeaders = await getApiHeaders();
        }
        
        // Make all 4 API calls in parallel
        const [customDuties, ntmMeasures, tradeRemedy, taxReport] = await Promise.all([
            getCustomDuties(reporterCode, partnerCode, productCode),
            getNtmMeasures(reporterCode, partnerCode, productCode),
            getTradeRemedy(reporterCode, partnerCode, productCode),
            getTaxReport(reporterCode, partnerCode, productCode)
        ]);
        
        combinedData.custom_duties = customDuties;
        combinedData.ntm_measures = ntmMeasures;
        combinedData.trade_remedy = tradeRemedy;
        combinedData.tax_report = taxReport;
        
    } catch (error) {
        addLog(`  Error fetching data for product ${productCode}: ${error.message}`, 'error');
        combinedData.error = error.message;
    }
    
    return combinedData;
}

// Parse CSV text
function parseCSV(csvText) {
    const lines = csvText.split('\n');
    if (lines.length === 0) return [];
    
    const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
    const productCodeIndex = headers.findIndex(h => h === 'productcode');
    
    if (productCodeIndex === -1) {
        throw new Error('ProductCode column not found in CSV');
    }
    
    const productCodes = new Set();
    for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        
        const values = parseCSVLine(line);
        if (values[productCodeIndex]) {
            productCodes.add(values[productCodeIndex].trim());
        }
    }
    
    return Array.from(productCodes).sort();
}

// Parse CSV line handling quoted values
function parseCSVLine(line) {
    const values = [];
    let current = '';
    let inQuotes = false;
    
    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        
        if (char === '"') {
            inQuotes = !inQuotes;
        } else if (char === ',' && !inQuotes) {
            values.push(current);
            current = '';
        } else {
            current += char;
        }
    }
    values.push(current);
    
    return values;
}

// Start scraping process
async function startScraping(config) {
    if (scrapingState.isScraping) {
        addLog('Scraping already in progress', 'error');
        return;
    }
    
    // Verify cookies are available
    const cookies = await getMacMapCookies();
    if (!cookies) {
        addLog('Warning: No cookies found. Please open https://www.macmap.org/ in a tab and ensure you are logged in.', 'info');
    } else {
        addLog(`Using browser cookies (${cookies.split(';').length} cookies found)`, 'success');
    }
    
    scrapingState.isScraping = true;
    scrapingState.cancelled = false;
    scrapingState.progress = 0;
    scrapingState.currentProduct = 0;
    scrapingState.results = {};
    scrapingState.log = [];
    scrapingState.config = config;
    
    // Clear cached headers to get fresh ones
    cachedApiHeaders = null;
    
    saveState();
    
    try {
        addLog('Reading CSV file...', 'info');
        const productCodes = parseCSV(config.csvText);
        scrapingState.totalProducts = productCodes.length;
        addLog(`Found ${productCodes.length} unique product codes`, 'success');
        
        if (productCodes.length === 0) {
            addLog('No product codes found in CSV file', 'error');
            scrapingState.isScraping = false;
            saveState();
            return;
        }
        
        // Process products in batches of 3 concurrently
        const CONCURRENT_BATCH_SIZE = 3;
        
        for (let i = 0; i < productCodes.length; i += CONCURRENT_BATCH_SIZE) {
            if (scrapingState.cancelled) {
                addLog('Scraping cancelled by user', 'error');
                break;
            }
            
            // Get batch of products to process
            const batch = productCodes.slice(i, i + CONCURRENT_BATCH_SIZE);
            const batchNumber = Math.floor(i / CONCURRENT_BATCH_SIZE) + 1;
            const totalBatches = Math.ceil(productCodes.length / CONCURRENT_BATCH_SIZE);
            
            addLog(`[Batch ${batchNumber}/${totalBatches}] Processing ${batch.length} products concurrently: ${batch.join(', ')}`, 'info');
            
            // Process batch concurrently
            const batchPromises = batch.map(async (productCode) => {
                if (scrapingState.cancelled) return null;
                
                addLog(`  Starting product: ${productCode}`, 'info');
                const productData = await fetchAllDataForProduct(
                    config.reporterCode,
                    config.partnerCode,
                    productCode
                );
                
                return { productCode, productData };
            });
            
            // Wait for all products in batch to complete
            const batchResults = await Promise.all(batchPromises);
            
            // Store results
            for (const result of batchResults) {
                if (result && result.productData) {
                    scrapingState.results[result.productCode] = result.productData;
                }
            }
            
            // Update progress
            scrapingState.currentProduct = Math.min(i + batch.length, productCodes.length);
            scrapingState.progress = (scrapingState.currentProduct / productCodes.length) * 100;
            
            saveState();
            
            // Notify popup of progress update
            chrome.runtime.sendMessage({
                type: 'progress',
                data: {
                    progress: scrapingState.progress,
                    currentProduct: scrapingState.currentProduct,
                    totalProducts: scrapingState.totalProducts,
                    productCode: `Batch ${batchNumber}/${totalBatches}`
                }
            }).catch(() => {
                // Popup might be closed, ignore error
            });
            
            addLog(`  ✓ Batch ${batchNumber} completed (${scrapingState.currentProduct}/${productCodes.length} total)`, 'success');
        }
        
        if (!scrapingState.cancelled) {
            addLog(`Successfully processed ${Object.keys(scrapingState.results).length} products`, 'success');
            
            // Automatically download the results
            await downloadResults(scrapingState.results, config.reporterName, config.partnerName);
            
            chrome.runtime.sendMessage({
                type: 'complete',
                data: {
                    results: scrapingState.results,
                    reporterName: config.reporterName,
                    partnerName: config.partnerName
                }
            }).catch(() => {
                // Popup might be closed, ignore error
            });
        }
        
    } catch (error) {
        addLog(`Error during scraping: ${error.message}`, 'error');
    } finally {
        scrapingState.isScraping = false;
        saveState();
    }
}

// Cancel scraping
function cancelScraping() {
    scrapingState.cancelled = true;
    saveState();
    addLog('Cancellation requested', 'info');
}

// Download results automatically
async function downloadResults(results, reporterName, partnerName) {
    const filename = `${reporterName.toLowerCase().replace(/\s+/g, '-')}-${partnerName.toLowerCase().replace(/\s+/g, '-')}.json`;
    const jsonString = JSON.stringify(results, null, 2);
    
    // Create a data URL instead of blob URL (works in service worker)
    const dataUrl = 'data:application/json;charset=utf-8,' + encodeURIComponent(jsonString);
    
    return new Promise((resolve) => {
        chrome.downloads.download({
            url: dataUrl,
            filename: filename,
            saveAs: false  // Auto-download without prompt
        }, (downloadId) => {
            if (chrome.runtime.lastError) {
                addLog(`Download error: ${chrome.runtime.lastError.message}`, 'error');
                resolve(false);
            } else {
                addLog(`Results automatically downloaded: ${filename}`, 'success');
                resolve(true);
            }
        });
    });
}

// Handle messages from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'startScraping') {
        startScraping(message.config);
        sendResponse({ success: true });
    } else if (message.type === 'cancelScraping') {
        cancelScraping();
        sendResponse({ success: true });
    } else if (message.type === 'getState') {
        sendResponse({ state: scrapingState });
    } else if (message.type === 'downloadResults') {
        const { results, reporterName, partnerName } = message;
        const filename = `${reporterName.toLowerCase().replace(/\s+/g, '-')}-${partnerName.toLowerCase().replace(/\s+/g, '-')}.json`;
        const jsonString = JSON.stringify(results, null, 2);
        
        // Create a data URL instead of blob URL (works in service worker)
        const dataUrl = 'data:application/json;charset=utf-8,' + encodeURIComponent(jsonString);
        
        chrome.downloads.download({
            url: dataUrl,
            filename: filename,
            saveAs: true
        }, (downloadId) => {
            if (chrome.runtime.lastError) {
                addLog(`Download error: ${chrome.runtime.lastError.message}`, 'error');
                sendResponse({ success: false, error: chrome.runtime.lastError.message });
            } else {
                addLog(`Download started: ${filename}`, 'success');
                sendResponse({ success: true });
            }
        });
        return true; // Keep channel open for async response
    }
    
    return true;
});

