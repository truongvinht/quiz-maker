import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  StudyReportError,
  bankFileFor,
  buildStudyReport,
  parseFlagsPaste,
  parseProgressPaste,
} from '../../../../src/lib/studyReport.ts';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const USAGE =
  'Usage: collect.ts --topic <id> --progress <file> [--flags <file>]';

function parseArgs(argv: string[]): { topic: string; progress: string; flags: string | null } {
  const values: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i];
    const value = argv[i + 1];
    if (!['--topic', '--progress', '--flags'].includes(name) || value === undefined) {
      throw new StudyReportError(USAGE);
    }
    values[name] = value;
  }
  if (!values['--topic'] || !values['--progress']) throw new StudyReportError(USAGE);
  return {
    topic: values['--topic'],
    progress: values['--progress'],
    flags: values['--flags'] ?? null,
  };
}

function readText(path: string, what: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    throw new StudyReportError(`Could not read the ${what} file: ${path}`);
  }
}

function readPrivateTopics(): { id: string; fileName: string }[] {
  const file = `${root}src/data/private/topics.json`;
  if (!existsSync(file)) return [];
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
    if (!Array.isArray(parsed)) throw new Error('not an array');
    return parsed as { id: string; fileName: string }[];
  } catch {
    throw new StudyReportError('Could not read src/data/private/topics.json as a JSON array.');
  }
}

function resolveBankFile(topic: string): string {
  const privateTopics = readPrivateTopics();
  const privateFile = bankFileFor(topic, privateTopics);
  if (privateFile) return privateFile;
  const publicFile = `src/data/${topic}.json`;
  if (/^[\w-]+$/.test(topic) && existsSync(`${root}${publicFile}`)) return publicFile;
  let publicIds: string[];
  try {
    publicIds = readdirSync(`${root}src/data`)
      .filter((f) => f.endsWith('.json'))
      .map((f) => f.slice(0, -'.json'.length));
  } catch {
    throw new StudyReportError('Could not list src/data.');
  }
  const known = [...publicIds, ...privateTopics.map((t) => t.id)].join(', ');
  throw new StudyReportError(`Unknown topic "${topic}". Known topics: ${known}`);
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const bankFile = resolveBankFile(args.topic);
  let bank: unknown;
  try {
    bank = JSON.parse(readFileSync(`${root}${bankFile}`, 'utf8'));
  } catch {
    throw new StudyReportError(`Could not read the question bank ${bankFile}.`);
  }
  if (!Array.isArray(bank)) {
    throw new StudyReportError(`The question bank ${bankFile} must be a JSON array.`);
  }
  const { progress, warnings: progressWarnings } = parseProgressPaste(
    readText(args.progress, 'progress'),
  );
  const flagsResult = args.flags
    ? parseFlagsPaste(readText(args.flags, 'flags'))
    : { flags: new Set<string>(), warnings: [] };
  const report = buildStudyReport(bank, progress, flagsResult.flags);
  report.warnings.unshift(...progressWarnings, ...flagsResult.warnings);
  console.log(JSON.stringify({ topic: args.topic, bankFile, ...report }, null, 2));
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message.split('\n')[0]);
  process.exit(1);
}
