import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Flags } from "./types";
import pkg from "../package.json" with { type: "json" };
import { cleanupBranches } from "./branch/cleanup";
import { helpText } from "./flags/help";
import { parseFlags, parseSubcommand, UsageError } from "./flags/parse";
import { resolveBase } from "./resolve-base";
import { bold, dim } from "./ui/color";
import { logo } from "./ui/logo";
import { statusLine, summaryLine } from "./ui/status";
import { cleanupWorktrees } from "./worktree/cleanup";

/**
CLI の引数を処理し、基準ブランチを解決して worktree とブランチを整理する。
最後に結果を表示する。

@param argv - CLI に渡された引数。
*/
export async function main(argv: string[]): Promise<void> {
  const sub = parseSubcommand(argv);

  if (sub === "help") {
    process.stdout.write(helpText());

    return;
  }

  if (sub === "version") {
    process.stdout.write(`git-harvest v${pkg.version}\n`);

    return;
  }

  if (sub === "logo") {
    process.stdout.write(`${logo()}\n`);

    return;
  }
  const flags = readFlags(argv);

  if (flags === undefined) {
    return;
  }
  const base = await resolveBase();

  if (base === undefined) {
    process.stderr.write(
      "git-harvest: cannot determine default branch (try: git remote set-head origin <branch>)\n",
    );
    process.exitCode = 1;

    return;
  }
  process.stdout.write(`\n${bold("git harvest")}\n`);

  if (flags.dryRun) {
    process.stdout.write(`\n${dim("Dry run mode - nothing will be deleted")}\n`);
  }
  // worktree を先に掃除し、その結果を branch 掃除へ渡す。branch 側が生存 worktree の
  // checkout branch を保護リストにする（使用中の branch を誤って消さないため）
  const wt = await cleanupWorktrees(base, flags);
  const br = await cleanupBranches(base, flags, wt);

  if (wt.results.length > 0) {
    process.stdout.write(
      `\n${bold("Worktrees")}\n${wt.results.map((r) => statusLine(r)).join("\n")}\n`,
    );
  }

  if (br.results.length > 0) {
    process.stdout.write(
      `\n${bold("Branches")}\n${br.results.map((r) => statusLine(r)).join("\n")}\n`,
    );
  }
  const n = [...wt.results, ...br.results].filter(
    (r) => r.action === "removed" || r.action === "would-remove",
  ).length;
  process.stdout.write(`\n${summaryLine(n, flags.dryRun)}\n\n`);
  process.exitCode = wt.failures + br.failures > 0 ? 2 : 0;
}

/**
このファイルが直接実行されたか調べる。

@returns 直接実行された場合は true。
*/
function isEntrypoint(): boolean {
  const entry = process.argv[1];

  if (entry === undefined) {
    return false;
  }

  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

/**
CLI 引数を解釈し、使用方法の誤りを表示する。
UsageError を終了コード 1 に変換する。

@param argv - 解釈する CLI 引数。

@returns 解釈したフラグ。失敗時は undefined。
*/
function readFlags(argv: string[]): Flags | undefined {
  try {
    return parseFlags(argv);
  } catch (error) {
    const message = error instanceof UsageError ? error.message : String(error);
    process.stderr.write(`git-harvest: ${message}\n\n${helpText()}`);
    process.exitCode = 1;

    return undefined;
  }
}

/**
CLI として直接実行された場合に main を起動し、未捕捉エラーを終了コード 2 に変換する。
*/
async function runEntrypoint(): Promise<void> {
  if (!isEntrypoint()) {
    return;
  }

  try {
    await main(process.argv.slice(2));
  } catch (error) {
    // 予期しない throw（一覧取得の git 失敗 等）は生スタックでなく整形メッセージ + 実行時失敗の exit 2 にする
    process.stderr.write(`git-harvest: ${String(error)}\n`);
    process.exitCode = 2;
  }
}

await runEntrypoint();
