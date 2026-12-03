// Dates are shown in Philippine Standard Time (UTC+8).
export const fmt = (ts) => (ts?.toDate ? ts.toDate().toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' }) : '');
export const millis = (ts) => ts?.toMillis?.() ?? 0;
