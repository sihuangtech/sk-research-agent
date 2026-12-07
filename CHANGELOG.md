# Changelog

Chinese changelog: [CHANGELOG.zh.md](CHANGELOG.zh.md)

This log follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Versioning and historical reconstruction

- Historical batches are grouped by Git committer calendar date in Asia/Shanghai. All commits on one date form one batch; dates are not appended to version numbers.
- The historical numbers below were reconstructed before the first GitHub Release. They are documentation labels, not claims that matching packages or tags were published. Existing Git commits are unchanged.
- The project remains in initial development (`0.y.z`): features and incompatible rewrites increment MINOR and reset PATCH; compatible fixes, documentation, dependency-only and CI maintenance increment PATCH.
- This pre-1.0 policy is a project convention; SemVer permits an unstable public API during initial development. At `1.0.0`, the public contract will be declared stable: incompatible changes increment MAJOR, compatible features MINOR, and fixes PATCH.
- Changelog entries record versioned change batches; GitHub Release publication is a separate action requiring approval. Published versions and tags must never be silently reassigned.

## 0.13.0 - 2026-12-07

- Run agent shell commands in the operating system's sandbox: Seatbelt on macOS, bubblewrap on Linux. Commands can change only the project, temporary folders and tool caches; protected paths stay read-only even for commands the approval rules miss. An approved command runs once outside the sandbox, and the approval card says so. The sandbox can be turned off in Safeguards. Windows has no command sandbox. DEB and RPM packages recommend bubblewrap.
- Protected paths now hold for the agent's file tools however a path is spelled: absolute, with `..`, through a symbolic link or in different letter case. Writing outside the project asks first.
- Approval rules catch quoted or escaped commands, inline interpreter code that deletes or writes files, commands whose content cannot be checked in advance (`eval`, scripts fed from downloads) and, without the sandbox, changes to files outside the project.
- Links in answers and research records no longer navigate the app window. Web pages open in the system browser, project files open in the reader at the linked PDF page, and other links do nothing. The desktop shell also refuses navigation away from the app.
- Each checkpoint lists the paths the project's `.gitignore` left out. A checkpoint is not restored while a conversation or background command runs in the project.
- The local database records its schema version and upgrades through ordered migrations; a database written by a newer version is not opened.
- Unexpected service errors return a generic, localized message instead of internal details; missing or inaccessible files get their own message. One automation that cannot start no longer holds up the others.
- The `secondmoon` CLI speaks all ten app languages (set `SECOND_MOON_LANGUAGE`) and takes over a profile lock left by a crashed run.
- macOS uses an overlay title bar with native window controls in the workbench header. Settings open as a full page with a way back to the workspace.
- Update i18next 27, react-i18next 18, Monaco 0.58 and the Tauri JavaScript API and plugins to match the native plugins. CI runs Rust tests and Clippy.

## 0.12.0 - 2026-12-06

- Read material beside a chat or give it the main pane. PDF citations jump to the cited page; selected passages can be attached to a draft and removed before sending.
- Resume reading by project, keep unsent messages and unsaved file edits across navigation within the window, and inspect recorded runs involving the current file.
- Localized desktop menus, an in-app About page, a single Windows title bar and native macOS window controls.
- Search device, conversation, reading, account and project preferences. Revealing a project item in the system file manager is off by default and requires approval each time.
- Distinguish account sign-in, plan keys and metered API connections with bundled npm brand icons. Add Poe points, OpenCode Go, Qwen Personal and international MiMo plan regions.
- Add a local research CLI covering questions, literature, experiments, drafting, evidence checks and Markdown export. Experiments and subscription use retain human approval.
- Install the terminal command `secondmoon` with the macOS PKG, Windows NSIS installer or native Linux package (DEB, RPM, Arch). The AppImage offers `--cli` without changing PATH. English and Chinese guides cover interactive and scripted use.
- Use sea-blue themes in the workbench and editor. The sidebar now says “Personal Research Agent” and no longer shows an always-on connection label; About explains what the agent does and what researchers must verify.
- Remove in-app GitHub release polling and its feed configuration. Local previews remain separate from signed public distribution; keep the multilingual Windows NSIS installer.
- Bundle Node, the agent and the CLI and smoke-test the packaged runtime. Organize frontend components by workspace, conversation, reading, research and agent controls.

## 0.11.0 - 2026-11-18

Second Moon now behaves more like a research partner: it follows up, asks before risky actions, keeps checkpoints and drafts reports from evidence.

### Added

