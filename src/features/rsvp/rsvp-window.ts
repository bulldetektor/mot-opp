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
