export const LISTENING_TZ = 'Asia/Kathmandu';

/** `YYYY-MM-DD` in Asia/Kathmandu for a play timestamp. */
export function listeningDayKey(ms) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: LISTENING_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ms);
}

export function entryStorageKey(trackId, day) {
  return `${trackId}|${day}`;
}

export function hasArtworkUrl(imageUrl) {
  return typeof imageUrl === 'string' && imageUrl.trim().length > 0;
}