export function formatTime(date, lang = 'en') {
  const pad = (value, length = 2) => String(value).padStart(length, '0');
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  
  // Format date based on language
  let dateStr;
  if (lang === 'fa') {
    // Persian date format using Intl.DateTimeFormat
    dateStr = new Intl.DateTimeFormat('fa-IR-u-nu-latn', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(date);
  } else {
    // English date format
    dateStr = new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(date);
  }
  
  return `${dateStr} ${time}`;
}
