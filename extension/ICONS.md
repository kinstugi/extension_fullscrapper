# Extension Icons

The extension requires three icon files:
- `icon16.png` (16x16 pixels)
- `icon48.png` (48x48 pixels)  
- `icon128.png` (128x128 pixels)

## Option 1: Generate with Python script
```bash
pip install Pillow
python create_icons.py
```

## Option 2: Create manually
Create simple green square icons with "TD" text using any image editor:
- Background color: #4CAF50 (green)
- Text color: White
- Text: "TD"

## Option 3: Use online generator
Use a service like https://www.favicon-generator.org/ to create icons.

## Temporary Solution
If you just want to test the extension, you can create simple 1x1 pixel PNG files with any name - Chrome will use a default icon if the files are missing.

