# git-harvest

English | [日本語](./README.ja.md)

<p>
  <a href="https://www.npmjs.com/package/git-harvest"><img src="https://img.shields.io/npm/v/git-harvest.svg" alt="npm version" /></a>
</p>

Branch and worktree cleanup tool.

## Try it

Preview the cleanup:

```sh
npx -y git-harvest@latest --dry-run
```

```text
Worktrees
  ·  ~/.claude/worktrees/foo   untouched   identical to base, no work
  →  ~/.claude/worktrees/done

Branches
  ·  feature/wip               committed   below the threshold, kept
  →  feature/done
```

## Setup (optional)

`npx -y git-harvest@latest` works on its own, but an alias makes it shorter. It always runs the latest version, so there is nothing to update.

Git alias (call it as `git harvest`):

```sh
git config --global alias.harvest '!npx -y git-harvest@latest'
# or: git config --global alias.harvest '!pnpx git-harvest@latest'
# or: git config --global alias.harvest '!bunx git-harvest@latest'
```

Shell alias (add to `.bashrc` / `.zshrc`):

```sh
alias ghv='npx -y git-harvest@latest'
```

## Usage

```sh
# Remove merged branches (the safe default -- works in a post-merge hook too)
git harvest

# Also remove untouched worktrees (checked out but no work done)
git harvest --untouched

# Also remove worktrees with uncommitted file changes
git harvest --files-changed

# Also remove worktrees/branches with committed work
git harvest --committed
```

Flags combine freely. `git harvest --committed --untouched` removes committed branches plus untouched worktrees.

Or delete everything:

```sh
# Equivalent to --files-changed --committed --untouched --detached
git harvest --yolo
```

