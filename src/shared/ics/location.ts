export type IcsLocationParts = {
	venueName: string;
	venueAddress: string;
	venuePostalCode: string;
	venueCity: string;
};

/** Calendar LOCATION: venue name, street and «postal code town», empty parts left out. */
export function icsLocation(e: IcsLocationParts): string {
	return [e.venueName, e.venueAddress, `${e.venuePostalCode} ${e.venueCity}`.trim()]
		.filter(Boolean)
		.join(', ');
}
