import type { RichTextNode } from '#shared/rich-text/render.ts';

export type EventFormMode = 'event' | 'past';

export type EventInput = {
	title: string;
	startsAt: string;
	endsAt: string;
	venueName: string;
	venueAddress: string;
	venuePostalCode: string;
	venueCity: string;
	directions: string;
	mapUrl: string | null;
	description: RichTextNode;
	coverAlt: string;
	removeCover: boolean;
	attendeeCount: number | null;
};

export type EventFormErrors = Partial<
	Record<
		| 'title'
		| 'date'
		| 'startTime'
		| 'duration'
		| 'venuePostalCode'
		| 'directions'
		| 'mapUrl'
		| 'description'
		| 'cover'
		| 'coverAlt'
		| 'attendeeCount'
		| 'form',
		string
	>
>;

/** The raw string fields, for re-rendering the form after a failed submit. */
export type EventFormValues = {
	title: string;
	date: string;
	start_time: string;
	duration: string;
	venue_name: string;
	venue_address: string;
	venue_postal_code: string;
	venue_city: string;
	directions: string;
	map_url: string;
	description: string;
	cover_alt: string;
	remove_cover: string;
	attendee_count: string;
};

/** A cover image that passed checkCoverFile, ready to store. */
export type CoverUpload = { file: File; ext: string; contentType: string };
