export function when(d: string | Date) {
  const date = new Date(d);
  return date.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export function duration(seconds: number) {
  if (!seconds) return 'Under a minute';
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

export const STATUS_LABEL: Record<string, string> = { CREATED: 'Not started', ACTIVE: 'Live', PAUSED: 'Paused', ENDED: 'Ended', FAILED: 'Stopped' };
export const DOC_STATUS: Record<string, [string, string]> = {
  PROCESSING: ['Reading', 'tag-marigold'], READY: ['Ready', 'tag-leaf'], FAILED: ['Could not read', 'tag-madder'], UPLOADED: ['Waiting', 'tag-plain'],
};
