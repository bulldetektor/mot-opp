const LOWER_CASE_WORDS = new Set(['i', 'og']);

// Kartverket sends towns in upper case («MO I RANA»); show them as «Mo i Rana».
function titleCase(town: string): string {
	return town
		.toLowerCase()
		.split(' ')
		.map((word) =>
			LOWER_CASE_WORDS.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)
		)
		.join(' ');
}

/** The town for a Norwegian postal code, or null when unknown or the lookup fails. */
export async function lookupTown(
	postalCode: string,
	fetchFn: typeof fetch = fetch
): Promise<string | null> {
	if (!/^\d{4}$/.test(postalCode)) return null;
	try {
		const response = await fetchFn(
			`https://ws.geonorge.no/adresser/v1/sok?postnummer=${postalCode}&treffPerSide=1`,
			{ signal: AbortSignal.timeout(3000) }
		);
		if (!response.ok) return null;
		const body: { adresser?: { poststed?: unknown }[] } = await response.json();
		const town = body.adresser?.[0]?.poststed;
		return typeof town === 'string' && town.trim() !== '' ? titleCase(town.trim()) : null;
	} catch {
		return null;
	}
}
