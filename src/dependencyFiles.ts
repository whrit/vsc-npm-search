import { parsePep440 } from './pypiService';

/**
 * One version reference in a dependency file. `text.slice(start, end)` is the bare
 * version token; an update replaces exactly that span so operators, extras, markers
 * and formatting stay untouched.
 */
export interface DependencyRef {
  name: string;
  section: string;
  /** Spec as written, e.g. `^1.2.3`, `>=2.31.0`. */
  current: string;
  version: string;
  start: number;
  end: number;
}

const NPM_SECTIONS = [
  'dependencies',
  'devDependencies',
  'peerDependencies',
  'optionalDependencies',
];
// Only plain versions with a simple prefix; ranges, tags, workspace:, git and file specs are skipped.
const NPM_SPEC = /^(\^|~|>=|=)?(\d+(?:\.\d+){0,2}(?:-[0-9A-Za-z.-]+)?)$/;

export function findPackageJsonDependencies(text: string): DependencyRef[] {
  JSON.parse(text); // reject invalid files before scanning the raw text
  const refs: DependencyRef[] = [];

  for (const section of NPM_SECTIONS) {
    const open = new RegExp(`"${section}"\\s*:\\s*\\{`).exec(text);
    if (!open) {
      continue;
    }
    const bodyStart = open.index + open[0].length;
    const body = text.slice(bodyStart, text.indexOf('}', bodyStart));
    for (const m of body.matchAll(/"((?:[^"\\]|\\.)+)"\s*:\s*"([^"]*)"/g)) {
      const spec = NPM_SPEC.exec(m[2]);
      if (!spec) {
        continue;
      }
      const end = bodyStart + m.index + m[0].length - 1;
      refs.push({
        name: m[1],
        section,
        current: m[2],
        version: spec[2],
        start: end - spec[2].length,
        end,
      });
    }
  }
  return refs;
}

const PY_NAME = '[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?';
// Single lower-bound or pin specifier only: `<`, `!=` and multi-specifier ranges are left alone.
const PY_OPS = '===|==|~=|>=';
const PEP508 = new RegExp(
  `^(\\s*(${PY_NAME})\\s*(?:\\[[^\\]]*\\])?\\s*(${PY_OPS})\\s*)([^\\s,;]+)\\s*(?:;.*)?$`,
);
const REQUIREMENT_LINE = new RegExp(
  `^(\\s*(${PY_NAME})\\s*(?:\\[[^\\]]*\\])?\\s*(${PY_OPS})\\s*)([^\\s,;#\\\\]+)(?![^\\s,;#\\\\]|\\s*,)`,
);

function pep508Ref(requirement: string, offset: number, section: string): DependencyRef | null {
  const m = PEP508.exec(requirement);
  if (!m || !parsePep440(m[4])) {
    return null;
  }
  const start = offset + m[1].length;
  return {
    name: m[2],
    section,
    current: `${m[3]}${m[4]}`,
    version: m[4],
    start,
    end: start + m[4].length,
  };
}

export function findRequirementsDependencies(text: string): DependencyRef[] {
  const refs: DependencyRef[] = [];
  let offset = 0;

  text.split('\n').forEach((line, i) => {
    const m = REQUIREMENT_LINE.exec(line);
    // Hash-pinned entries would fail `pip install --require-hashes` after a version change.
    if (m && parsePep440(m[4]) && !line.includes('--hash') && !line.trimEnd().endsWith('\\')) {
      const start = offset + m[1].length;
      refs.push({
        name: m[2],
        section: `line ${i + 1}`,
        current: `${m[3]}${m[4]}`,
        version: m[4],
        start,
        end: start + m[4].length,
      });
    }
    offset += line.length + 1;
  });
  return refs;
}

/** Drops a trailing `# comment`, ignoring `#` inside strings. */
function stripTomlComment(line: string): string {
  let quote = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === quote) {
        quote = '';
      }
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '#') {
      return line.slice(0, i);
    }
  }
  return line;
}

const TOML_STRING = /"([^"]*)"|'([^']*)'/g;
const POETRY_TABLE = /^tool\.poetry\.(?:(?:dev-)?dependencies|group\.[^.]+\.dependencies)$/;
const POETRY_SPEC = /^(\^|~=|~|>=|==|=)?(\d[^\s,*]*)$/;

function isPep508Array(table: string, key: string): boolean {
  return (
    (table === 'project' && (key === 'dependencies' || key.startsWith('optional-dependencies.'))) ||
    table === 'project.optional-dependencies' ||
    table === 'dependency-groups' ||
    (table === 'tool.uv' && /^(?:dev|constraint|override)-dependencies$/.test(key))
  );
}

/**
 * Line-based scan of PEP 621 / PEP 735 / uv requirement arrays and Poetry dependency
 * tables. Not a full TOML parser: multi-line strings and nested inline arrays are skipped.
 */
export function findPyprojectDependencies(text: string): DependencyRef[] {
  const refs: DependencyRef[] = [];
  let table = '';
  let arrayKey: string | null = null;
  let depth = 0;
  let offset = 0;

  for (const rawLine of text.split('\n')) {
    const line = stripTomlComment(rawLine.replace(/\r$/, ''));
    const lineOffset = offset;
    offset += rawLine.length + 1;

    if (arrayKey === null) {
      const header = /^\s*\[\[?([^\]]+)\]\]?\s*$/.exec(line);
      if (header) {
        table = header[1].replace(/[\s"']/g, '');
        continue;
      }
      const keyLine = /^\s*([A-Za-z0-9_.\-"']+)\s*=\s*(.*)$/.exec(line);
      if (!keyLine) {
        continue;
      }
      const key = keyLine[1].replace(/["']/g, '');
      if (!keyLine[2].startsWith('[')) {
        if (POETRY_TABLE.test(table) && key !== 'python') {
          const value = keyLine[2];
          const spec = value.startsWith('{')
            ? /\bversion\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(value)
            : /^(?:"([^"]*)"|'([^']*)')/.exec(value);
          const specText = spec?.[1] ?? spec?.[2] ?? '';
          const parts = POETRY_SPEC.exec(specText);
          if (spec && parts && parsePep440(parts[2])) {
            // spec[0] ends with the closing quote
            const specEnd =
              lineOffset + line.length - value.length + spec.index + spec[0].length - 1;
            refs.push({
              name: key,
              section: table,
              current: specText,
              version: parts[2],
              start: specEnd - parts[2].length,
              end: specEnd,
            });
          }
        }
        continue;
      }
      arrayKey = key;
      depth = 0;
    }

    if (isPep508Array(table, arrayKey)) {
      for (const m of line.matchAll(TOML_STRING)) {
        const content = m[1] ?? m[2];
        const ref = pep508Ref(content, lineOffset + m.index + 1, `${table}.${arrayKey}`);
        if (ref) {
          refs.push(ref);
        }
      }
    }

    const brackets = line.replace(TOML_STRING, '');
    depth += (brackets.match(/\[/g)?.length ?? 0) - (brackets.match(/\]/g)?.length ?? 0);
    if (depth <= 0) {
      arrayKey = null;
    }
  }
  return refs;
}
