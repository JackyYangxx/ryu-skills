# ryu-skills

Jacky Yang 的个人 Claude Code skill 合集。仓库本身是一个 Claude Code 插件市场（marketplace），所有技能放在 `skills/` 下，按插件安装后即可在任意项目中使用。

## 技能一览

| 技能 | 说明 | 典型触发 |
|---|---|---|
| [`skill-curator`](skills/skill-curator/) | 审计本机已安装的 Claude Code skills：统计半年使用情况、检查上游更新、生成单文件 HTML 清单，确认后备份并安全删除。 | 「skills 太多了」「哪些 skill 没用过」「skills 有没有更新」 |
| [`html-ppt-review`](skills/html-ppt-review/) | 给静态 HTML PPT 注入离线批注/直接修改/全屏演示层：划词批注、改文字、调字号颜色、加粗、播放投影、导出 Markdown/HTML。 | 「给 PPT 加批注」「改一下这页」「调字号/颜色」「加个播放/投影」 |
| [`html-annotator`](skills/html-annotator/) | 给任意静态 HTML 文档注入离线划词批注层：高亮评论、侧边栏、localStorage 持久化、导出 JSON/Markdown，单文件可分享。 | 「给 HTML 加批注」「网页批注」「划词批注」「做个评审版」 |

## 安装

### 方式一：作为插件安装（推荐）

在 Claude Code 中执行：

```text
/plugin marketplace add JackyYangxx/ryu-skills
/plugin install ryu-skills@ryu-skills
```

装好后技能带插件命名空间：`/ryu-skills:skill-curator`、`/ryu-skills:html-ppt-review`、`/ryu-skills:html-annotator`，也可以直接用自然语言描述任务让它自动触发。

更新：

```text
/plugin update ryu-skills@ryu-skills
```

> 插件更新需要重启 Claude Code 才会生效。

### 方式二：手动链接（开发调试用）

```bash
git clone https://github.com/JackyYangxx/ryu-skills.git ~/Documents/ryu-skills
ln -s ~/Documents/ryu-skills/skills/skill-curator ~/.claude/skills/skill-curator
ln -s ~/Documents/ryu-skills/skills/html-ppt-review ~/.claude/skills/html-ppt-review
ln -s ~/Documents/ryu-skills/skills/html-annotator ~/.claude/skills/html-annotator
```

重启 Claude Code 后生效。之后修改 `SKILL.md` 不需要重新安装。

## 仓库结构

```text
ryu-skills/
├── .claude-plugin/
│   ├── marketplace.json   # 市场清单：声明本仓库提供哪些插件
│   └── plugin.json        # 插件 manifest：版本、作者、仓库地址
├── skills/                # 所有技能，一个技能一个目录
│   ├── skill-curator/
│   │   ├── SKILL.md       # 技能定义（name / description / 工作流）
│   │   ├── README.md      # 人类可读的说明与使用细节
│   │   ├── scripts/       # 技能依赖的脚本
│   │   └── evals/         # 行为评估用例
│   ├── html-ppt-review/
│   │   ├── SKILL.md
│   │   ├── assets/        # 注入到 HTML 的样式/脚本
│   │   ├── references/    # 定制说明
│   │   ├── scripts/       # 注入与本地预览脚本
│   │   └── evals/
│   └── html-annotator/
│       ├── SKILL.md
│       ├── assets/        # 注入到 HTML 的样式/脚本
│       ├── references/    # 定制说明
│       ├── scripts/       # 批注注入脚本
│       └── evals/
├── README.md
└── .gitignore
```

## 新增技能

1. 新建 `skills/<skill-name>/SKILL.md`，frontmatter 至少包含：

   ```yaml
   ---
   name: <skill-name>        # 必须与目录名一致
   description: ...          # 写清楚触发场景，决定什么时候自动启用
   ---
   ```

2. 需要脚本、参考资料时放在同一目录（如 `scripts/`、`references/`），并在 `SKILL.md` 里写明用法。
3. 可选：加 `evals/evals.json` 做行为回归。
4. 在「技能一览」表格里补一行，并可加 `skills/<skill-name>/README.md` 写详细说明。
5. 修改 `.claude-plugin/plugin.json` 和 `.claude-plugin/marketplace.json` 里的 `version`，提交推送；使用者用 `/plugin update` 拉取。

## 约定

- 一个技能一个目录，目录名与 `SKILL.md` 里的 `name` 一致。
- `description` 描述「什么时候用」而不是「有什么功能」，触发准确率靠它。
- 涉及删除、修改用户环境的技能默认 dry-run，执行前必须让用户确认。
- 脚本用相对自身的路径定位资源，保证手动安装和插件安装都能正常运行。

## License

个人仓库，暂未声明开源许可证。如需复用请联系作者。
