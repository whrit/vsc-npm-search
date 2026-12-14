# NPM Package Search

A VS Code extension that allows you to search npm packages directly from VS Code using the npm registry API.

## Features

- 🔍 **Quick Package Search** - Search npm packages without leaving VS Code
- 📊 **Package Scoring** - View quality, popularity, and maintenance scores
- 🏷️ **Advanced Search** - Use qualifiers like `scope:types`, `author:username`, `not:deprecated`
- 💡 **Smart Suggestions** - Get package suggestions with highlighted matches
- 📦 **Install Commands** - Generate install commands for pnpm, npm, or yarn
- ⚠️ **Security Flags** - See deprecated, unstable, or insecure package warnings
- 📅 **Version History** - View package version history with publish dates
- 🎯 **Text Selection Search** - Select text and search for packages instantly
- 📋 **Package.json Analysis** - Analyze dependencies in package.json files
- 🔗 **Multi-Package Search** - Search multiple packages from selected text
- 📋 **Clipboard Search** - Search packages from clipboard content

## Installation

1. Clone this repository
2. Install dependencies with `pnpm install`
3. Compile with `pnpm run compile`
4. Press F5 in VS Code to test

## Usage

### Basic Search

- Press `Ctrl+Shift+T` (or `Cmd+Shift+T` on Mac)
- Enter a package name to search
- Select a package to view details

### Advanced Search

- Use Command Palette (`Ctrl+Shift+P`) and run "NPM: Advanced Search"
- Use qualifiers like:
  - `scope:types react` - TypeScript types
  - `author:sindresorhus` - By author
  - `not:deprecated` - Exclude deprecated

### Version History

- Use Command Palette and run "NPM: View Package Version History"
- Enter a package name to see all versions with publish dates
- View version details including dependencies and authors

### Text Selection Search

- Select any text containing package names
- Press `Ctrl+Shift+H` (or `Cmd+Shift+H` on Mac)
- Or right-click and select "NPM: Search Selected Text"
- The extension will extract package names and search for them

### Package.json Analysis

- Open a package.json file
- Use Command Palette and run "NPM: Analyze Package.json"
- View all dependencies categorized by type
- Optionally search for any dependency

### Update Dependencies

- Open a `package.json`, `requirements*.txt` or `pyproject.toml` file
- Run "NPM: Update Dependencies to Latest Stable"
- Pick a minimum release age (14, 10, 7, 5, 3 or 1 days, or any age): only stable versions published at least that long ago are considered
- Review the proposed updates and pick which to apply; existing operators and formatting are kept (`^1.2.3` → `^1.4.0`, `requests>=2.31.0` → `requests>=2.32.3`)
- Python: PEP 621 `dependencies` / `optional-dependencies`, `[dependency-groups]`, uv dev dependencies and Poetry tables. Only single `==`, `===`, `~=`, `>=` specifiers are updated; ranges, URLs and hash-pinned lines are left alone

### Multi-Package Search

- Select text containing multiple package names
- Right-click and select "NPM: Search Multiple Selected Packages"
- Choose which packages to search
- View results for all selected packages

### Clipboard Search

- Copy any text containing package names to clipboard
- Use Command Palette and run "NPM: Search from Clipboard"
- Search for packages found in clipboard content

### Get Install Commands

- Run "NPM: Get Install Command"
- Choose package manager (pnpm/npm/yarn)
- Choose if dev dependency
- Command is copied to clipboard

## New Features in v1.1.0

### Version History

- View complete version history for any package
- See publish dates, descriptions, and dependencies for each version
- Sort by newest first with configurable limit

### Text Selection Integration

- Select package names from any file and search instantly
- Works with package.json, README files, code comments, etc.
- Smart package name extraction from various formats

### Package.json Analysis

- Parse and analyze package.json files
- Categorize dependencies by type (dependencies, devDependencies, etc.)
- Quick search integration for any dependency

### Multi-Package Search

- Search multiple packages simultaneously
- Batch search results in organized output
- Perfect for analyzing dependency lists

### Context Menu Integration

- Right-click on selected text to access NPM search features
- Quick access to single and multi-package search
- Seamless integration with VS Code workflow

## Development

```bash
# Install dependencies
pnpm install

# Type-check (TypeScript 7)
pnpm run compile

# Lint (Oxlint, type-aware)
pnpm run lint

# Fix linting issues
pnpm run lint:fix

# Format (Oxfmt)
pnpm run format

# Tests
pnpm test

# Watch mode
pnpm run watch

# Package extension
pnpm run package

# Publish to marketplace
pnpm run publish
```

## CI/CD Pipeline

This extension uses GitHub Actions for automated testing and publishing:

- **Multi-platform testing** on Windows, macOS, and Linux
- **Security audits** to check for vulnerabilities
- **Automated publishing** to VS Code Marketplace on push to main
- **Release creation** with generated release notes

### Publishing Process

#### Automatic Release (Recommended)

1. Push changes to the `main` branch
2. GitHub Actions will automatically:
   - Run tests on all platforms
   - Perform security audit
   - Bump version (patch by default)
   - Create a git tag
   - Publish to VS Code Marketplace
   - Create a GitHub release

#### Manual Release

1. **Create a tag manually**: `git tag v1.1.5 && git push origin v1.1.5`
2. **Use the release script**: `pnpm run release:patch` (or `minor`/`major`)
3. **Manual workflow trigger**: Go to GitHub Actions → Release → "Run workflow"

#### Manual Workflow Trigger

1. Go to GitHub Actions → Release workflow
2. Click "Run workflow"
3. Select version bump type (patch/minor/major)
4. The workflow will handle everything automatically

### Required Secrets

Set up the following secrets in your GitHub repository:

- `VSCE_PAT`: Your VS Code Marketplace Personal Access Token

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run `pnpm run lint` and `pnpm run compile`
5. Submit a pull request

## License

ISC License - see LICENSE file for details.
