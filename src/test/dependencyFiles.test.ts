import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DependencyRef,
  findPackageJsonDependencies,
  findPyprojectDependencies,
  findRequirementsDependencies,
} from '../dependencyFiles';
import { compareSemver } from '../npmService';
import { comparePep440, isStablePep440 } from '../pypiService';

/** Applies the same span replacement the extension performs, bumping every ref to `9.9.9`. */
function bumpAll(text: string, refs: DependencyRef[]): string {
  return [...refs]
    .sort((a, b) => b.start - a.start)
    .reduce((out, r) => out.slice(0, r.start) + '9.9.9' + out.slice(r.end), text);
}

void test('requirements.txt keeps operators, extras, markers and comments', () => {
  const text = [
    '# comment',
    '-r base.txt',
    'requests==2.31.0',
    'Django>=4.2  # web',
    'uvicorn[standard]~=0.29.0 ; python_version >= "3.9"',
    'numpy>=1.26,<2',
    'pandas',
    'flask==2.*',
    'attrs==23.1.0 \\',
    '    --hash=sha256:abc',
    'pkg @ https://example.com/pkg.whl',
    'black===24.1.0\r',
  ].join('\n');
  const refs = findRequirementsDependencies(text);
  assert.deepEqual(
    refs.map((r) => [r.name, r.current]),
    [
      ['requests', '==2.31.0'],
      ['Django', '>=4.2'],
      ['uvicorn', '~=0.29.0'],
      ['black', '===24.1.0'],
    ],
  );
  assert.equal(
    bumpAll(text, refs),
    text
      .replace('2.31.0', '9.9.9')
      .replace('>=4.2', '>=9.9.9')
      .replace('0.29.0', '9.9.9')
      .replace('24.1.0', '9.9.9'),
  );
});

void test('pyproject.toml PEP 621, dependency groups and Poetry tables', () => {
  const text = `[project]
name = "demo"
version = "0.1.0"
requires-python = ">=3.10"
classifiers = ["Programming Language :: Python :: 3"]
dependencies = [
  "httpx>=0.27.0",
  # "old==1.0",
  "pydantic[email]==2.7.1; python_version >= '3.10'",
  "numpy>=1.26,<2",
]

[project.optional-dependencies]
dev = ["pytest==8.2.0", "ruff~=0.4.4"]

[dependency-groups]
lint = [
  "mypy>=1.10",
  {include-group = "dev"},
]

[tool.poetry.dependencies]
python = "^3.10"
rich = "^13.7.1"
typer = { version = "~0.12.3", extras = ["all"] }
anything = "*"

[tool.poetry.group.test.dependencies]
coverage = ">=7.5"
`;
  const refs = findPyprojectDependencies(text);
  assert.deepEqual(
    refs.map((r) => [r.name, r.current, r.section]),
    [
      ['httpx', '>=0.27.0', 'project.dependencies'],
      ['pydantic', '==2.7.1', 'project.dependencies'],
      ['pytest', '==8.2.0', 'project.optional-dependencies.dev'],
      ['ruff', '~=0.4.4', 'project.optional-dependencies.dev'],
      ['mypy', '>=1.10', 'dependency-groups.lint'],
      ['rich', '^13.7.1', 'tool.poetry.dependencies'],
      ['typer', '~0.12.3', 'tool.poetry.dependencies'],
      ['coverage', '>=7.5', 'tool.poetry.group.test.dependencies'],
    ],
  );
  const bumped = bumpAll(text, refs);
  for (const line of [
    '"httpx>=9.9.9"',
    `"pydantic[email]==9.9.9; python_version >= '3.10'"`,
    '["pytest==9.9.9", "ruff~=9.9.9"]',
    '"mypy>=9.9.9"',
    'rich = "^9.9.9"',
    'typer = { version = "~9.9.9", extras = ["all"] }',
    'coverage = ">=9.9.9"',
    'python = "^3.10"',
    '"numpy>=1.26,<2"',
  ]) {
    assert.ok(bumped.includes(line), line);
  }
});

void test('package.json keeps prefixes and skips non-registry specs', () => {
  const text = JSON.stringify(
    {
      dependencies: { a: '^1.2.3', b: '~2.0.0', c: 'workspace:*', d: '>=1 <2' },
      devDependencies: { e: '3.1.0', f: 'latest', g: 'github:x/y' },
    },
    null,
    2,
  );
  const refs = findPackageJsonDependencies(text);
  assert.deepEqual(
    refs.map((r) => [r.name, r.current, r.section]),
    [
      ['a', '^1.2.3', 'dependencies'],
      ['b', '~2.0.0', 'dependencies'],
      ['e', '3.1.0', 'devDependencies'],
    ],
  );
  const bumped = JSON.parse(bumpAll(text, refs)) as Record<string, Record<string, string>>;
  assert.equal(bumped.dependencies.a, '^9.9.9');
  assert.equal(bumped.dependencies.c, 'workspace:*');
  assert.equal(bumped.devDependencies.e, '9.9.9');
});

void test('PEP 440 ordering and stability', () => {
  const ordered = ['1.0.dev1', '1.0a1', '1.0b2', '1.0rc1', '1.0', '1.0.post1', '1.1', '1!0.1'];
  for (let i = 1; i < ordered.length; i++) {
    assert.ok(comparePep440(ordered[i], ordered[i - 1]) > 0, `${ordered[i]} > ${ordered[i - 1]}`);
  }
  assert.equal(comparePep440('2.0', '2.0.0'), 0);
  assert.ok(Number.isNaN(comparePep440('2.*', '2.0')));
  assert.ok(isStablePep440('2.32.3') && isStablePep440('1.0.post1'));
  assert.ok(
    !isStablePep440('2.0rc1') && !isStablePep440('2.0.dev0') && !isStablePep440('1.0+local'),
  );
});

void test('SemVer precedence', () => {
  assert.ok(compareSemver('1.10.0', '1.9.9') > 0);
  assert.ok(compareSemver('2.0.0', '2.0.0-rc.1') > 0);
  assert.ok(compareSemver('2.0.0-rc.10', '2.0.0-rc.2') > 0);
  assert.ok(compareSemver('2.0.0-beta', '2.0.0-alpha.1') > 0);
  assert.equal(compareSemver('1.2', '1.2.0'), 0);
});
