const fs = require('fs');
const code = fs.readFileSync('src/sdlc_dashboard.jsx', 'utf8');

// Find Persian text that is not inside t('...') or t("...")
const lines = code.split('\n');
const hardcoded = [];

lines.forEach((line, i) => {
  // Skip if line is in a t() call
  if(/t\(['"][^'"]*[آابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی]/.test(line)) return;
  
  // Find Persian text in JSX
  const persianInJSX = line.match(/>[^<{]*[آابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی][^<{]*/g);
  if(persianInJSX) {
    persianInJSX.forEach(m => {
      const text = m.substring(1).trim();
      if(text.length > 1 && !text.startsWith('//')) hardcoded.push({line: i+1, text});
    });
  }
});

console.log(`Found ${hardcoded.length} hardcoded Persian texts in sdlc_dashboard.jsx:`);
hardcoded.slice(0, 40).forEach(h => console.log(`Line ${h.line}: ${h.text.substring(0, 70)}`));
