export type EventDetails = {
	id: string;
	slug: string;
	title: string;
	startsAt: string;
	endsAt: string;
	venueName: string;
	venueAddress: string;
	venuePostalCode: string;
	venueCity: string;
	/** Plain multi-line text; render as text, never as HTML. */
	directions: string;
	mapUrl: string | null;
	cancelled: boolean;
	historical: boolean;
	countLabel: string | null;
	cover: { url: string; alt: string } | null;
	sequence: number;
	updatedAt: string;
	forumSlug: string;
	forumName: string;
	/** Rendered through the rich-text whitelist; safe to insert as HTML. */
	descriptionHtml: string;
	descriptionText: string;
};
