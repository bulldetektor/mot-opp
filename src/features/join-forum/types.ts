export type JoinFormErrors = { email?: string; name?: string; consent?: string };

/** What the join action returns or fails with; the form shows it. */
export type JoinFormState = {
	result?: 'sent' | 'rate_limited' | 'invalid_email' | 'bot_check_failed';
	errors?: JoinFormErrors;
	/** Submitted values, so the form keeps them after an error (consent is never kept). */
	email?: string;
	name?: string;
};
