// Writes the local Supabase stack's URL, publishable key and Mailpit URL into .env.
// Usage: pnpm db:env (after pnpm db:start). Other lines in .env are left untouched.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

// Fixed command string, no user input.
const status =
	(
		JSON.parse(
			execSync('pnpm exec supabase status --output-format json', { encoding: 'utf8' })
		) as { env?: Record<string, string | undefined> }
	).env ?? {};

/** .env name -> field in `env` of `supabase status --output-format json` */
const mapping = {
	SUPABASE_URL: 'API_URL',
	SUPABASE_PUBLISHABLE_KEY: 'PUBLISHABLE_KEY',
	// Local only: the e2e tests read sign-in e-mails from Mailpit.
	MAILPIT_URL: 'MAILPIT_URL'
};

const values: Record<string, string> = {};
for (const [envName, field] of Object.entries(mapping)) {
	const value = status[field];
	if (!value) {
		console.error(
			`supabase status did not report ${field}. Is the local stack running (pnpm db:start)?`
		);
		process.exit(1);
	}
	values[envName] = value;
}

if (!existsSync('.env')) copyFileSync('.env.example', '.env');

const lines = readFileSync('.env', 'utf8').split(/\r?\n/);
for (const [name, value] of Object.entries(values)) {
	const line = `${name}=${value}`;
	const index = lines.findIndex((l) => l.startsWith(`${name}=`));
	if (index >= 0) lines[index] = line;
	else lines.splice(lines.at(-1) === '' ? lines.length - 1 : lines.length, 0, line);
}
writeFileSync('.env', lines.join('\n'));
console.log(`Wrote ${Object.keys(values).join(', ')} to .env`);
