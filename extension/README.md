# Trade Data Scraper Chrome Extension

A Chrome extension to scrape trade data from MacMap API for ASEAN and EU countries.

## Installation

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" (toggle in the top right)
3. Click "Load unpacked"
4. Select the `extension` folder
5. The extension should now appear in your extensions list

## Usage

1. **Open MacMap.org**: For best results, open https://www.macmap.org/ in a browser tab (the extension will use your browser's cookies and session)
2. Click the extension icon in your Chrome toolbar
3. Select the **Reporter** region (ASEAN or EU) and country
4. Upload the reporter country's CSV file (must contain a `ProductCode` column)
5. Select the **Partner** region and country
6. Click "Start Scraping"
7. Wait for the scraping to complete (progress will be shown)
8. Results are automatically downloaded when complete

## Output Format

The extension generates a JSON file named `{reporter}-{partner}.json` with the following structure:

```json
{
  "8462909000": {
    "custom_duties": {...},
    "ntm_measures": {...},
    "trade_remedy": {...},
    "tax_report": {...}
  },
  "8473301000": {
    ...
  }
}
```

## Features

- Interactive UI for selecting reporter and partner countries
- CSV file upload and parsing
- Progress tracking with real-time logs
- **Background processing** - Scraping continues even when popup is closed
- Automatic API rate limiting
- Error handling and recovery
- Download results as JSON file
- State persistence - Resume viewing progress when reopening popup

## Requirements

- Chrome browser (Manifest V3 compatible)
- Internet connection (for API calls)
- CSV files with `ProductCode` column

## Notes

- The extension makes API calls to `https://www.macmap.org/api/results/*`
- Rate limiting is implemented with 500ms delays between requests
- Large CSV files may take significant time to process
- You can cancel scraping at any time using the "Cancel" button