- Partner persona: warm and familiar, but honest about evidence. It does not tell the researcher what they hope to hear and never acts as a romantic partner.
- Proposed memories: the agent can propose remembering the researcher's name, field, tools or deadlines with a reason. Proposals stay out of the model context until confirmed in the Memory panel.
- Follow-ups: when a background job the agent started ends, it starts a read-only turn to report what happened and suggest a next step. Subscription and plan connections only notify, because they are interactive-only.
- Daily research brief: a one-click automation that runs every morning at 08:00, reviews the last 24 hours and lists what still needs verification or a decision. It can only read and record.
- Alerts: finished or failed turns and jobs, pending approvals and memory proposals appear as in-app cards and as system notifications while the window is in the background (official Tauri notification plugin).
- Approvals: deleting, installing packages, uploading or sending data, admin rights, piping downloads into a shell and changes near protected paths pause until the researcher allows them once or refuses. Unattended runs refuse such actions instead of waiting.
- Protected paths: files and folders the agent can read but never change with its file tools. They are also excluded from checkpoints and restores.
- Checkpoints: a snapshot of project files before every turn that may change them, kept in a separate Git directory under the app data folder. Restore removes later files, never touches protected paths or files over 20 MB, and first saves the current state so the restore can be undone.
- Safeguards panel for protected paths and checkpoints.
- Reports: weekly reports and group meeting outlines written from recent research records. Every conclusion must cite a record as `[#first 8 characters of its ID]`; citations of unknown records are rejected, and reports never overwrite earlier ones.
- Research cards show the record ID that reports cite, and research search finds records by that ID.

### Changed

- Files created or changed by shell commands and background jobs are found by comparing the workspace before and after, fingerprinted and attached to the execution event; the jobs panel lists them.
- Turns run with a tool profile: full, review (read and record only) or report (review plus saving one report).
- App-initiated prompts appear as short event notes in the conversation; their instructions stay in the model history only.
- Inspector tabs show the icon above the label so all six panels stay visible.

### Verification

- Added tests for risk classification, approval and refusal, protected writes, shell artifacts, checkpoint restore and undo, memory confirmation, report citation checks and read-only follow-ups.
- Walked through the full flow in the browser with a scripted model and a scratch project: memory proposal, approval of a deletion, a background job and its follow-up report, checkpoint restore, a weekly report and the daily brief.
- Not verified: real model behaviour with these prompts, and system notifications in a packaged desktop build.

## 0.10.0 - 2026-11-17

Incompatible change to the local service API; the workbench shows the same information.

### Changed

- Change events now name the areas that changed (overview, session, project files, research records or jobs) instead of sending a bare `change`. The SSE payload is now JSON, and the workbench reloads only the named areas.
- Session snapshots accept `after` and `anchor` and resend only the messages from the last one onward. When the anchor no longer matches, for example after context compaction or a language switch, the full history is sent again.
- `/api/overview` no longer includes jobs. The jobs panel loads logs with the new `GET /api/projects/:id/jobs` only while the panel is open, and refreshes them when that project's jobs change.
- Running jobs save their logs only when new output arrives, at most once a second.

### Fixed

- Long sessions and projects with many jobs no longer slow down while a turn is streaming: the workbench no longer reloads every project, session, job log and the whole conversation each time a token arrives.
- Chat messages parse Markdown and math again only when their own content changes.

### Verification

- Added tests for merging change notices, scoped notices during a turn, partial snapshots with full fallback, and job logs being left out of the overview.
- In an isolated browser run with a streaming test model, a whole turn loaded the overview 3 times; the other 24 session requests carried only the last message. After a full page reload, the messages were identical to the incrementally merged ones. The files, research and jobs panels updated while the turn was still running.

## 0.9.0 - 2026-10-25

### Added

- Add a Research panel for questions, hypotheses, evidence, experiments, decisions, next steps and session handoffs, with linked entries, preserved revisions and full JSON export.
- Add project-isolated cross-session keyword retrieval, budgeted research context and Agent research tools; mark generated handoffs as unreviewed.
- Add SHA-256 source/artifact fingerprints, page-specific PDF/text excerpt matching and source-drift checks; preserve user revision ownership.
- Record app-observed tool and background-command events separately, including exit codes, platform and file snapshots. Recover interrupted state without replaying work.
- Add ChatGPT, GitHub Copilot and Kimi Code account sign-in using Pi's built-in OAuth login and refresh, with isolated keychain credentials, cancellation, timeouts and serialized refresh.
- Add 31 connection presets for subscriptions, Coding Plans, metered APIs and local servers, with native SDK model capabilities.

### Changed

- Replace the API-only dialog with a dark settings center for preferences, accounts/models and privacy/execution.
- Group account and API-key options by provider, with alias search and all 10 languages. Coding Plan describes billing, not another authentication method.
- Keep subscription/plan connections interactive-only as a product policy, disable automatic retries, and stop associated turns/schedules on sign-out. Never fall back silently to another billing method.
- Remove custom ChatGPT authentication and callback handling, supply Pi with a stable installation ID, and uninstall openid-client through the official npm command.
- Synchronize package, frontend, service and desktop versions, and test their consistency.
- Use Second Moon for desktop bundle and installer filenames while keeping the in-app language selection and existing application identifier/data location.

### Fixed

- Restore compatible Tauri Rust/JavaScript dependency series and deduplicate React resolution.
- Reset scroll position and focus when navigating settings.

### Security

