# NPM Package Search - Advanced Search Guide

## Search Qualifiers

The npms.io API supports powerful search qualifiers to help you find exactly what you need:

### Scope Filtering

- `scope:types` - Find packages in the @types scope
- `scope:babel` - Find packages in the @babel scope

### Author/Maintainer Filtering

- `author:sindresorhus` - Find packages by a specific author
- `maintainer:sindresorhus` - Find packages maintained by a specific user

### Keywords

- `keywords:gulpplugin` - Find packages with specific keywords
- `keywords:react,hooks` - Find packages with multiple keywords
- `keywords:react,-class` - Find packages with 'react' but exclude 'class'

### Package Status

- `not:deprecated` - Exclude deprecated packages
- `not:unstable` - Exclude packages with version < 1.0.0
- `not:insecure` - Exclude insecure packages
- `is:deprecated` - Only show deprecated packages
- `is:unstable` - Only show unstable packages
- `is:insecure` - Only show insecure packages

### Scoring Adjustments

- `boost-exact:false` - Don't boost exact matches
- `score-effect:14` - Adjust score effect (default: 15.3)
- `quality-weight:1` - Adjust quality weight (default: 1.95)
- `popularity-weight:1` - Adjust popularity weight (default: 3.3)
- `maintenance-weight:1` - Adjust maintenance weight (default: 2.05)

## Example Queries

1. **Find TypeScript type definitions for React:**

   ```
   scope:types react
   ```

2. **Find popular, well-maintained Express middleware:**

   ```
   keywords:express,middleware not:deprecated popularity-weight:2
   ```

3. **Find packages by a specific author, excluding unstable ones:**

   ```
   author:sindresorhus not:unstable
   ```

4. **Find secure React hooks packages:**

   ```
   keywords:react,hooks not:insecure not:deprecated
   ```

5. **Find Babel plugins with high quality scores:**
   ```
   scope:babel keywords:plugin quality-weight:3
   ```

## Package Scores Explained

Each package has three score components:

- **Quality**: Code quality, tests, documentation
- **Popularity**: Downloads, dependents, community interest
- **Maintenance**: Update frequency, issue resolution

The overall score combines all three factors to help you choose the best packages.

## Development Guide

### Linting and Code Quality

This extension uses [Oxlint](https://oxc.rs/docs/guide/usage/linter) (with type-aware rules via `oxlint-tsgolint`), [Oxfmt](https://oxc.rs/docs/guide/usage/formatter) for formatting, and TypeScript 7 for type checking.

#### Available Scripts

```bash
pnpm run lint          # Oxlint, including type-aware rules
pnpm run lint:fix      # Oxlint with safe auto-fixes
pnpm run format        # Format with Oxfmt
pnpm run format:check  # Fail if files are not formatted
pnpm run compile       # Type-check with tsc (TypeScript 7, no emit)
pnpm test              # Unit tests (node:test)
```

Lint rules live in `.oxlintrc.json`, formatting options in `.oxfmtrc.json`.

#### VS Code Integration

Install the recommended extensions (`.vscode/extensions.json`): Oxc and TypeScript (Native Preview). With the included `.vscode/settings.json`, VS Code will:

- Format on save with Oxfmt
- Apply Oxlint fixes on save
- Use the workspace TypeScript 7 language service

### Contributing

Before submitting code:

1. Run `pnpm run lint` and `pnpm run format:check`
2. Ensure `pnpm run compile` and `pnpm test` succeed
3. Test your changes with F5 in VS Code
