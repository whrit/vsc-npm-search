import * as path from 'path';
import * as vscode from 'vscode';
import {
  DependencyRef,
  findPackageJsonDependencies,
  findPyprojectDependencies,
  findRequirementsDependencies,
} from './dependencyFiles';
import { compareSemver, NpmsService } from './npmService';
import { comparePep440, PypiService } from './pypiService';
import { UIHelper } from './uiHelper';

const MIN_AGE_OPTIONS = [
  ...[14, 10, 7, 5, 3, 1].map((days) => ({
    label: days === 1 ? '1 day' : `${days} days`,
    description: 'Skip versions published more recently',
    days,
  })),
  { label: 'Any age', description: 'Newest stable version, however recent', days: 0 },
];

export function activate(context: vscode.ExtensionContext): void {
  console.log('NPM Package Search extension is now active!');

  const npmsService = new NpmsService();
  const pypiService = new PypiService();
  const uiHelper = new UIHelper();

  // Command: Search Package
  const searchCommand = vscode.commands.registerCommand('npmSearch.searchPackage', async () => {
    try {
      const query = await vscode.window.showInputBox({
        prompt: 'Enter npm package name to search',
        placeHolder: 'e.g., express, react, lodash',
      });

      if (!query) {
        return;
      }

      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: `Searching for "${query}"...`,
          cancellable: false,
        },
        async () => {
          const results = await npmsService.searchPackages(query);

          if (results.results.length === 0) {
            vscode.window.showInformationMessage(`No packages found for "${query}"`);
            return;
          }

          const selected = await uiHelper.showPackageQuickPick(results.results);

          if (selected) {
            await uiHelper.showPackageDetails(selected);
          }
        },
      );
    } catch (error) {
      vscode.window.showErrorMessage(`Error searching packages: ${String(error)}`);
    }
  });

  // Command: Advanced Search with Qualifiers
  const advancedSearchCommand = vscode.commands.registerCommand(
    'npmSearch.searchWithQualifiers',
    async () => {
      try {
        const query = await vscode.window.showInputBox({
          prompt: 'Enter search with qualifiers',
          placeHolder: 'e.g., scope:types react, author:sindresorhus, not:deprecated',
          validateInput: (value) => {
            if (!value) {
              return 'Query cannot be empty';
            }
            return null;
          },
        });

        if (!query) {
          return;
        }

        await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: `Searching with qualifiers: "${query}"...`,
            cancellable: false,
          },
          async () => {
            const results = await npmsService.searchPackages(query);

            if (results.results.length === 0) {
              vscode.window.showInformationMessage(`No packages found for "${query}"`);
              return;
            }

            const selected = await uiHelper.showPackageQuickPick(results.results);

            if (selected) {
              await uiHelper.showPackageDetails(selected);
            }
          },
        );
      } catch (error) {
        vscode.window.showErrorMessage(`Error searching packages: ${String(error)}`);
      }
    },
  );

  // Command: Search Suggestions
  const suggestionsCommand = vscode.commands.registerCommand(
    'npmSearch.searchSuggestions',
    async () => {
      try {
        const query = await vscode.window.showInputBox({
          prompt: 'Enter text for package suggestions',
          placeHolder: 'e.g., react, express',
        });

        if (!query) {
          return;
        }

        await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: `Getting suggestions for "${query}"...`,
            cancellable: false,
          },
          async () => {
            const suggestions = await npmsService.getSuggestions(query);

            if (suggestions.length === 0) {
              vscode.window.showInformationMessage(`No suggestions found for "${query}"`);
              return;
            }

            const selected = await uiHelper.showSuggestionsQuickPick(suggestions);

            if (selected) {
              await uiHelper.showPackageDetails(selected);
            }
          },
        );
      } catch (error) {
        vscode.window.showErrorMessage(`Error getting suggestions: ${String(error)}`);
      }
    },
  );

  // Command: Get Latest Version
  const versionCommand = vscode.commands.registerCommand('npmSearch.getLatestVersion', async () => {
    try {
      const packageName = await vscode.window.showInputBox({
        prompt: 'Enter exact npm package name',
        placeHolder: 'e.g., express, react, lodash',
      });

      if (!packageName) {
        return;
      }

      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: `Getting info for "${packageName}"...`,
          cancellable: false,
        },
        async () => {
          const packageInfo = await npmsService.getPackageInfo(packageName);

          const version = packageInfo.version;
          const message = `Latest version of ${packageName}: ${version}`;

          const action = await vscode.window.showInformationMessage(
            message,
            'Copy Version',
            'Copy Install Command',
            'View Details',
          );

          if (action === 'Copy Version') {
            await vscode.env.clipboard.writeText(version);
            vscode.window.showInformationMessage('Version copied to clipboard!');
          } else if (action === 'Copy Install Command') {
            await vscode.env.clipboard.writeText(`pnpm add ${packageName}`);
            vscode.window.showInformationMessage('Install command copied to clipboard!');
          } else if (action === 'View Details') {
            uiHelper.showFullPackageInfo(packageInfo);
          }
        },
      );
    } catch (error) {
      vscode.window.showErrorMessage(`Error getting package info: ${String(error)}`);
    }
  });

  // Command: Get Install Command
  const installCommand = vscode.commands.registerCommand(
    'npmSearch.getInstallCommand',
    async () => {
      try {
        const packageName = await vscode.window.showInputBox({
          prompt: 'Enter npm package name',
          placeHolder: 'e.g., express, react, lodash',
        });

        if (!packageName) {
          return;
        }

        const packageManager = await vscode.window.showQuickPick(['pnpm', 'npm', 'yarn'], {
          placeHolder: 'Select package manager',
        });

        if (!packageManager) {
          return;
        }

        let installCmd = '';
        switch (packageManager) {
          case 'pnpm':
            installCmd = `pnpm add ${packageName}`;
            break;
          case 'npm':
            installCmd = `npm install ${packageName}`;
            break;
          case 'yarn':
            installCmd = `yarn add ${packageName}`;
            break;
        }

        const devDep = await vscode.window.showQuickPick(['No', 'Yes'], {
          placeHolder: 'Install as dev dependency?',
        });

        if (devDep === 'Yes') {
          switch (packageManager) {
            case 'pnpm':
              installCmd = `pnpm add -D ${packageName}`;
              break;
            case 'npm':
              installCmd = `npm install --save-dev ${packageName}`;
              break;
            case 'yarn':
              installCmd = `yarn add --dev ${packageName}`;
              break;
          }
        }

        await vscode.env.clipboard.writeText(installCmd);
        vscode.window.showInformationMessage(`Copied to clipboard: ${installCmd}`);
      } catch (error) {
        vscode.window.showErrorMessage(`Error generating install command: ${String(error)}`);
      }
    },
  );

  // NEW COMMANDS

  // Command: View Package Version History
  const versionHistoryCommand = vscode.commands.registerCommand(
    'npmSearch.viewVersionHistory',
    async (prefilledName?: string) => {
      try {
        const packageName =
          prefilledName ??
          (await vscode.window.showInputBox({
            prompt: 'Enter npm package name to view version history',
            placeHolder: 'e.g., express, react, lodash',
          }));

        if (!packageName) {
          return;
        }

        await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: `Getting version history for "${packageName}"...`,
            cancellable: false,
          },
          async () => {
            const versionHistory = await npmsService.getPackageVersionHistory(packageName);

            const selectedVersion = await uiHelper.showVersionQuickPick(
              versionHistory.versions.map((v) => ({
                version: v.version,
                publishedAt: v.publishedAt,
              })),
            );

            if (selectedVersion) {
              const info = versionHistory.versions.find((v) => v.version === selectedVersion);
              if (info) {
                uiHelper.showVersionDetail(packageName, info);
              }
            }
          },
        );
      } catch (error) {
        vscode.window.showErrorMessage(`Error getting version history: ${String(error)}`);
      }
    },
  );

  // Command: Search Selected Text
  const searchSelectedTextCommand = vscode.commands.registerCommand(
    'npmSearch.searchSelectedText',
    async () => {
      try {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
          vscode.window.showInformationMessage('No active editor found');
          return;
        }

        const selection = editor.selection;
        const text = editor.document.getText(selection);

        if (!text.trim()) {
          vscode.window.showInformationMessage('No text selected');
          return;
        }

        // Extract package names from selected text
        const packageNames = npmsService.extractPackageNamesFromText(text);

        if (packageNames.length === 0) {
          vscode.window.showInformationMessage('No package names found in selected text');
          return;
        }

        if (packageNames.length === 1) {
          // Single package - offer quick action choice
          const packageName = packageNames[0];
          const action = await vscode.window.showQuickPick(
            [
              { label: '$(search) Search Packages', value: 'search' },
              { label: '$(history) View Version History', value: 'versionHistory' },
            ],
            { placeHolder: `${packageName} - What would you like to do?` },
          );

          if (!action) {
            return;
          }

          if (action.value === 'versionHistory') {
            await vscode.commands.executeCommand('npmSearch.viewVersionHistory', packageName);
          } else {
            await vscode.window.withProgress(
              {
                location: vscode.ProgressLocation.Notification,
                title: `Searching for "${packageName}"...`,
                cancellable: false,
              },
              async () => {
                const results = await npmsService.searchPackages(packageName);
                if (results.results.length > 0) {
                  const selected = await uiHelper.showPackageQuickPick(results.results);
                  if (selected) {
                    await uiHelper.showPackageDetails(selected);
                  }
                } else {
                  vscode.window.showInformationMessage(`No packages found for "${packageName}"`);
                }
              },
            );
          }
        } else {
          // Multiple packages - let user choose
          const selectedPackage = await vscode.window.showQuickPick(packageNames, {
            placeHolder: 'Select a package to search',
          });

          if (selectedPackage) {
            await vscode.window.withProgress(
              {
                location: vscode.ProgressLocation.Notification,
                title: `Searching for "${selectedPackage}"...`,
                cancellable: false,
              },
              async () => {
                const results = await npmsService.searchPackages(selectedPackage);
                if (results.results.length > 0) {
                  const selected = await uiHelper.showPackageQuickPick(results.results);
                  if (selected) {
                    await uiHelper.showPackageDetails(selected);
                  }
                } else {
                  vscode.window.showInformationMessage(
                    `No packages found for "${selectedPackage}"`,
                  );
                }
              },
            );
          }
        }
      } catch (error) {
        vscode.window.showErrorMessage(`Error searching selected text: ${String(error)}`);
      }
    },
  );

  // Command: Search Multiple Selected Packages
  const searchMultiplePackagesCommand = vscode.commands.registerCommand(
    'npmSearch.searchMultiplePackages',
    async () => {
      try {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
          vscode.window.showInformationMessage('No active editor found');
          return;
        }

        const selection = editor.selection;
        const text = editor.document.getText(selection);

        if (!text.trim()) {
          vscode.window.showInformationMessage('No text selected');
          return;
        }

        // Extract package names from selected text
        const packageNames = npmsService.extractPackageNamesFromText(text);

        if (packageNames.length === 0) {
          vscode.window.showInformationMessage('No package names found in selected text');
          return;
        }

        // Let user select multiple packages
        const selectedPackages = await vscode.window.showQuickPick(packageNames, {
          placeHolder: 'Select packages to search (use space to select multiple)',
          canPickMany: true,
        });

        if (!selectedPackages || selectedPackages.length === 0) {
          return;
        }

        await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: `Searching for ${selectedPackages.length} packages...`,
            cancellable: false,
          },
          async () => {
            const results = await npmsService.searchPackagesByNames(selectedPackages);
            uiHelper.showSearchResultsByPackage(results);
          },
        );
      } catch (error) {
        vscode.window.showErrorMessage(`Error searching multiple packages: ${String(error)}`);
      }
    },
  );

  // Command: Analyze Package.json
  const analyzePackageJsonCommand = vscode.commands.registerCommand(
    'npmSearch.analyzePackageJson',
    async () => {
      try {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
          vscode.window.showInformationMessage('No active editor found');
          return;
        }

        const document = editor.document;
        const text = document.getText();

        if (!text.trim()) {
          vscode.window.showInformationMessage('No content found in current file');
          return;
        }

        try {
          const packageJsonInfo = npmsService.parsePackageJsonFromText(text);
          uiHelper.showPackageJsonInfo(packageJsonInfo);

          // Ask if user wants to search any dependencies
          const allDeps = [
            ...packageJsonInfo.dependencies,
            ...packageJsonInfo.devDependencies,
            ...packageJsonInfo.peerDependencies,
            ...packageJsonInfo.optionalDependencies,
          ];

          if (allDeps.length > 0) {
            const action = await vscode.window.showInformationMessage(
              `Found ${allDeps.length} dependencies. Would you like to search any of them?`,
              'Search Single',
              'Search Multiple',
              'No Thanks',
            );

            if (action === 'Search Single') {
              const selected = await uiHelper.showDependencyQuickPick(allDeps);
              if (selected) {
                await vscode.window.withProgress(
                  {
                    location: vscode.ProgressLocation.Notification,
                    title: `Searching for "${selected.name}"...`,
                    cancellable: false,
                  },
                  async () => {
                    const results = await npmsService.searchPackages(selected.name);
                    if (results.results.length > 0) {
                      const result = await uiHelper.showPackageQuickPick(results.results);
                      if (result) {
                        await uiHelper.showPackageDetails(result);
                      }
                    } else {
                      vscode.window.showInformationMessage(
                        `No packages found for "${selected.name}"`,
                      );
                    }
                  },
                );
              }
            } else if (action === 'Search Multiple') {
              const selected = await uiHelper.showMultipleDependenciesQuickPick(allDeps);
              if (selected.length > 0) {
                await vscode.window.withProgress(
                  {
                    location: vscode.ProgressLocation.Notification,
                    title: `Searching for ${selected.length} packages...`,
                    cancellable: false,
                  },
                  async () => {
                    const packageNames = selected.map((dep) => dep.name);
                    const results = await npmsService.searchPackagesByNames(packageNames);
                    uiHelper.showSearchResultsByPackage(results);
                  },
                );
              }
            }
          }
        } catch {
          vscode.window.showErrorMessage('Invalid package.json format');
        }
      } catch (error) {
        vscode.window.showErrorMessage(`Error analyzing package.json: ${String(error)}`);
      }
    },
  );

  // Command: Search from Clipboard
  const searchFromClipboardCommand = vscode.commands.registerCommand(
    'npmSearch.searchFromClipboard',
    async () => {
      try {
        const clipboardText = await vscode.env.clipboard.readText();

        if (!clipboardText.trim()) {
          vscode.window.showInformationMessage('No text found in clipboard');
          return;
        }

        // Extract package names from clipboard text
        const packageNames = npmsService.extractPackageNamesFromText(clipboardText);

        if (packageNames.length === 0) {
          vscode.window.showInformationMessage('No package names found in clipboard text');
          return;
        }

        if (packageNames.length === 1) {
          // Single package - search directly
          const packageName = packageNames[0];
          await vscode.window.withProgress(
            {
              location: vscode.ProgressLocation.Notification,
              title: `Searching for "${packageName}"...`,
              cancellable: false,
            },
            async () => {
              const results = await npmsService.searchPackages(packageName);
              if (results.results.length > 0) {
                const selected = await uiHelper.showPackageQuickPick(results.results);
                if (selected) {
                  await uiHelper.showPackageDetails(selected);
                }
              } else {
                vscode.window.showInformationMessage(`No packages found for "${packageName}"`);
              }
            },
          );
        } else {
          // Multiple packages - let user choose
          const selectedPackage = await vscode.window.showQuickPick(packageNames, {
            placeHolder: 'Select a package to search',
          });

          if (selectedPackage) {
            await vscode.window.withProgress(
              {
                location: vscode.ProgressLocation.Notification,
                title: `Searching for "${selectedPackage}"...`,
                cancellable: false,
              },
              async () => {
                const results = await npmsService.searchPackages(selectedPackage);
                if (results.results.length > 0) {
                  const selected = await uiHelper.showPackageQuickPick(results.results);
                  if (selected) {
                    await uiHelper.showPackageDetails(selected);
                  }
                } else {
                  vscode.window.showInformationMessage(
                    `No packages found for "${selectedPackage}"`,
                  );
                }
              },
            );
          }
        }
      } catch (error) {
        vscode.window.showErrorMessage(`Error searching from clipboard: ${String(error)}`);
      }
    },
  );

  // Command: Update Dependencies (package.json, requirements.txt, pyproject.toml)
  const updateDepsCommand = vscode.commands.registerCommand(
    'npmSearch.updateDependencies',
    async () => {
      try {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
          vscode.window.showInformationMessage('No active editor found');
          return;
        }

        const document = editor.document;
        const fileName = path.basename(document.fileName);
        const text = document.getText();
        let deps: DependencyRef[];
        let resolve: (name: string, minAgeDays: number) => Promise<string | null>;
        let compare: (a: string, b: string) => number;
        let lookupKey = (name: string) => name;

        if (fileName === 'package.json') {
          try {
            deps = findPackageJsonDependencies(text);
          } catch {
            vscode.window.showErrorMessage('Failed to parse package.json');
            return;
          }
          resolve = (name, days) => npmsService.getLatestStableVersion(name, days);
          compare = compareSemver;
        } else if (
          fileName === 'pyproject.toml' ||
          document.languageId === 'pip-requirements' ||
          /requirements.*\.txt$/i.test(fileName)
        ) {
          deps =
            fileName === 'pyproject.toml'
              ? findPyprojectDependencies(text)
              : findRequirementsDependencies(text);
          resolve = (name, days) => pypiService.getLatestStableVersion(name, days);
          compare = comparePep440;
          // PyPI names are case-insensitive and treat -, _ and . alike
          lookupKey = (name) => name.toLowerCase().replace(/[-_.]+/g, '-');
        } else {
          vscode.window.showInformationMessage(
            'Open a package.json, requirements.txt or pyproject.toml file to update dependencies',
          );
          return;
        }

        if (deps.length === 0) {
          vscode.window.showInformationMessage(`No updatable version specifiers in ${fileName}`);
          return;
        }

        const age = await vscode.window.showQuickPick(MIN_AGE_OPTIONS, {
          placeHolder: 'Only update to versions published at least this long ago',
        });
        if (!age) {
          return;
        }

        const versionAtStart = document.version;
        const updates: (DependencyRef & { next: string })[] = [];
        let unresolved = 0;

        await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: 'Resolving latest stable versions...',
            cancellable: false,
          },
          async (progress) => {
            const lookups = new Map<string, Promise<string | null>>();
            const total = deps.length;
            let done = 0;

            const results = await Promise.all(
              deps.map(async (dep) => {
                const key = lookupKey(dep.name);
                let lookup = lookups.get(key);
                if (!lookup) {
                  lookup = resolve(dep.name, age.days);
                  lookups.set(key, lookup);
                }
                const next = await lookup;
                done++;
                progress.report({
                  increment: (1 / total) * 100,
                  message: `(${done}/${total}) ${dep.name}`,
                });
                return { ...dep, next };
              }),
            );

            for (const r of results) {
              if (r.next === null) {
                unresolved++;
              } else if (compare(r.next, r.version) > 0) {
                updates.push({ ...r, next: r.next });
              }
            }
          },
        );

        const unresolvedNote = unresolved
          ? ` ${unresolved} package(s) skipped: lookup failed or no stable version meets the age limit.`
          : '';

        if (updates.length === 0) {
          vscode.window.showInformationMessage(
            `All dependencies are up to date for "${age.label}".${unresolvedNote}`,
          );
          return;
        }

        const items = updates.map((u) => ({
          label: `$(package) ${u.name}`,
          description: `${u.current} → ${u.current.slice(0, -u.version.length)}${u.next}`,
          detail: u.section,
          picked: true,
          update: u,
        }));

        const selected = await vscode.window.showQuickPick(items, {
          placeHolder: `${updates.length} update(s) available — select which to apply`,
          canPickMany: true,
        });

        if (!selected || selected.length === 0) {
          return;
        }

        // Offsets were computed against the text read before the lookups
        if (document.version !== versionAtStart) {
          vscode.window.showWarningMessage(
            `${fileName} changed while versions were resolving; run the command again.`,
          );
          return;
        }

        const edit = new vscode.WorkspaceEdit();
        for (const { update } of selected) {
          edit.replace(
            document.uri,
            new vscode.Range(document.positionAt(update.start), document.positionAt(update.end)),
            update.next,
          );
        }
        await vscode.workspace.applyEdit(edit);

        const ageNote = age.days ? `, all published at least ${age.label} ago` : '';
        vscode.window.showInformationMessage(
          `Updated ${selected.length} dependency version(s)${ageNote}.${unresolvedNote}`,
        );
      } catch (error) {
        vscode.window.showErrorMessage(`Error updating dependencies: ${String(error)}`);
      }
    },
  );

  context.subscriptions.push(
    searchCommand,
    advancedSearchCommand,
    suggestionsCommand,
    versionCommand,
    installCommand,
    versionHistoryCommand,
    searchSelectedTextCommand,
    searchMultiplePackagesCommand,
    analyzePackageJsonCommand,
    searchFromClipboardCommand,
    updateDepsCommand,
  );
}

export function deactivate(): void {
  // Clean up resources if needed
}
