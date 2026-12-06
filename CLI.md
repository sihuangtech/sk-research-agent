# Second Moon research CLI

[简体中文](CLI.zh.md)

`secondmoon` keeps a research question, its evidence, experiment runs, and manuscript drafts in one persistent session. You can preview a stage without a model or an account. Running it uses the connection you select.

## Install on a Mac

Use the **PKG installer** to install both the desktop app and the terminal command. If you have the **DMG** instead, drag **Second Moon.app** into **Applications** and launch it once. The app registers the command if a suitable directory on your PATH is writable. On a managed Mac where it cannot do that, use the PKG and follow Installer’s permission prompt. Neither route requires a separate installation of Node.js or changes to your shell configuration. The command uses the runtime inside `/Applications/Second Moon.app`, so leave the app there.

Open Terminal and try:

```sh
secondmoon --help
secondmoon stages
secondmoon pipeline  # Preview the sequence offline; no model call or charge.
```

The command is **`secondmoon`**, one word. The CLI has its own profile; an account you connected in the desktop app will not automatically appear here.

## Install on Windows

Run the Windows **NSIS setup installer** and choose an installation folder. It installs `cli\secondmoon.exe` and adds only the `cli` subfolder to the **current user’s PATH**. The launcher uses the Node runtime in that same installation; you do not need to install Node separately or change PowerShell’s execution policy.

After setup, open a **new PowerShell or Command Prompt** and run `secondmoon --help`. If Windows Terminal was already open, close all its windows before reopening it: a new tab can inherit the old PATH.

```powershell
Get-Command secondmoon -All   # Show which command PowerShell resolves.
secondmoon stages             # List stages without making a model request.
```

If an older command with the same name takes precedence, leave it in place and call this installation explicitly, for example `& 'D:\Apps\Second Moon\cli\secondmoon.exe' --help`. Substitute the actual folder you selected. A manually copied folder is not registered on PATH; keep the whole installation together rather than copying just the launcher. Uninstall removes only the PATH entry added by setup.

## Install on Linux

Install the native package for your distribution (DEB, RPM, or Arch package). The package manager installs `/usr/bin/secondmoon` alongside the bundled runtime. From any directory, run `secondmoon stages`. Neither a GUI launch, a separate Node installation nor a shell profile change is needed. Uninstalling the package removes its command.

An AppImage is portable: downloading it does not register a system command. Run the executable by path, for example `./Second-Moon.AppImage --cli stages` (substitute the actual filename). For a plain `secondmoon` command immediately after installation, choose the native package.

## Connect a model

In a terminal, type **`secondmoon`** with no arguments to enter the interactive research prompt. It stays open until you type `/exit` or press Ctrl+D. Start with `/help` or `/stages`; neither starts a model call. Use `/project <directory>` and `/use <connection UUID>` to choose the workspace and model connection, then type a research question. The prompt asks before sending it. Follow-up questions stay in the same session; `/sessions` and `/resume <session UUID>` let you continue a previous one. In scripts or redirected input, use explicit subcommands; with no arguments the CLI prints help and exits.

Run `secondmoon catalog` to see the available presets. Choose a **connection method**, not just a brand: a subscription, a plan-specific API key, prepaid credits, and a metered API account can have different allowances. Second Moon does not silently switch from one to another.

| Method | Example | What to expect |
| --- | --- | --- |
| Local server | `secondmoon connect --preset ollama --model qwen3:8b --name "Local research"` | Ollama must already be running and have that model. The CLI does not download it. |
| Subscription sign-in | `secondmoon connect --preset chatgpt` | Complete authorization on the provider’s website. If it expires or you cancel, retry with `secondmoon login --provider UUID`. |
| API key | `secondmoon connect --preset openai-api --model MODEL_ID` | Enter the key at the hidden prompt. For a plan-specific key, choose the matching preset from the catalog. Use a model ID available to that account. |

Run `secondmoon providers` to see connection IDs. After signing in, use `secondmoon models --provider UUID` to list the account’s models and `secondmoon model --provider UUID --model MODEL_ID` to select one. Replace `UUID` with the full ID printed by the CLI.

Keys are stored through the operating system’s credential store. For scripted setup you may explicitly supply `SECOND_MOON_KEY` through your environment. Do not put a secret in command-line arguments, shell history, project files, or a research prompt.

## Run a research session

Use an existing project directory containing material you are allowed to work with. Replace the connection UUID with one from `secondmoon providers`. These examples stop after the plan so you can review the proposed experiment before it runs.

**Linux or macOS terminal (bash or zsh):**

