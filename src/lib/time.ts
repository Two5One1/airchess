/** "just now", "5 minutes ago", "3 hours ago", or a date for anything older than a day. */
export function timeAgo(t: number, now = Date.now()): string {
	const s = Math.max(0, Math.round((now - t) / 1000));
	if (s < 45) return 'just now';
	const m = Math.round(s / 60);
	if (m < 60) return `${m} ${m === 1 ? 'minute' : 'minutes'} ago`;
	const h = Math.round(m / 60);
	if (h < 24) return `${h} ${h === 1 ? 'hour' : 'hours'} ago`;
	return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
