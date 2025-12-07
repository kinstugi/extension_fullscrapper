# Chrome Extension Installation Guide

## Quick Start

1. **Create Icons** (Required):
   - Option A: Run `python create_icons.py` (requires Pillow: `pip install Pillow`)
   - Option B: Create 16x16, 48x48, and 128x128 PNG files named `icon16.png`, `icon48.png`, `icon128.png`
   - Option C: See `ICONS.md` for more options

2. **Load Extension in Chrome**:
   - Open Chrome and go to `chrome://extensions/`
   - Enable "Developer mode" (toggle in top right)
   - Click "Load unpacked"
   - Select the `extension` folder
   - The extension should appear in your extensions list

3. **Use the Extension**:
   - Click the extension icon in Chrome toolbar
   - Select Reporter region and country
   - Upload the reporter CSV file
   - Select Partner region and country
   - Click "Start Scraping"
   - Wait for completion and download the JSON file

## File Structure

```
extension/
├── manifest.json          # Extension configuration
├── popup.html             # Extension UI
├── popup.js              # Main logic (converted from Python)
├── styles.css            # UI styling
├── countries.json        # Country data
├── create_icons.py       # Icon generator script
├── create_icons.html     # Alternative icon generator
├── README.md             # Documentation
├── INSTALLATION.md       # This file
└── ICONS.md              # Icon creation guide
```

## Features

✅ Interactive UI for country selection
✅ CSV file upload and parsing
✅ Real-time progress tracking
✅ API rate limiting (500ms delays)
✅ Error handling
✅ JSON file download
✅ Cancel functionality

## Differences from Python Script

- **CSV Upload**: Users must upload CSV files (can't access local files directly)
- **Browser-based**: Runs entirely in Chrome browser
- **No file system access**: Results downloaded via Chrome downloads API
- **Same API calls**: Uses same MacMap API endpoints
- **Same output format**: Generates identical JSON structure

## Troubleshooting

- **Icons missing**: Create placeholder PNG files or run `create_icons.py`
- **Countries not loading**: Ensure `countries.json` is in the extension folder
- **API errors**: Check internet connection and API endpoint availability
- **CSV parsing errors**: Ensure CSV has a `ProductCode` column

## Notes

- The extension requires internet connection for API calls
- Large CSV files may take significant time to process
- Rate limiting prevents API overload
- All data is processed locally in the browser