```sh
PROJECT='/absolute/path/to/my-study'
PROVIDER='replace-with-the-full-connection-UUID'
TASK='Compare missing-value methods on the project dataset. Use only local data, spend at most five minutes on each experiment, and install nothing.'

SESSION=$(secondmoon start --project "$PROJECT" --provider "$PROVIDER")
secondmoon pipeline --session "$SESSION" --task "$TASK" --through plan --run
secondmoon status --session "$SESSION"
```

**Windows PowerShell:**

```powershell
$PROJECT = 'C:\Research\My Study'
$PROVIDER = 'replace-with-the-full-connection-UUID'
$TASK = 'Compare missing-value methods using only project data. Install nothing.'
$SESSION = (secondmoon start --project "$PROJECT" --provider "$PROVIDER").Trim()
secondmoon pipeline --session "$SESSION" --task "$TASK" --through plan --run
secondmoon status --session "$SESSION"
```

The stages are `direction → literature → plan → experiment → draft → final`. Literature search can retrieve publication metadata; that is not the same as reading the paper. Outside the experiment stage, the workflow uses tools for reading, searching, and recording research, not for executing shell commands.

In an interactive terminal, each stage shows the project, model connection, and billing method before you type **`run`** to send it. The experiment stage also shows each shell command or background experiment command and asks you to enter its full approval ID. Pressing Enter without that ID refuses the action and pauses the workflow. **This is not an OS sandbox.** Check each command against your data permissions and budget; run untrusted projects in an isolated environment.

Without an interactive terminal (TTY), local and API connections can run the non-experiment stages, for example through `plan`. Experiments and subscription/plan connections require a person at the terminal. Allocating a pseudo-terminal is not a substitute for someone reviewing approvals.

## Record evidence, resume, and export

Record a source from your project. For a PDF quotation, supply the correct page and an exact excerpt; replace the placeholders with text from your own paper.

```sh
secondmoon evidence --session "$SESSION" --source 'materials/paper.pdf' --page 3 --quote 'Exact words on page 3' --title 'Source for the baseline' --note 'Why this passage matters to the study'
secondmoon audit --session "$SESSION"
secondmoon pipeline --resume --session "$SESSION" --task "$TASK" --run
secondmoon export --session "$SESSION" --output 'manuscript-for-review.md'
```

- **Audit:** The output distinguishes matched quotations, file snapshots, and link-only references, and lists recorded executions, exit codes, and artifacts. Entering `final` requires at least one registered local source that still matches its recorded fingerprint. An unchanged hash does not validate a conclusion, and a zero exit code does not prove an experiment was sound.
- **Resume:** `secondmoon sessions --project "$PROJECT"` lists saved sessions. `pipeline --resume` skips stages whose history contains a completed assistant reply. Rerunning an upstream stage invalidates later stages for resume purposes. If history was compacted or edited, inspect `status` and specify `--from` explicitly. Previous approvals do not carry over.
- **Run just one stage:** `secondmoon stage literature` previews its instructions. Add `--session "$SESSION" --task "$TASK" --run` to run that stage. Interrupt an active workflow with Ctrl+C. When attached to a separately running service, `secondmoon stop --session "$SESSION"` in a second terminal also stops that session and its background experiments, not other sessions.
- **Export:** Only assistant text from a draft or final stage is treated as manuscript text. The export includes evidence and an execution trail. Omit `--output` to print it; otherwise use a new, project-relative `.md` filename in an existing directory. The CLI will not overwrite an existing file or write into a protected path. The result is a candidate for human review, not a publication-ready finding.

## Profiles and local services

The default CLI profile is `~/.second-moon/cli`, separate from the desktop database and credentials. The CLI runs the research service inside its own process: it opens no listening port, starts no scheduler, and writes no service access token to disk. To create another profile, point `SECOND_MOON_CLI_HOME` to a new, empty private directory. Never point it at the desktop app’s data. Only one service command can use a CLI profile at a time. A hard kill may leave a `.active` lock: check that its PID is no longer running and that the profile has no active jobs before removing the lock.

If you **started and control a separate local service**, set `SECOND_MOON_URL` to its explicit numeric loopback address and port, such as `http://127.0.0.1:4019`, and provide its matching `AGENTIC_TOKEN`. The CLI does not follow redirects or manage that service’s lifecycle. Its connections, sessions, and research records belong to that service. The CLI never searches for the running desktop app’s temporary bearer token.

The CLI’s prompts and default research instructions are in Chinese. To request model and service responses in a supported language, set `SECOND_MOON_LANGUAGE`, for example to `en`; this does not translate your source material.
