export type NavIconName =
	'review' | 'analyse' | 'puzzles' | 'play' | 'learn' | 'insights' | 'settings';

export type NavItem = { href: string; label: string; icon: NavIconName; ready: boolean };

/**
 * The full navigation from the plan. An item appears only once its page is built (ready: true),
 * so the menu never links to a page that does not exist.
 */
const ALL: NavItem[] = [
	{ href: '/review', label: 'Review', icon: 'review', ready: true },
	{ href: '/analyse', label: 'Analyse', icon: 'analyse', ready: true },
	{ href: '/puzzles', label: 'Puzzles', icon: 'puzzles', ready: true },
	{ href: '/play', label: 'Play', icon: 'play', ready: true },
	{ href: '/learn', label: 'Learn', icon: 'learn', ready: true },
	{ href: '/insights', label: 'Insights', icon: 'insights', ready: true }
];

export const NAV = ALL.filter((i) => i.ready);

/**
 * The phone bar shows up to four main pages plus More. With two or more pages it replaces the
 * header links on phones, because the header has no room for them beside the logo and switches.
 */
export const PHONE_BAR_MIN = 2;

/** AirChess's own source code. The GPL asks that everyone who gets the site can get its source. */
export const SOURCE_URL = 'https://github.com/Two5One1/airchess';

export const FOOTER_LINKS = [
	{ href: '/about', label: 'About' },
	{ href: '/privacy', label: 'Privacy' },
	{ href: '/credits', label: 'Credits' },
	{ href: '/settings', label: 'Settings' },
	{ href: SOURCE_URL, label: 'Source code' }
];
