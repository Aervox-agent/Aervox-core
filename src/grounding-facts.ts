/**
 * Aervox｜思隅 @aervox/core — 权威事实清单 (Grounding Facts, ITER-032)
 *
 * 通用保真机制：模型可见上下文从权威历史重建时，宿主注入的权威事实清单
 * 在上下文压缩或滑动窗口裁剪发生时绝对保真，不受消息省略影响。
 * 内核不预设领域分类与措辞（ADR-021：公开出口不含产品提示词）；
 * 伴学等领域分类的标题与条目由宿主经 `GroundingFactSection` 注入。
 */
import type { ContextBuilderPort } from "./ports.js";
import type { GroundingFactItem, GroundingFactSection, PromptContext, PromptMessage } from "./types.js";
import { defaultContextBuilder } from "./default-context-builder.js";

function formatFactItem(item: string | GroundingFactItem): string {
  if (typeof item === "string") {
    return `- ${item.trim()}`;
  }
  const text = item.text.trim();
  if (item.source && item.source.trim()) {
    return `- ${text} (来源: ${item.source.trim()})`;
  }
  return `- ${text}`;
}

function formatSection(title: string, items?: readonly (string | GroundingFactItem)[]): string[] {
  if (!items || items.length === 0) return [];
  const lines = items.map(formatFactItem).filter(Boolean);
  if (lines.length === 0) return [];
  return [`### ${title}`, ...lines, ""];
}

/**
 * 格式化权威事实清单提示词。
 * 若无有效事实项，返回空字符串。
 */
export function buildGroundingFactsPrompt(sections?: readonly GroundingFactSection[]): string {
  if (!sections || sections.length === 0) return "";

  const blocks: string[] = [];
  for (const section of sections) {
    const lines = formatSection(section.title, section.items);
    if (lines.length > 0) blocks.push(...lines);
  }

  if (blocks.length === 0) return "";

  return [
    "## 权威事实清单 (Authoritative Facts)",
    "以下为当前会话已确认的权威事实。无论历史消息如何裁剪或压缩，均必须作为已知事实严格遵循：",
    "",
    ...blocks,
  ].join("\n").trim();
}

/**
 * 创建权威事实清单 ContextBuilder。
 * 将事实清单作为 system 消息前置注入。
 */
export function createGroundingFactsContextBuilder(
  sections: readonly GroundingFactSection[],
  base: ContextBuilderPort = defaultContextBuilder,
): ContextBuilderPort {
  const promptText = buildGroundingFactsPrompt(sections);
  if (!promptText) return base;

  return {
    build(input: Parameters<ContextBuilderPort["build"]>[0]): PromptContext | Promise<PromptContext> {
      const messages: PromptMessage[] = [
        { role: "system" as const, content: promptText },
        ...input.messages,
      ];
      return base.build({ ...input, messages });
    },
  };
}
