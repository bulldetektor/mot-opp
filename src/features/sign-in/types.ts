/** Outcome of asking for a sign-in link. */
export type RequestResult = 'sent' | 'rate_limited' | 'invalid_email' | 'bot_check_failed';

/** Outcome of pressing «Logg inn» on the confirmation page. */
export type ConfirmResult = 'signed_in' | 'rate_limited' | 'invalid';
