# GitCosmos

[English](README.md) | [Português (Brasil)](README.pt-BR.md)

GitCosmos is a Git client for Windows that brings your repositories together in one place. Organize projects into workspaces, explore commit history and local changes, and run batch operations across multiple repositories from the same interface, including Fetch, Pull, Push, Checkout, Commit, Stash, Merge, Rebase, branch creation, and tag creation.

With accounts and profiles assigned by context, you can work on personal and professional projects using the right identity for each workspace or repository. The interface supports light and dark themes and is available in Portuguese, English, and Spanish.

GitCosmos is open-source software distributed under the MIT license. The Windows installer and self-contained ZIP are prepared in **Milestone 11 — v0.1.0 distribution**. Final installation acceptance and public release remain pending; see [distribution](docs/distribution.md) and [architecture](docs/architecture.md).

## Getting started

For development, you need Git 2.38 or newer on your PATH, .NET SDK 10.0.300 (or a patch compatible with `global.json`), Node.js 24.21.0, and npm installed.

Before your first run, restore the dependencies. The commands below assume the project is located at `C:\Repos\GitCosmos`:

```powershell
Set-Location 'C:\Repos\GitCosmos'
dotnet restore .\GitCosmos.slnx
Set-Location 'C:\Repos\GitCosmos\src\frontend'
npm ci
```

Build and start the application:

```powershell
Set-Location 'C:\Repos\GitCosmos'
.\scripts\Build.ps1
if ($LASTEXITCODE -eq 0) {
    dotnet run --project .\src\backend\GitCosmos.API
}
```

