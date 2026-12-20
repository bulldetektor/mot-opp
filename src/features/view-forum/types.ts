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
	countLabel: string | null;
};

export type ForumPageData = {
	forum: ForumDetails;
	upcoming: EventSummary[];
	past: EventSummary[];
};
