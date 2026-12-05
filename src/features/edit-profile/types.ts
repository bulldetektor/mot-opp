export type Profile = { email: string; name: string; company: string | null };

export type SaveResult = { ok: true } | { ok: false; errors: { name?: string; company?: string } };
