# AGENTS.md

本仓库的常驻规则。每条规则的细节和理由在它链接的文件里。

提交前运行 `nix develop -c pnpm run check`：类型检查、测试和下面各条规则的检查脚本（`scripts/verify-*.ts`）。

- **来源文件不进仓库。** 录音、聊天、笔记放在 Google Drive，存入后锁为只读。仓库里不写客户原话，只用 [需求来源](docs/requirements/sources.md)里的简称加位置引用；需要核对时，去 Drive 读来源文件。
- **一条需求一个文件。** 路径是 `docs/requirements/<首次提出日期>-<英文主题>.md`，必须写明来源和分析，格式见 [docs/requirements/README.md](docs/requirements/README.md)。
- **需求文件只写当前状态。** 修改历史在 git 里，文件里不写"原来是……，现在改为……"。
- **改动通过 PR 合并。** PR 描述的"动机"一节用一句话说明要解决的问题，并引用 Issue（`Fixes #N` 或 `Refs #N`），见 [修改理由写在 PR 里](docs/decisions/proposed/2026-12-06-change-reasons-in-pull-requests.md)。
- **设计决定写进 [docs/decisions/](docs/decisions/README.md)。** 路径是 `docs/decisions/<状态>/<首次提出日期>-<英文主题>.md`。
- **Markdown 一段只占一行。** 不手动折行，交给编辑器自动换行。
