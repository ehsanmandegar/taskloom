#!/usr/bin/env python3
import re
from pathlib import Path
from collections import Counter

def extract_persian_strings(file_path):
    """Extract all Persian text from a JavaScript file"""
    with open(file_path, 'r', encoding='utf-8') as f:
        content = f.read()
    
    # Pattern to find strings containing Persian characters
    persian_pattern = r'["\']([^"\']*[آ-ی]+[^"\']*)["\']'
    matches = re.findall(persian_pattern, content)
    
    # Pattern for JSX text content (between tags)
    jsx_pattern = r'>([^<>]*[آ-ی]+[^<>]*)<'
    jsx_matches = re.findall(jsx_pattern, content)
    
    return matches + jsx_matches

# Files to check
files = [
    'frontend/src/sdlc_dashboard.jsx',
    'frontend/src/dashboard.jsx',
    'frontend/src/main.jsx',
]

print("=" * 80)
print("PERSIAN STRINGS THAT NEED TRANSLATION")
print("=" * 80)

all_strings = []
for file_path in files:
    try:
        strings = extract_persian_strings(file_path)
        all_strings.extend(strings)
        print(f"\n{file_path}: {len(set(strings))} unique strings")
    except FileNotFoundError:
        print(f"\n{file_path}: File not found")
    except Exception as e:
        print(f"\n{file_path}: Error - {e}")

# Show most common
print("\n" + "=" * 80)
print("TOP 50 MOST COMMON PERSIAN STRINGS:")
print("=" * 80)
counter = Counter(s.strip() for s in all_strings if s.strip())
for i, (text, count) in enumerate(counter.most_common(50), 1):
    print(f"{i:2d}. [{count}x] {text[:70]}")

print(f"\n\nTotal unique Persian strings: {len(counter)}")
