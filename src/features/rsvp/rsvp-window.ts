/** Whether RSVP is open and the attendee names are shown. Published is implied. */
export function rsvpWindow(
	e: { cancelled: boolean; historical: boolean; startsAt: string; endsAt: string },
	now: Date
): { open: boolean; namesVisible: boolean } {
	if (e.cancelled || e.historical) return { open: false, namesVisible: false };
	return {
		open: now < new Date(e.startsAt),
		namesVisible: now < new Date(e.endsAt)
	};
}

/**
 * What a going user is told about their own sign-up: past tense once the meeting has
 * ended or is cancelled (names are no longer shown then either).
 */
export function ownRsvpLabel(window: { open: boolean; namesVisible: boolean }): string {
	return window.namesVisible ? 'Du er påmeldt' : 'Du var påmeldt';
}
