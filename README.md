# Second Moon

<p align="center">
  <img src="frontend/public/brand/second-moon.png" alt="Second Moon icon" width="96" />
</p>

Your personal research agent.

Work from a paper or an idea to analysis scripts, experiments and research outputs in the same project. Second Moon reads and edits real files, runs local tools and saves results in your project folder, turning conversations into work you can inspect and reuse.

[中文说明](README.zh.md) — [Download](#download) — [Get started](#get-started) — [Run from source](#run-from-source) — [Data and background work](#data-and-background-work)

## What you can do

- **Understand a research project**: review documentation, code and materials, identify research goals and decide what to test next. Keep separate conversations for different projects and reopen past sessions to continue working.
- **Read papers and explore literature**: extract PDF text with page references and find publication titles, authors, DOIs and source links to support your notes and evidence review.
- **Analyze data and run experiments**: inspect data, write or revise scripts, execute local commands and save results and charts in the project. Project environments such as Python, R and Julia must be installed separately.
- **Collaborate during execution**: follow streaming answers and tool results, steer an active task, queue a follow-up or stop the current turn. Run lengthy commands as independent jobs, inspect their status and recent logs, and cancel them separately.
- **Inspect and edit outputs**: browse files, edit text and code, and preview PDFs and images. Responses support Markdown, tables and mathematical notation. The editor detects changes made by other programs before saving.
- **A partner that stays with you**: Second Moon is warm but honest about evidence and never tells you what you hope to hear. When it learns your name, field or deadlines it proposes remembering them, and nothing is used until you confirm. Edit or delete memory at any time.
- **Follow-up without being asked**: when a background run it started ends, it comes back to report and suggest a next step (that turn is read-only; you decide). Turn on a daily research brief, and get system notifications while the window is in the background.
- **Build a research history**: save questions, hypotheses, evidence, experiments, decisions and next steps, and retrieve them across sessions. Each turn leaves an explicitly unreviewed Agent handoff.
- **Inspect sources and execution**: fingerprint local sources and artifacts with SHA-256, match PDF excerpts against a specific page, and detect file changes. Files created or changed by shell commands and background jobs are registered with the execution that produced them. Research notes stay separate from app-recorded events, and the full history exports as JSON.
- **Safeguard data and restore**: mark raw data and other paths as protected so the agent can only read them; deleting, installing packages, uploading and admin commands wait for your approval; a checkpoint is saved before every turn that may change files, and restoring one can itself be undone.
- **Write reports**: draft a weekly report or group meeting outline from recent research records, with every conclusion citing a record ID; citations of records that do not exist are rejected.
- **Schedule ongoing research**: set up recurring tasks, such as finding new papers and updating literature notes. Every run creates a conversation so you can inspect its process and results.

## Download

Download the installer for your system from the **[latest release](https://github.com/sihuangtech/sk-research-agent/releases/latest)**:

| System | File |
| --- | --- |
| macOS (Apple silicon) | `…_macos_arm64.dmg` |
| macOS (Intel) | `…_macos_x64.dmg` |
| Windows 10/11 | `…_windows_x64-setup.exe` |
| Debian / Ubuntu | `….deb` (`x64` or `arm64`) |
| Fedora / openSUSE | `….rpm` (`x64` or `arm64`) |
| Other Linux | `….AppImage` (`x64` or `arm64`) |

- **macOS**: open the DMG and drag Second Moon to Applications. The app is signed and notarized by Apple. The `.pkg` installer also installs the `secondmoon` terminal command.
- **Windows**: the installer is not code-signed. If SmartScreen appears, choose *More info → Run anyway*. You can pick the installer language and folder.
- **Linux**: install the package with your package manager, or make the AppImage executable and run it. Install `bubblewrap` to enable the command sandbox.

## Get started

1. Open the app, choose **Open project**, and select an existing research folder.
2. Open **Settings → Accounts & models**, choose a provider, then use its account sign-in or API-key option. For plan keys, choose the matching plan and region. Connect, select a model and test the saved configuration.
3. Create a research session, select a model and describe your task. Press `⌘ / Ctrl + Enter` to send.
4. Open **Materials & tools** for files, research, jobs and other project tools. Drag the divider to read beside your conversation; **Return to conversation** takes you back on a narrow window.

PDF citations open at the cited page. Select text and choose **Ask Second Moon** to attach the excerpt, path and page to the current chat draft. You can inspect or remove the reference before sending. Alternatively, choose **Record as evidence**, add a title and description, and save to check the excerpt against the cited page. **Recent runs involving this file** shows recorded runs for that project path and links back to their chat, when available; a match does not mean the file is unchanged.

Second Moon remembers your project, chat, last file and PDF page. Unsent chat drafts and unsaved text edits survive navigation within the window but are not written to navigation preferences. Save important edits before quitting.

In **Research**, add entries with sources and links to earlier work, or add a revision while preserving the original. Open local source files, check whether their fingerprints have changed, and export entries, revisions and execution events. The Agent can save and search entries through research tools; new turns receive relevant entries and recent project progress. Records are isolated by project.

Try a task such as:

> Read the project documentation and existing scripts. Summarize completed work and identify the questions that still need to be tested.

> Inspect the CSV files in data, report missing values and outliers, write a reproducible analysis script, save charts to figures, and record the commands you actually run.

> Read the methods section of this PDF. Include page references and list the data, parameters and steps needed to reproduce the experiment. Separate anything the paper does not establish.

The agent can change files and execute local commands. Start with a separate project to become familiar with its behavior, and keep backups of important materials.

## Accounts and models

Connections are grouped by provider: OpenAI offers ChatGPT sign-in and an API key; Kimi groups account login, Coding Plan keys and Moonshot API access. A Coding Plan is a billing arrangement, not a separate authentication method. Providers with a single connection option open directly.

- **Account sign-in**: ChatGPT, GitHub Copilot and Kimi Code use the installed Pi SDK's sign-in routes and the system browser. Each connection has its own credentials. SDK support is not a guarantee of account eligibility or provider endorsement.
- **Plan keys**: Z.AI/GLM, Kimi Code, MiniMax, Alibaba/Qwen and Xiaomi MiMo. [Qwen Token Plan](https://docs.qwencloud.com/token-plan/overview) has separate Individual and Team entries for mainland China and international accounts; use the corresponding key. [Xiaomi MiMo](https://platform.xiaomimimo.com/token-plan/) has distinct mainland China, Amsterdam and Singapore endpoints.
- **OpenCode Go**: use your Go workspace key with the selected model's Go endpoint. Second Moon never switches to Zen, but OpenCode itself may charge workspace credits when the allowance runs out if **Extra Usage** is enabled (on by default for Go Teams). Review it in [OpenCode Console](https://opencode.ai/docs/console/go/).
- **Poe points**: paste your [Poe API key](https://poe.com/api/keys). The [Poe API](https://creator.poe.com/docs/external-applications/openai-compatible-api) uses the key owner's points (subscription or add-on points), not a direct vendor API balance. This is not browser OAuth. The suggested models come from [Poe's tool-calling guide](https://creator.poe.com/docs/external-applications/tool-calling).
- **API access**: OpenAI, Anthropic, Google Gemini, DeepSeek, xAI, OpenRouter, Mistral, Groq, Moonshot, Alibaba, Z.AI, MiniMax, SiliconFlow, Volcengine and MiMo, plus custom compatible endpoints.
- **Local servers**: Ollama, LM Studio and custom endpoints. Start the model server yourself before connecting.

ChatGPT uses [OpenAI's subscription authorization for local open-source apps](https://developers.openai.com/siwc/token-sharing-open-source), with account-specific model discovery after sign-in. Eligibility and shared limits are controlled by the authorization screen and [ChatGPT usage settings](https://chatgpt.com/settings/usage). Access is not unlimited and never falls back to a paid API key. This app does not reuse Claude, Gemini, Grok or Meta Muse consumer subscriptions or another CLI's login. See [Claude Code's usage rules](https://code.claude.com/docs/en/legal-and-compliance) and [Meta's Muse Code subscription scope](https://dev.meta.ai/docs/muse-code/subscriptions).

A plan's credential may still be called an API key even when usage is covered by a subscription. It must match the selected endpoint. As a conservative product policy, subscription and Coding Plan connections are interactive-only; choose an API or local model for scheduled work. Connection tests consume some quota. Catalogs and capabilities come from the installed SDK/configuration, not live verification of every paid provider account.

Settings separates device preferences (theme, language, notifications, conversation, reading) from accounts and current-project controls (research memory, file safeguards, schedules). Use the search field to locate an option. Set the default for new conversations under **Accounts & models**. File manager access is off by default and requires approval each time. Sign-out removes local credentials only; remote access can be revoked at the provider.

The desktop installation includes the `secondmoon` research CLI. Install the macOS PKG, the Windows setup program, or the native Linux package for your distribution (DEB, RPM or Arch), then open a terminal and run `secondmoon`. No separate Node.js installation is needed. For the macOS DMG or portable Linux AppImage, see the [CLI guide](CLI.md).

## Languages

Choose from Simplified Chinese, Traditional Chinese, English, Japanese, Korean, French, German, Spanish, Brazilian Portuguese and Russian in **Settings → General**. Your choice is saved locally; the first launch follows your system or browser language preferences.

Interface labels, dates, service messages and tray menus update together without clearing your draft. New turns and newly scheduled tasks default to the selected language; you can request another response language in the task. Existing files, user content and past responses retain their original text.

The editor's internal menu language is selected when it first loads. Restart the app to fully update those menus after switching languages. Its current official Brazilian Portuguese pack has no translated strings, so those internal menus remain in English; the app's own Portuguese interface and messages are translated.

## Data and background work

Source materials and generated outputs stay in your chosen project folder. Conversations, memories, job records and model configurations are stored in the local application data directory. API keys, OAuth access/refresh tokens and installation identity are kept separately in the operating system's credential store, without plaintext storage in project files or the configuration database. Settings expose account labels, never tokens.

Online model requests send the relevant prompts, file contents, memories and tool results to your configured provider, which handles model billing. Literature search requires an internet connection. Local models can support offline tasks that do not need external information. There is currently no cloud account service, device synchronization or team collaboration backend.

Closing the window leaves the app running in the system tray. Quitting stops local execution. Stopping a conversation turn does not cancel independently submitted command jobs; cancel those in **Jobs**.

Scheduled work requires the app to be running. Nothing executes while the computer sleeps, is shut down or the app has quit. On restart, an overdue schedule runs once rather than replaying every missed interval. Conversation history can be restored, but interrupted processes and experiments are not automatically restarted.

## Run from source

Install Node.js 24 or later. Desktop development and packaging also require Rust and the [Tauri platform prerequisites](https://v2.tauri.app/start/prerequisites/). From the repository root:

```bash
npm ci
npm run desktop:dev
```

Build a desktop package for your machine:

```bash
npm run desktop:build
```

Packages include Node.js; research scripts still need their own project environments. Use `npm run desktop:preview` on a Mac for a local validation build. Public builds use `npm run desktop:build` on the native target. See the [desktop release checklist](DESKTOP-RELEASE.md) for signing, update behavior and verification. Building does not publish artifacts.

For browser development, run `npm run dev` and open `http://127.0.0.1:5173`. Development data is stored in `.research-data/`. This development interface connects to a service on your machine.

## Current limits

- Scientific claims in notes still need review. Excerpt matching checks text, fingerprints describe capture-time file state, and URLs are not fetched or verified automatically. Each source file is limited to 50 MB.
- Execution events come from actual tool and background-command activity. Shell and job outputs are found by comparing file sizes and modification times before and after (up to 20,000 files compared and 100 registered per run). Records do not capture complete Python/R environments, provide OS-level tamper resistance, or perform automatic statistical review.
- PDF reading extracts text layers, without OCR. Check complex formulas, tables and figures against the original document.
- Literature search provides publication metadata and source links, not a substitute for reading papers and verifying scientific claims.
- Agent shell commands run in the operating system's sandbox where one is available: macOS Seatbelt, or bubblewrap on Linux (recommended by the DEB and RPM packages). There they can change only the project, temporary folders and tool caches, and protected paths stay read-only even for commands the approval rules miss. Approving a flagged command runs it once outside the sandbox. Windows has no command sandbox, and the sandbox can be turned off in Safeguards; commands then run with your user permissions and only the approval rules, which read command text and cannot recognise every risky form, stand in the way. The sandbox does not limit reading or network access. File-editing tools refuse protected paths however the path is spelled, and ask before writing outside the project. Commands you start yourself, and unattended scheduled runs and follow-ups (which refuse actions needing approval), run as before.
- Links in answers never navigate the app window: web pages open in your browser, project files in the reader, anything else does nothing.
- Checkpoints need Git installed. They live in the app data folder, never in the project's own Git, skip files over 20 MB, protected paths and paths the project's `.gitignore` excludes (each checkpoint lists what it left out), and are not created for projects with more than 20,000 files or 1 GB. A checkpoint is not restored while a conversation or background command is running in the project.
- The workbench provides code editing and command logs, without an interactive terminal, managed notebook kernels, remote cluster execution or a full IDE debugger.

## License

[GPL-3.0-only](LICENSE). Third-party dependencies retain their respective licenses.

## Star history

[![Star History Chart](https://api.star-history.com/svg?repos=sihuangtech/sk-research-agent&type=Date)](https://star-history.com/#sihuangtech/sk-research-agent&Date)
