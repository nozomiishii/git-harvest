# Repository Guidelines

## セットアップ

```sh
mise run setup
```

## CLI 変更時のチェックリスト

コマンド・オプション・サブコマンドを追加・変更・削除した場合は、以下を必ず同時に更新する:

- `lib/flags/help.ts` の `helpText()`（`--help` 出力）
- `README.md` の `Usage` / `How it works` セクション
- `README.ja.md` の対応セクション（`使い方` / `動作内容`）

## アーキテクチャ概要

ブランチと worktree を、コミットのライフサイクル段階に応じて自動で整理する CLI ツール。

## 動作内容

- フラグ・stage・scope・off-ladder・invariant・status ラベルは `README.ja.md` の「動作内容」セクションを参照する。設計の経緯は [#169](https://github.com/nozomiishii/git-harvest/issues/169) を参照する。
- マージ検出は `lib/merged/` を参照する。first-parent で独自コミット無しを判定する `isUntouched` と、ancestor → 仮想 squash → cherry-pick の順でフォールバックする `isMerged` に分かれる。

## ブランドカラー

定義・由来・使用箇所は [docs/brand-color.md](docs/brand-color.md) を参照する。
