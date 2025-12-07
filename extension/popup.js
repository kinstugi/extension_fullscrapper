// Country data
let countriesData = [];
let isScraping = false;
let scrapingCancelled = false;
let resultsData = {};
let progressUpdateInterval = null;

// Country lists
const ASEAN_COUNTRIES = ['Malaysia', 'Thailand', 'Singapore', 'Viet Nam'];
const EU_COUNTRIES = ['Germany', 'France', 'Italy', 'Netherlands'];

// DOM elements
const reporterRegionSelect = document.getElementById('reporterRegion');
const reporterCountrySelect = document.getElementById('reporterCountry');
const reporterCsvInput = document.getElementById('reporterCsv');
const partnerRegionSelect = document.getElementById('partnerRegion');
const partnerCountrySelect = document.getElementById('partnerCountry');
const startScrapingBtn = document.getElementById('startScraping');
const cancelScrapingBtn = document.getElementById('cancelScraping');
const progressSection = document.getElementById('progressSection');
const progressFill = document.getElementById('progressFill');
const progressText = document.getElementById('progressText');
const logContainer = document.getElementById('logContainer');
const resultsSection = document.getElementById('resultsSection');
const resultsText = document.getElementById('resultsText');
const downloadResultsBtn = document.getElementById('downloadResults');

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    await loadCountries();
    setupEventListeners();
    checkScrapingStatus();
    
    // Listen for messages from background script
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        if (message.type === 'log') {
            addLog(message.data.message, message.data.type);
        } else if (message.type === 'progress') {
            updateProgress(message.data.progress, 
                `Processing product ${message.data.currentProduct} of ${message.data.totalProducts}: ${message.data.productCode}`);
        } else if (message.type === 'complete') {
            resultsData = message.data.results;
            showResults(message.data.reporterName, message.data.partnerName);
            isScraping = false;
            startScrapingBtn.disabled = false;
            cancelScrapingBtn.disabled = true;
            if (progressUpdateInterval) {
                clearInterval(progressUpdateInterval);
                progressUpdateInterval = null;
            }
            // Note: Download is handled automatically by background script
            addLog('Scraping complete! Results have been automatically downloaded.', 'success');
        }
    });
});

// Load countries data
async function loadCountries() {
    try {
        const response = await fetch(chrome.runtime.getURL('countries.json'));
        countriesData = await response.json();
        addLog('Countries data loaded successfully', 'success');
    } catch (error) {
        addLog(`Error loading countries: ${error.message}`, 'error');
    }
}

// Setup event listeners
function setupEventListeners() {
    reporterRegionSelect.addEventListener('change', () => {
        updateCountrySelect(reporterRegionSelect.value, reporterCountrySelect);
        updateStartButton();
    });

    reporterCountrySelect.addEventListener('change', () => {
        reporterCsvInput.disabled = !reporterCountrySelect.value;
        updateStartButton();
    });

    partnerRegionSelect.addEventListener('change', () => {
        updateCountrySelect(partnerRegionSelect.value, partnerCountrySelect);
        updateStartButton();
    });

    partnerCountrySelect.addEventListener('change', () => {
        updateStartButton();
    });

    reporterCsvInput.addEventListener('change', () => {
        updateStartButton();
    });

    startScrapingBtn.addEventListener('click', startScraping);
    cancelScrapingBtn.addEventListener('click', cancelScraping);
    downloadResultsBtn.addEventListener('click', downloadResults);
}

// Update country select dropdown
function updateCountrySelect(region, selectElement) {
    selectElement.innerHTML = '<option value="">-- Select Country --</option>';
    
    if (!region) {
        selectElement.disabled = true;
        return;
    }

    selectElement.disabled = false;
    const countries = region === 'ASEAN' ? ASEAN_COUNTRIES : EU_COUNTRIES;
    
    countries.forEach((country, index) => {
        const option = document.createElement('option');
        option.value = country;
        option.textContent = country;
        selectElement.appendChild(option);
    });
}

// Update start button state
function updateStartButton() {
    const canStart = 
        reporterRegionSelect.value &&
        reporterCountrySelect.value &&
        reporterCsvInput.files.length > 0 &&
        partnerRegionSelect.value &&
        partnerCountrySelect.value;
    
    startScrapingBtn.disabled = !canStart || isScraping;
}

// Get country code
function getCountryCode(countryName) {
    const country = countriesData.find(c => 
        c.Name.toLowerCase() === countryName.toLowerCase()
    );
    return country ? country.Code : null;
}

// Note: CSV parsing and API calls are now handled by background.js

// Check if scraping is already in progress
async function checkScrapingStatus() {
    try {
        const response = await chrome.runtime.sendMessage({ type: 'getState' });
        if (response && response.state) {
            const state = response.state;
            if (state.isScraping) {
                // Restore scraping state
                isScraping = true;
                startScrapingBtn.disabled = true;
                cancelScrapingBtn.disabled = false;
                progressSection.classList.remove('hidden');
                resultsSection.classList.add('hidden');
                
                // Restore logs
                logContainer.innerHTML = '';
                state.log.forEach(log => {
                    addLog(log.message, log.type);
                });
                
                // Restore progress
                if (state.totalProducts > 0) {
                    updateProgress(state.progress, 
                        `Processing product ${state.currentProduct} of ${state.totalProducts}`);
                }
                
                // Start polling for updates
                startProgressPolling();
            } else if (Object.keys(state.results).length > 0) {
                // Show completed results
                resultsData = state.results;
                if (state.config) {
                    showResults(state.config.reporterName, state.config.partnerName);
                }
            }
        }
    } catch (error) {
        console.error('Error checking scraping status:', error);
    }
}

