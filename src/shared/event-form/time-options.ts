const pad = (n: number) => String(n).padStart(2, '0');

/** Every quarter hour as `HH:MM` (24-hour text), plus `current` in order when it is not one of them. */
export function startTimeOptions(current?: string): string[] {
	const options: string[] = [];
	for (let minutes = 0; minutes < 24 * 60; minutes += 15) {
		options.push(`${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`);
	}
	if (current && !options.includes(current)) {
		options.push(current);
		options.sort();
	}
	return options;
}

function durationLabel(minutes: number): string {
	if (minutes < 60) return `${minutes} min`;
	if (minutes === 60) return '1 time';
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	if (rest === 0) return `${hours} timer`;
	if (rest === 30 && hours === 1) return '1,5 timer';
	if (rest === 30 && minutes <= 480) return `${hours},5 timer`;
	return `${hours} t ${rest} min`;
}

/** 30 minutes to 8 hours in half hours, plus `currentMinutes` in order when it is not one of them. */
export function durationOptions(currentMinutes?: number): { value: string; label: string }[] {
	const minutes: number[] = [];
	for (let m = 30; m <= 480; m += 30) minutes.push(m);
	if (currentMinutes !== undefined && currentMinutes > 0 && !minutes.includes(currentMinutes)) {
		minutes.push(currentMinutes);
		minutes.sort((a, b) => a - b);
	}
	return minutes.map((m) => ({ value: String(m), label: durationLabel(m) }));
}
