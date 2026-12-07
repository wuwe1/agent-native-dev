# 修改理由写在 PR 里

## 问题

git 记录了每一处改了什么，但不记录为什么改。需求尤其如此：同一处修改，可能是客户补充了信息，也可能是我们之前理解错了，只看 diff 分不出来。以后再追问"这里为什么是这样"，需要能从一行内容找到当初改它的理由。

## 提议

所有改动通过 PR 合并。PR 描述的"动机"一节用一句话说明要解决的问题，并引用至少一个本仓库的 Issue：PR 解决了这个 Issue 时写 `Fixes #N`，只是相关时写 `Refs #N`。讨论放在 Issue 里。格式见 [PR 模板](../../../.github/pull_request_template.md)。

追查一行内容的路径是：`git blame` 找到 commit，commit 找到 PR，PR 的动机一节说明为什么，Issue 里有讨论。这些在 GitHub 上，不在 git 里；Agent 用 `gh` 读取，和来源文件放在 Drive、由 Agent 读取是同一个思路。

这是 DSH 的做法：PR 描述的 Motivation 一节"State the problem in one sentence"并引用 Issue，由 CI 里的 Issue policy 检查拒绝没有引用 Issue 的 PR。

还没有实现的部分：GitHub 仓库建好后，加一道 CI 检查，拒绝动机一节没有引用 Issue 的 PR。实现之后，这篇记录移到 `implemented/`。

## 考虑过的其他方案

**写在 commit message 的正文里。** 理由跟着 git 走，离开 GitHub 也能看到。没有采用，因为 commit 里没有讨论的地方，"客户这句话该怎么理解"这类来回只能放在别处；检查也只能查有没有写正文。DSH 没有 commit message 的规则，最近 200 个非合并提交里有 86 个写了正文。

**在需求文件里写修改理由。** 需求文件只写当前状态，见 [需求与需求来源](../implemented/2026-12-06-requirements-and-sources.md)。

**在 commit trailer 里记录。** 理由同上一篇记录：新的来源已经出现在 diff 里，再写一份就重复了。