- Pin DOMPurify and undici overrides to address audited critical/high advisories.
- Sign-out clears local credentials only; never expose raw OAuth tokens/errors to the renderer.

### Verification

- Add research provenance/history, provider grouping/search, OAuth isolation, cancellation, refresh and request-contract tests.
- Verify Pi's ChatGPT callback exchange and credential persistence with simulated authorization responses, plus local-only sign-out and stable installation identity.
- Local tests and macOS UI checks are not proof of live subscription eligibility or provider quota use.

## 0.8.0 - 2026-10-24

Incompatible runtime replacement during initial development.

### Added

- Adopt Tauri, React, TypeScript, Node.js and the published Pi Coding Agent SDK.
- Add project conversations, tool execution, steering, follow-ups, abort and canonical Pi history restoration.
- Add OS-keychain settings, SQLite business records, scoped memories and recurring research tasks.
- Add Monaco editing, PDF.js previews, paginated PDF text extraction, Crossref search and managed command jobs.
- Add single-instance tray operation and packaged official Node/npm runtime dependencies.
- Add 10-language localization and enforce a 300-line source-file limit in lint, tests and CI.

### Changed

- Introduce Second Moon branding and the research-orbit icon, rename the GitHub repository, and rewrite user guides.
- Center the README logo and add star-history charts.
- Merge the existing Trustabl workflow; its original addition is recorded on 2026-09-30.

### Removed

- Remove the Python/FastAPI/DBOS pipeline, PyInstaller packaging and legacy server deployment without compatibility shims.
- Stop tracking private documentation, competition materials and local legacy assets; retain their local files.

## 0.7.1 - 2026-09-30

CI/security maintenance, without a new product feature.

### Security

- Add the Trustabl GitHub Actions security-scanning workflow; merge into main follows on 2026-10-24.

## 0.7.0 - 2026-09-15

Removal of previous runtime modules during initial development.

### Removed

- Remove previous infrastructure, execution/process helpers, configuration/storage modules, research modules, API routes and workflow initialization.
- This records the deletion itself, not a claim that the intermediate checkout was a complete working release.

## 0.6.0 - 2026-08-27

New interface features plus startup fixes.

### Added

- Add responsive GitHub repository links to the sidebar/mobile footer and Bilibili/Xiaohongshu footer links.

### Fixed

- Allow desktop startup before model configuration is complete.

### Changed

- Add the earlier reconstructed changelog and adjust Markdown lint rules.

## 0.5.0 - 2026-08-26

Incompatible agent/workflow redesign during initial development.

### Added

- Introduce a shared OpenAI Agents SDK runtime and DBOS durable workflows with approvals, resumption and restart recovery.
- Add cloud/desktop execution-location reporting, deterministic run identifiers and runtime tests.

### Changed

- Separate server-executed Web and local desktop behavior, redesign the research workbench, and make cloud model settings read-only.
- Preserve structured-response recovery, update compatible dependencies and standardize Python operations on uv.

### Security

- Disable SDK tracing by default, exclude sensitive payloads unless enabled, and isolate provider secrets from experiment processes and public status.

## 0.4.0 - 2026-07-20

Provider/configuration features.

### Added

- Add environment-driven backend ports, provider configuration and validation improvements, and retry-assisted JSON extraction with tests.

### Changed

- Standardize the package name as sk-agentic-research and update deployment documentation.

## 0.3.0 - 2026-07-19

Desktop and interface features.

### Added

- Add the Tauri desktop shell, packaged Python sidecar, platform icons and English/Simplified Chinese interfaces.
- Add theme switching, desktop navigation and responsive interface improvements.

### Changed

- Rename Papermill to Agentic Research, migrate frontend source to TypeScript, and update dependencies/repository metadata.

## 0.2.0 - 2026-07-18

Incompatible research-workflow rewrite during initial development.

### Added

- Rebuild research work around evidence, falsifiable hypotheses, plans, approval, execution, held-out validation and reports.
- Add FastAPI REST/SSE, modular React pages, run artifacts/logs, process supervision, policy checks, locks and automated tests.
- Add project/deployment configuration and update provider defaults.

### Removed

- Replace the original monolithic agents/orchestrator with domain, infrastructure, research, workflow and API modules.
- Remove automatic heavyweight dependency installation from paper-writing execution.

## 0.1.1 - 2026-06-22

Documentation/dependency maintenance.

### Changed

- Add a dedicated Simplified Chinese README, refresh frontend dependencies and refine ignore rules.

## 0.1.0 - 2026-03-02

Initial prototype baseline.

### Added

- Create the initial FARS ideation, planning, experiment, writing and orchestration agents.
- Add literature/repository search adapters and a unified OpenAI/Anthropic/Google model client.
- Add experiment retries, LaTeX/PDF generation and plots.
- Add the first FastAPI and React/Vite Web interface, live monitoring, Docker and Nginx configuration.

### Changed

- Reorganize source into src/, extract prompt configuration, and introduce ESLint/Tailwind and improved API data handling.