// Start polling for progress updates
function startProgressPolling() {
    if (progressUpdateInterval) {
        clearInterval(progressUpdateInterval);
    }
    
    progressUpdateInterval = setInterval(async () => {
        try {
            const response = await chrome.runtime.sendMessage({ type: 'getState' });
            if (response && response.state) {
                const state = response.state;
                
                if (!state.isScraping && progressUpdateInterval) {
                    clearInterval(progressUpdateInterval);
                    progressUpdateInterval = null;
                    
                    if (Object.keys(state.results).length > 0) {
                        resultsData = state.results;
                        if (state.config) {
                            showResults(state.config.reporterName, state.config.partnerName);
                        }
                    }
                    
                    isScraping = false;
                    startScrapingBtn.disabled = false;
                    cancelScrapingBtn.disabled = true;
                } else if (state.isScraping) {
                    // Update progress
                    if (state.totalProducts > 0) {
                        updateProgress(state.progress, 
                            `Processing product ${state.currentProduct} of ${state.totalProducts}`);
                    }
                    
                    // Update logs (only add new ones)
                    const currentLogCount = logContainer.children.length;
                    if (state.log.length > currentLogCount) {
                        state.log.slice(currentLogCount).forEach(log => {
                            addLog(log.message, log.type);
                        });
                    }
                }
            }
        } catch (error) {
            console.error('Error polling progress:', error);
        }
    }, 1000); // Poll every second
}

// Start scraping
async function startScraping() {
    if (isScraping) return;
    
    // Get selected values
    const reporterName = reporterCountrySelect.value;
    const reporterCode = getCountryCode(reporterName);
    const partnerName = partnerCountrySelect.value;
    const partnerCode = getCountryCode(partnerName);
    const csvFile = reporterCsvInput.files[0];
    
    if (!reporterCode || !partnerCode || !csvFile) {
        addLog('Missing required information', 'error');
        return;
    }
    
    // Read CSV file
    let csvText;
    try {
        csvText = await readFileAsText(csvFile);
    } catch (error) {
        addLog(`Error reading CSV file: ${error.message}`, 'error');
        return;
    }
    
    // Update UI
    isScraping = true;
    startScrapingBtn.disabled = true;
    cancelScrapingBtn.disabled = false;
    progressSection.classList.remove('hidden');
    resultsSection.classList.add('hidden');
    logContainer.innerHTML = '';
    resultsData = {};
    
    // Send scraping request to background script
    try {
        await chrome.runtime.sendMessage({
            type: 'startScraping',
            config: {
                reporterName,
                reporterCode,
                partnerName,
                partnerCode,
                csvText
            }
        });
        
        // Start polling for updates
        startProgressPolling();
        
    } catch (error) {
        addLog(`Error starting scraping: ${error.message}`, 'error');
        isScraping = false;
        startScrapingBtn.disabled = false;
        cancelScrapingBtn.disabled = true;
    }
}

// Read file as text
function readFileAsText(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = () => reject(new Error('Error reading file'));
        reader.readAsText(file);
    });
}

// Cancel scraping
async function cancelScraping() {
    try {
        await chrome.runtime.sendMessage({ type: 'cancelScraping' });
        scrapingCancelled = true;
        cancelScrapingBtn.disabled = true;
        addLog('Cancellation requested', 'info');
    } catch (error) {
        addLog(`Error cancelling scraping: ${error.message}`, 'error');
    }
}

// Update progress
function updateProgress(percentage, text) {
    progressFill.style.width = `${percentage}%`;
    progressFill.textContent = `${Math.round(percentage)}%`;
    progressText.textContent = text;
}

// Add log entry
function addLog(message, type = 'info') {
    const logEntry = document.createElement('div');
    logEntry.className = `log-entry ${type}`;
    logEntry.textContent = `[${new Date().toLocaleTimeString()}] ${message}`;
    logContainer.appendChild(logEntry);
    logContainer.scrollTop = logContainer.scrollHeight;
}

// Show results
function showResults(reporterName, partnerName) {
    resultsSection.classList.remove('hidden');
    resultsText.textContent = `Successfully scraped data for ${Object.keys(resultsData).length} products. Results have been automatically downloaded to your Downloads folder.`;
}

// Download results
async function downloadResults() {
    const reporterName = reporterCountrySelect.value || 'reporter';
    const partnerName = partnerCountrySelect.value || 'partner';
    
    try {
        const response = await chrome.runtime.sendMessage({
            type: 'downloadResults',
            results: resultsData,
            reporterName: reporterName,
            partnerName: partnerName
        });
        
        if (response && response.success) {
            addLog(`Download started`, 'success');
        } else if (response && response.error) {
            addLog(`Download error: ${response.error}`, 'error');
        }
    } catch (error) {
        addLog(`Download error: ${error.message}`, 'error');
    }
}

