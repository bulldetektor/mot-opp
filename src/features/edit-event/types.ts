import type { RichTextNode } from '#shared/rich-text/render.ts';

export type EventStatus = 'draft' | 'published' | 'cancelled';

/** A meeting as the admin area sees it (drafts included). */
export type AdminEvent = {
	id: string;
	slug: string;
	title: string;
	startsAt: string;
	endsAt: string;
	status: EventStatus;
	isHistorical: boolean;
	attendeeCount: number | null;
	publishedAt: string | null;
	venueName: string;
	venueAddress: string;
	venuePostalCode: string;
	venueCity: string;
	directions: string;
	mapUrl: string | null;
	description: RichTextNode;
	coverPath: string | null;
	coverAlt: string;
};

/** An admin meeting with the count to show in the overview. */
export type AdminEventListItem = AdminEvent & { countLabel: string | null };
