const timeFmt = new Intl.DateTimeFormat('th-TH', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Bangkok',
});

const dateFmt = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Bangkok',
});

const dayKeyFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Bangkok',
});

export function formatTime(iso: string) {
  return `${timeFmt.format(new Date(iso))} น.`;
}

export function formatDateTime(iso: string) {
  return `${dateFmt.format(new Date(iso))} ${formatTime(iso)}`;
}

export function formatSmartDateTime(iso: string) {
  const d = new Date(iso);
  if (dayKeyFmt.format(d) === dayKeyFmt.format(new Date())) {
    return `วันนี้ ${formatTime(iso)}`;
  }
  return formatDateTime(iso);
}

export function formatToday() {
  return new Intl.DateTimeFormat('th-TH', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Bangkok',
  }).format(new Date());
}