The default address is [http://localhost:5210](http://localhost:5210). If that port is occupied, GitCosmos selects another port up to 5309 and automatically opens the correct application window.

## Technical details

- **Backend:** .NET 10, ASP.NET Core, Clean Architecture, EF Core, and SQLite.
- **Frontend:** Vue 3, TypeScript, Vite, Pinia, and PrimeVue.
- **Git integration:** Git CLI, workspace/repository profiles, and credentials stored outside the database.
- **Local execution:** the API serves the compiled interface and listens only on loopback.
- **Quality:** backend and frontend unit tests, with a minimum coverage requirement of 95%.
- **License:** MIT.

## Roadmap

### Milestone 1 — Foundation (validated)

- [x] GitHub repository, MIT license, and a monorepo containing the backend and frontend.
- [x] .NET 10 and Clean Architecture with API, Application, Domain, and Infrastructure layers.
- [x] Controllers, services, use cases, repositories, pagination, and CustomResponse.
- [x] Exceptions and global middleware for errors, language, and request logging.
- [x] Vue 3, TypeScript, Vite, Pinia, Vue Router, and PrimeVue with a component-based frontend.
- [x] SQLite, EF Core, and migrations applied at API startup.
- [x] Portuguese (pt-BR), Spanish, and English throughout the backend/frontend, including errors.
- [x] OpenAPI and Scalar.
- [x] Unit tests, coverage collection, and minimum gates of 95% for lines and branches.
- [x] CI and scripts for building, running, and manually executing tests.
- [x] Cosmic Dark/Light themes, visual identity, and browser-stored theme/language preferences.
- [x] Frontend debugging through Visual Studio Code and integrated execution through the API.

### Milestone 2 — Workspaces (validated)

- [x] Create, list, rename, and delete persisted workspaces.
- [x] Provide an explicit option when deleting a workspace to also remove its repositories from the global catalog, listing other affected workspaces and preserving files on the computer.
- [x] Add local repositories and validate paths/Git roots.
- [x] Share the same repository across workspaces without duplicating its registration.
- [x] Remove workspace links without deleting repository files.
- [x] Select folders using the native Windows dialog.
- [x] Automatically discover repositories in first-level subfolders.
- [x] Clone by URL with parent folder selection and a destination preview (brought forward from Milestone 4).
- [x] Global catalog and management of repositories outside workspaces.
- [x] Remove a repository and its links from GitCosmos while preserving local files.

### Milestone 3 — Dashboard, history, and diffs (validated)

- [x] Detect the current branch, remotes, local changes, and ahead/behind commit counts.
- [x] Nexus, workspace dashboard, metrics, and repository lists/cards.
- [x] Repository search, filters, favorites, sorting, and selection.
- [x] Explorer with expandable workspaces/repositories, branches, remotes, tags, stashes, and submodules.
- [x] Unified search across repository resources and repository search within a workspace.
- [x] History with a colored graph, references, author/avatar, SHA, and date/time.
- [x] Filter history by branch and search commits by message or SHA.
- [x] Select branch tips and stashes in history without changing the applied filter.
- [x] Expand/collapse commits within merges and display stashes without their auxiliary commits.
- [x] Commit, Changes, and File Tree tabs showing files from the selected snapshot.
- [x] Diffs for local files and commits, with line numbers and addition/modification/deletion indicators.
- [x] File history, rename tracking, and blame/timeline.
- [x] File menus for copying, exporting, opening, external diffs, and protected restoration.
- [x] Resizable panels with dimensions saved in the browser.
- [x] Context menus, aliases, and repository/workspace colors.
- [x] Hybrid refresh using local change notifications and a fallback check, preserving the interface when nothing has changed.
- [x] Latest backend validation at this stage: 883 passing tests, 98.94% line coverage, and 95.16% branch coverage.
- [x] Frontend validation at this stage: 1,117 passing tests, 99.95% line coverage, and 98.18% branch coverage, with every file meeting its configured thresholds.

### Milestone 4 — Basic single-repository workflow (validated)

- [x] Open/add an existing repository and clone a remote repository.
- [x] Initialize a new Git repository through the interface.
- [x] Staged/Unstaged trees, Ctrl/Shift multiselection, and Stage/Unstage for files/folders.
- [x] Stage/Unstage selected hunks and individual lines.
- [x] Commit with a subject/body, Amend, and Commit and Push.
- [x] Protected discard for files/hunks/lines and menu-based .gitignore editing.
- [x] Create, rename, delete, and switch local branches.
- [x] Check out remote branches with tracking and delete remote branches.
- [x] Set/remove upstream and perform fast-forward operations.
- [x] Create worktrees from local/remote branches.
- [x] Create annotated tags, inspect details, publish tags, and delete local tags.
- [x] Add and edit remotes, rename a remote, and test its URL connection.
- [x] Remove a configured remote through the interface.
- [x] Individual Fetch, Pull, and Push operations, including tag options and force push with lease.
- [x] Open an external Pull Request form for recognized providers.
- [x] List, add, update, move, and remove submodules through Git.
- [x] Open repositories/submodules in a console, File Explorer, and a compatible installed editor.
- [x] Single-step forms for the updated operations, with no additional confirmation for branch switching or regular commits.
- [x] Account identification field and contract prepared in the remote editing dialog.
- [x] Profile management with Git identity and authentication through the machine's Credential Manager/SSH configuration.
- [x] Publishing profiles by context: workspace settings take precedence over repository settings; global configuration is the fallback when no specific profile is assigned.
- [x] On authentication/permission failure, offer another registered profile or access to new profile registration without automatically retrying the operation.
- [x] Consolidate and validate the complete individual workflow with the required tests and coverage (validation confirmed by the user on December 1, 2026).

### Milestone 5 — Integration and recovery (validated)

- [x] Save a named stash with selected files, list, apply, rename, export as a patch, and delete stashes.
- [x] Save an individual Snapshot without removing local changes or altering the original Stage.
- [x] Merge with default, no-fast-forward, fast-forward-only, and squash modes.
- [x] Standard rebase with optional autostash.
- [x] Interactive rebase with reordering/actions, commit inspection, dependent branch updates, and optional backup.
- [x] Commit checkout, cherry-pick, and revert.
- [x] Soft/mixed/hard reset, reword, edit, squash/fixup, and commit dropping.
- [x] Conflict resolution and controls to continue/abort pending operations.
- [x] Preflight checks, state tokens, and localized messages for failures and partial results.
- [x] Consolidate integrated validation of recovery, conflict, and partial failure scenarios.

### Milestone 6 — Batch operations

- [x] Repository selection and the visual structure of batch operation shortcuts.
- [x] Fetch All / Fetch selected repositories.
- [x] Pull All / Pull selected repositories.
- [x] Push All / Push selected repositories.
- [x] Checkout All / Checkout selected repositories.
- [x] Preflight checks and per-repository operation review within the batch.
- [x] Per-repository results, partial success, and controlled continuation after failures.
- [x] Context-specific execution order, with draggable Cards and arrows in List view, saved in the browser.
- [x] Manually validate applicable batch scenarios using two test repositories.
- [x] Confirm tests and coverage for the final frontend fixes.

### Milestone 6.5 — Accounts and authentication by context (completed and validated)

- [X] Connect and list repositories using two GitHub accounts and one Azure account already connected by the user.
- [X] Cancel the GitHub dialog before/after generating a code without registering another account.
- [X] Simulate a browser-to-backend network failure during login (Offline in the tab only), show an error without registering/retrying, and restore the connection. Additional backend-to-provider outage validation was included in the user's acceptance.
- [X] Use a temporary HTTPS profile associated with an account, verify the effective identity in the Teste workspace, and Fetch GitCosmosTest1 without a displayed error; restore the original assignment and remove the temporary profile.
- [X] Explicitly select the machine configuration in the test workspace, with a visible change in the effective identity.
- [X] Account text in pt-BR/es/en, Light/Dark switching, and circular Gravatar profile photos with source information and a link.
- [x] Existing foundation: author/authentication profile registration and assignment by workspace or repository, with recovery after permission failures.
- [x] Manage accounts separately from author profiles: provider, server, username, connection status, and account/profile association.
- [x] Validate/authenticate accounts using personal/API tokens, update credentials, disconnect, and remove local registrations, starting with GitHub and Azure DevOps; distinguish local disconnection from provider-side revocation.
- [x] GitHub.com browser login through Device Flow, with a temporary code, cancellation, and reconnection of the selected account; access and refresh tokens remain in the Windows vault, with renewal before use when necessary.
- [ ] Future enhancement, outside the acceptance scope of 6.5: OAuth login for Azure DevOps and other providers depends on application registrations and provider-specific flows, without blocking token/SSH use.
- [x] Include GitHub Enterprise, GitLab/GitLab Server, Bitbucket/Bitbucket Server, and Gitea, respecting each service's authentication and address.
- [x] List, search, and paginate repositories accessible to an account, with cloning through the selected account.
- [x] Check account status and offer configurable notifications for connection failure/recovery every 5/15/60 minutes, disabled by default, without reload or fetch. These are not issue/PR notifications.
- [x] Manage SSH keys: discover/list pairs, generate Ed25519 keys without a passphrase with explicit consent, copy the public key/path into a profile, and diagnose the agent; validate Git connectivity during operations. Passphrase-protected keys require an already loaded agent.
- [x] Store tokens and secrets in the operating system's secure storage, never in SQLite, persistent browser storage, persisted URLs, or logs; do not automatically import accounts from other clients.
- [x] Apply the selected account to actual HTTPS/SSH authentication across all paths: clone, fetch, pull, push, tags, remotes, submodules, and batch operations, including compound operations.
- [x] Preserve **workspace → repository → machine** precedence, including when a workspace explicitly selects the machine configuration; outside a workspace, use the repository profile without implicitly choosing a workspace.
- [x] Prevent silent fallback to another account when a specific account is associated with a profile; show the effective account/profile and offer a correction when authorization is missing. Older HTTPS profiles without an account association retain the machine's Credential Manager, explicitly indicated in the form.
- [x] Allow explicit or inherited names/emails in workspace/repository dialogs; show global values as read-only when used, distinguishing authorship from authentication.
- [x] Preserve context when selecting another account/profile or registering a new one after a failure, without automatically repeating operations or completed steps.
- [x] Validate two accounts on the same provider and repositories with different permissions; the same repository in two workspaces must use their respective accounts without overwriting permanent configuration or interfering with concurrent operations.
- [x] Validate HTTPS/SSH authentication, expired/revoked credentials, missing permissions, cancellation, partial results, profile isolation, and secret removal from diagnostics.
- [x] Consolidate unit tests, minimum coverage of 95%, and manual validation before moving to Milestone 7.

### Milestone 7 — Execution and observability (completed)

- [x] Request/process cancellation and stale-response handling in implemented individual workflows.
- [x] Mutation locking by shared Git directory, including across worktrees/workspaces.
- [x] Request logs, correlation, and Git failure classification; diagnostics are bounded and credentials are removed before display.
- [x] Tests for failures, changed state, cancellation, and file preservation in implemented workflows.
- [x] Local change monitoring with FileSystemWatcher and long-polling notifications.
- [x] Basic SignalR registration in the backend.
- [x] SignalR hubs/events for operation tracking, reconnection, and recovery queries without repeating commands.
- [x] Operations panel with a backend queue, per-repository progress, and results.
- [x] Execution history in SQLite, paginated queries, and retention of up to 500 completed executions for up to 30 days; safe metadata only.
- [x] Batch cancellation, stopping after in-flight commands, and parallelism from 1 to 3 repositories, globally limited to 3 batch executor processes.
- [x] Functional validation in Chrome of sequential/parallel execution using the two test repositories, stop/continue, cancellation, failures, stale reviews, reload, reconnection, restart, and benchmarking. Backend tests for global limits, retention, and expiration passed in the manual log from December 9, 2026.
- [x] Local benchmark with timings for reading status, references, and up to 100 commits, a copyable report, and summary/detailed diagnostics without paths, Git output, or credentials.
- [x] Run the backend suite: 1,314 passing tests, 99.05% line coverage, and 95.40% branch coverage, according to the manual log from December 9, 2026.
- [x] Run the frontend suite: 144 files and 1,695 passing tests, according to the manual log from December 9, 2026.
- [x] Confirm frontend tests and minimum coverage of 95% after adding reconnection, cancellation, batch reconciliation, and benchmark scenarios. Final approval was reported by the user on December 9, 2026, including the additional tests.

### Milestone 7.5 — Unified workspace and new batch operations (completed and validated)

- [x] Unified history: list loaded commits from workspace repositories chronologically, identify the source of each entry, and provide filters and independent pagination; do not imply ancestry relationships between independent repositories.
- [x] Open details of the selected commit in this screen, reusing the respective repository's Commit, Changes, and File Tree views.
- [x] Unified local changes: group files by repository, identify conflicts, and separate Staged/Unstaged, preserving selection and scroll position when nothing changes.
- [x] Display the selected file's diff and allow Stage/Unstage by file, hunk, or line, with multiselection and discard review matching existing individual workflows.
- [x] Batch Commit in this screen: choose repositories and use a shared or individual message, respecting each repository's Stage and reporting the SHA and result of each commit.
- [x] Batch Stash in this screen: save changes with shared or individual messages and apply explicitly selected entries per repository, preserving choices to keep/remove the stash after success and conflict/failure diagnostics.
- [x] Batch Merge in this screen: select a source and strategy per repository, show the current branch as the destination, review predicted conflicts, and route actual conflicts to the existing resolver. Use Checkout before review when a different destination is needed.
- [x] Batch Rebase in this screen: select a base per repository, run preflight checks for each operation, and allow individual recovery with Continue/Abort when needed.
- [x] Batch tag creation in this screen: define a name, message, and target reference per repository, with optional shared values and remote publication only when explicitly requested.
- [x] Reuse selection, execution order, per-repository review, and the Milestone 7 executor, displaying progress, diagnostics, and results in this screen and the operations panel.
- [x] Preserve the effective workspace profile, locks, and per-repository state revalidation; handle partial failures, cancellation, and lost responses without repeating mutations or automatically undoing completed operations.
- [x] Validate functional scenarios with different histories, branches, and remotes, conflicts, context profiles and explicit alternatives, workspaces containing multiple repositories, accessibility, pt-BR/es/en, and Cosmic Dark/Light.
- [x] Have the user manually rerun suites and check minimum coverage for the final fixes. Approval confirmed on December 10, 2026.

### Milestone 8 — Settings center, preferences, and navigation (completed and validated)

- [x] Organize general settings into sections/cards; expand workspace and repository dialogs, indicating the source and inheritance of each value.
- [x] Keep Git actions and view controls in dedicated menus; settings gears use a subtle, accessible animation that respects reduced motion without shifting page content.
- [x] Centralize shortcuts to open, initialize, and clone; implement quick search for repositories, workspaces, and commands.
- [x] Define and implement internal tab navigation, opening/closing, and tab restoration, without confusing closing a tab with removing a registration.
- [x] Configure default folders for repository discovery and clone destinations.
- [x] Configure diff fonts, optional addition/deletion signs (disabled by default), syntax highlighting, and tab width.
- [x] Configure topological/date ordering, change indicators, compact labels, and space substitution in branch names.
- [x] Configure subject length, a column guide, and message spell checking; global/context-specific templates and a Signed-off-by option.
- [x] Explicitly read/edit the global Git identity, distinguish it from context profiles, and offer avatar settings.
- [x] Configure external diff/merge tools and the default shell, with validated paths and arguments, preserving already detected tools.
- [x] Configure global and context-specific issue links.
- [x] Add controls for local changes/all commits, locating HEAD, hiding details/tags/stashes, collapsing merges, and filtering the active branch while preserving selection and scroll position.
- [x] Configure the main branch and a no-fast-forward merge preference per context.
- [x] Integrate automatic fetch preferences with the Milestone 7 executor, separately from local monitoring and without implicitly performing publishing mutations.
- [x] Validate persistence, inheritance, pt-BR/es/en, Cosmic Dark/Light, keyboard navigation, and reduced motion, with the required tests and coverage.

### Milestone 9 — Advanced Git operations

- [x] Initialize Git Flow: detect availability and configure production/development branches and prefixes; plan the full feature/release/hotfix lifecycle separately.
- [x] Git LFS: detect availability, configure patterns in .gitattributes, inspect locks, and perform fetch/pull/prune/uninitialization with progress, warnings, and appropriate confirmations.
- [x] Apply patches with selection, preview, validation, and failure handling; preserve existing export functionality.
- [x] Guided bisect with good/bad revision selection, tracking, results, and completion.
- [x] Display Reflog and unreachable commits, distinguishing events from regular history.
- [x] Query first-parent history with consistent pagination and graphs, in addition to existing visual merge collapsing.
- [x] Configure submodule updates after checkout and publishing after commit as explicit options, without automatic retries and with results for each step.
- [x] Cloning: choose the initial branch and include submodules, with new dialogs implemented in this milestone. Visual reference: **Cosmic Dialog System v3**, **Clone repository** operation; reuse the foundation in `src/frontend/src/shared/components/cosmic-dialog`.
- [x] Review Merge/Rebase strategies for Pull; retain fast-forward-only behavior until then.
- [x] Review Fetch with Prune and all remotes; do not enable it ahead of this milestone.
- [x] Configure tag inclusion during fetch.
- [x] Automatically expand Branches when expanding a repository in the sidebar, while allowing the user to collapse it.
- [x] Validate advanced workflows, missing dependencies, cancellation, conflicts, and partial effects with the required tests and coverage.

### Milestone 10 — Statistics and visual exploration

- [x] Statistics by period: commits per month/contributor, totals, and participation, with defined filters and metrics.
- [x] Optional workspace aggregation, distinguishing repositories and avoiding duplicate shared commits.
- [x] Navigable treemap with a selected reference, an explicit block metric, and integration with file history/authors; do not replace the existing File Tree.
- [x] Validate large repositories, performance, empty states, cancellation, and visualization accessibility, with the required tests and coverage.

### Milestone 11 — v0.1.0 distribution

- [x] Development, folder architecture, execution, and test documentation in the README.
- [x] Production frontend build and integrated execution with the backend.
- [x] Windows packaging and a self-contained build with the .NET runtime included.
- [x] Installation/distribution workflow for end users.
- [x] Detect, select, and validate the Git installation used by the application.
- [x] Architecture diagrams and final release documentation.
- [x] Validate unit tests with the required 95% coverage and distribution integrity checks.
- [x] Validate in-app shutdown, automatic ports, app-window startup, icons and settings notifications with the required tests and coverage.
- [x] Validate quitting when the dedicated application window closes, without affecting page reloads or personal browser windows.
- [ ] Final MVP acceptance, installation, and updates.
- [ ] Publish v0.1.0.

### Additional scope and exclusions

- [ ] Optional OpenAI integration for commit message suggestions: a future substage with explicit consent to send data, a data preview, and secure credential storage, without delaying the Git account priority of 6.5.

### Post-MVP enhancements

- [ ] v0.2: export/import workspaces as portable JSON and share settings without mandatory local paths.
- [ ] v0.2: branch profiles.
- [ ] v0.3: snapshots of repository sets, SHA tracking, and protected restoration of the set.
- [ ] v1.0: polish, stability, and documentation for the stable release.
- [ ] Evaluate optional collaboration, synchronization, and cloud features after the MVP.
