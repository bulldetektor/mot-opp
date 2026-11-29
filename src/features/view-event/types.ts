export type EventDetails = {
	id: string;
	slug: string;
	title: string;
	startsAt: string;
	endsAt: string;
	venueName: string;
	venueAddress: string;
	mapUrl: string | null;
	cancelled: boolean;
	attendeeCount: number | null;
	forumSlug: string;
	forumName: string;
	/** Rendered through the rich-text whitelist; safe to insert as HTML. */
	descriptionHtml: string;
	descriptionText: string;
};
