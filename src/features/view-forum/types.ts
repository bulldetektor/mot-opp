export type ForumDetails = {
	slug: string;
	name: string;
	description: string;
};

export type EventSummary = {
	slug: string;
	title: string;
	startsAt: string;
	endsAt: string;
	venueName: string;
	cancelled: boolean;
	attendeeCount: number | null;
};

export type ForumPageData = {
	forum: ForumDetails;
	upcoming: EventSummary[];
	past: EventSummary[];
};
