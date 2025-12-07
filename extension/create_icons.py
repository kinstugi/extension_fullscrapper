#!/usr/bin/env python3
"""
Simple script to create placeholder icons for the Chrome extension.
Requires PIL/Pillow: pip install Pillow
"""

try:
    from PIL import Image, ImageDraw, ImageFont
    
    def create_icon(size, filename):
        """Create a simple icon with 'TD' text"""
        img = Image.new('RGB', (size, size), color='#4CAF50')
        draw = ImageDraw.Draw(img)
        
        # Try to use a font
        try:
            font_size = int(size * 0.6)
            # Try different font paths
            font_paths = [
                '/System/Library/Fonts/Helvetica.ttc',
                '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
                'Arial'
            ]
            font = None
            for path in font_paths:
                try:
                    font = ImageFont.truetype(path, font_size)
                    break
                except:
                    continue
            if not font:
                font = ImageFont.load_default()
        except:
            font = ImageFont.load_default()
        
        # Draw text
        text = 'TD'
        bbox = draw.textbbox((0, 0), text, font=font)
        text_width = bbox[2] - bbox[0]
        text_height = bbox[3] - bbox[1]
        position = ((size - text_width) / 2, (size - text_height) / 2 - size * 0.05)
        
        draw.text(position, text, fill='white', font=font)
        img.save(filename)
        print(f'Created {filename}')
    
    # Create icons
    create_icon(16, 'icon16.png')
    create_icon(48, 'icon48.png')
    create_icon(128, 'icon128.png')
    print('All icons created successfully!')
    
except ImportError:
    print('PIL/Pillow not installed. Install it with: pip install Pillow')
    print('Or create icons manually using an image editor.')
except Exception as e:
    print(f'Error creating icons: {e}')

