export type AttendeeCount = { kind: 'attended' | 'signed_up'; count: number } | null;

export type PublicAttendee = { name: string | null; isSelf: boolean; isAnonymous: boolean };

/** `mine` is null when the user is not going. */
export type RsvpPanel =
	| { signedIn: false }
	| {
			signedIn: true;
			mine: { anonymous: boolean } | null;
			needsName: boolean;
			attendees: PublicAttendee[];
	  };

export type RsvpResult = { ok: true } | { ok: false; message: string; notFound?: true };