`--committed` accepts any scope (`--committed=<scope>`), and `--files-changed` accepts worktree scopes only (`--files-changed=<scope>`). See [Scopes](#scopes-narrowing-the-target) for available scopes.

## Automate (optional)

Add `git harvest` to a post-merge hook and it runs on every merge or pull.

### With [lefthook](https://github.com/evilmartians/lefthook)

Lefthook is language-agnostic and easy to drop into a monorepo. With `lefthook-local.yaml` you can run it only for yourself without affecting teammates.

```yaml
# lefthook-local.yaml
post-merge:
  commands:
    git-harvest:
      run: npx -y git-harvest@latest
      # or: pnpx git-harvest@latest
      # or: bunx git-harvest@latest
```

## How it works

A branch goes through these states:

```text
untouched
  ↓
files-changed  →  committed  →  merged
  ↑
  └─ editing brings it back to files-changed (from any state)
```

Deletion targets for each flag (✓ = deleted):

| stage | risk when deleted | no flag | `--committed` | `--files-changed` |
| --- | --- | --- | --- | --- |
| files-changed | unrecoverable | · | · | ✓ |
| committed | reflog recovery (tedious) | · | ✓ | ✓ |
| merged | fully safe | ✓ | ✓ | ✓ |

The default deletes `merged` only. It is the most conservative choice and safe even in a post-merge hook.

### Scopes (narrowing the target)

| scope | target |
|---|---|
| `worktree` | worktrees on a normal path |
| `claude-worktree` | worktrees under `.claude/worktrees/` |
| `codex-worktree` | worktrees under `$CODEX_HOME/worktrees` (usually `~/.codex/worktrees`) |
| `antigravity-worktree` | worktrees under `~/.gemini/antigravity/worktrees` |
| `grok-worktree` | worktrees under `$GROK_HOME/worktrees` (usually `~/.grok/worktrees`) |
| `branch` | branches |

Thresholds are kept per scope. `--committed` affects every scope; `--committed=claude-worktree` affects only that scope. Combine with commas (`--committed=worktree,branch`) or by repeating the flag.

### Off-ladder (protected by default)

| state | definition | default | delete |
|---|---|---|---|
| `untouched` | clean and no unique commits (identical to base) | kept | `--untouched` |
| `detached` | a worktree with no branch (detached HEAD) | kept | `--detached` |

An untouched branch is just a ref identical to base, so it is deleted by default. Worktrees signal intent and are kept, while branches are removed as leftovers. This asymmetry is intentional.

> WARNING: a detached worktree's commits have no branch ref, and removing the worktree deletes its reflog with it, so they are lost permanently (no reflog recovery).

### Status markers

| marker | meaning |
|---|---|
| `✓` | deleted |
| `→` | would delete (dry-run) |
| `·` | kept (reason on the right) |
| `✗` | failed to delete |

```text
Worktrees
  ·  ~/.claude/worktrees/foo        untouched      identical to base, no work
  ·  ~/repo-hotfix                  detached       no branch
  ·  ~/.claude/worktrees/bar        committed      below the threshold (merged), kept
  ✓  ~/.claude/worktrees/done

Branches
  ·  feature/wip                    committed      below the threshold, kept
  ✓  feature/done
```

### Invariants (always protected)

- the main / default worktree
- the worktree on the base branch (`base branch`)
- the worktree of the current working directory (`current`)
- a locked worktree (`git worktree lock`)
- a worktree with a running agent session (`session running`)
- the current HEAD branch (`current HEAD`)
- a branch checked out in a surviving worktree (`checked out`)

### Worktree decision flow

Decision tree at the default threshold (merged). Each keep node shows which flag would override it; invariants cannot be overridden.

```mermaid
flowchart TD
    Start([evaluate worktree]) --> Main{"main / default<br/>worktree?"}
    Main -->|Yes| KeepMain[keep<br/>not displayed]
    Main -->|No| Current{"current cwd<br/>worktree?"}
    Current -->|Yes| KeepCurrent["·  current"]
    Current -->|No| Base{"base branch<br/>checked out?"}
    Base -->|Yes| KeepBase["·  base branch"]
    Base -->|No| Locked{"git worktree<br/>lock?"}
    Locked -->|Yes| KeepLocked["·  locked"]
    Locked -->|No| Running{"running<br/>agent session?"}
    Running -->|Yes| KeepRunning["·  session running"]
    Running -->|No| Detached{"detached<br/>(no branch)?"}
    Detached -->|Yes| KeepDetached["·  detached<br/>delete: --detached / --yolo"]
    Detached -->|No| Files{"uncommitted<br/>changes?"}
    Files -->|Yes| KeepFiles["·  files-changed<br/>delete: --files-changed / --yolo"]
    Files -->|No| Untouched{"untouched?<br/>no unique commits + clean"}
    Untouched -->|Yes| KeepUntouched["·  untouched<br/>delete: --untouched / --yolo"]
    Untouched -->|No| Merged{"merged?"}
    Merged -->|No| KeepCommitted["·  committed<br/>delete: --committed / --yolo"]
    Merged -->|Yes| DeleteMerged["✓  delete<br/>(merged = default)"]
    classDef keep fill:#f5f5f5,stroke:#9e9e9e,color:#424242
    classDef delete fill:#eeffc4,stroke:#C0FF39,color:#000
    class KeepMain,KeepCurrent,KeepBase,KeepLocked,KeepRunning,KeepDetached,KeepUntouched,KeepFiles,KeepCommitted keep
    class DeleteMerged delete
```

Branches follow the same idea (current HEAD → checked out → classification), and by default only branches already in base (in-base) are deleted.

### Agent worktrees

Each supported agent's managed worktrees map to its own scope in [Scopes](#scopes-narrowing-the-target), follow the same stage thresholds as normal worktrees, and can be targeted individually (e.g. `--committed=claude-worktree`). When a running session or non-archived conversation matches a worktree, git-harvest protects it as `session running`. If a session file or database is missing or unreadable, that check is skipped and normal stage classification applies. For Antigravity, a missing or unreadable annotation file is treated as non-archived so the worktree stays protected.

| agent | scope | session source | `session running` condition |
| --- | --- | --- | --- |
| [Claude Code](https://claude.ai/code) | `claude-worktree` | `~/.claude/sessions/<pid>.json` | `cwd` inside worktree + live process (`kill -0 pid`) |
| Codex app | `codex-worktree` | `$CODEX_HOME/state_*.sqlite` (default `~/.codex/...`) | non-archived user thread with `cwd` inside worktree |
| Antigravity | `antigravity-worktree` | `~/.gemini/antigravity/conversation_summaries.db`, `~/.gemini/antigravity/annotations/<conversation-id>.pbtxt` (archival status) | non-archived, non-killed root conversation with `workspace_uris` inside worktree |
| Grok Build | `grok-worktree` | `$GROK_HOME/active_sessions.json` (default `~/.grok/...`) | `cwd` inside worktree + live process (`kill -0 pid`) |

For Claude Code, only a live local process is checked; Remote Control's iPhone status (Connected / Disconnected / Archived) is not distinguished. Conversation history (`~/.claude/projects/<encoded-cwd>/<session-id>.jsonl`) remains after a worktree is deleted, so `claude --resume <session-id>` resumes where you left off.
