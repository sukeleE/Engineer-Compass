// Shared helpers for the Engineer-Compass user manual.
// Keep this module free of browser and uni-app APIs so both clients can import it.

export function normalizeText(value) {
  return String(value == null ? '' : value)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function blockText(block) {
  if (!block) return '';
  if (typeof block === 'string') return block;
  const parts = [];
  if (block.title) parts.push(block.title);
  if (block.text) parts.push(block.text);
  if (Array.isArray(block.items)) {
    parts.push(block.items.map((item) => blockText(item)).join(' '));
  }
  if (Array.isArray(block.headers)) parts.push(block.headers.join(' '));
  if (Array.isArray(block.rows)) {
    parts.push(block.rows.map((row) => row.join(' ')).join(' '));
  }
  if (Array.isArray(block.steps)) {
    parts.push(block.steps.map((step) => blockText(step)).join(' '));
  }
  return parts.filter(Boolean).join(' ');
}

export function articlePlainText(article) {
  if (!article) return '';
  const parts = [
    article.title,
    article.summary,
    article.intro,
    ...(article.tags || []),
  ];
  for (const section of article.sections || []) {
    parts.push(section.title);
    for (const block of section.blocks || []) parts.push(blockText(block));
  }
  for (const faq of article.faqs || []) {
    parts.push(faq.q, faq.a);
  }
  for (const tip of article.tips || []) parts.push(tip);
  return parts.filter(Boolean).join(' ');
}

function excerptAround(text, terms, max = 96) {
  const source = String(text || '').replace(/\s+/g, ' ').trim();
  if (!source) return '';
  const lower = source.toLowerCase();
  let at = -1;
  for (const term of terms) {
    const index = lower.indexOf(term);
    if (index >= 0 && (at < 0 || index < at)) at = index;
  }
  if (at < 0) return source.slice(0, max) + (source.length > max ? '…' : '');
  const start = Math.max(0, at - 30);
  const end = Math.min(source.length, at + max);
  return `${start > 0 ? '…' : ''}${source.slice(start, end)}${end < source.length ? '…' : ''}`;
}

export function searchArticles(articles, query) {
  const q = normalizeText(query);
  if (!q) return [];
  const terms = [...new Set(q.split(' ').filter(Boolean))];
  const ngrams = (term) => {
    if (!/^[\u3400-\u9fff]{4,}$/.test(term)) return [];
    const rows = [];
    for (let i = 0; i < term.length; i += 2) rows.push(term.slice(i, Math.min(term.length, i + 2)));
    return [...new Set(rows)];
  };
  const termMatches = (term, haystack) => (
    haystack.includes(term) || (ngrams(term).length > 0 && ngrams(term).every((part) => haystack.includes(part)))
  );
  const highlightTerms = [...new Set(terms.flatMap((term) => [term, ...ngrams(term)]))];
  const rows = [];

  for (const article of articles) {
    const title = normalizeText(article.title);
    const summary = normalizeText(article.summary);
    const tags = normalizeText((article.tags || []).join(' '));
    const body = normalizeText(articlePlainText(article));
    const haystack = `${title} ${summary} ${tags} ${body}`;
    if (!terms.every((term) => termMatches(term, haystack))) continue;

    let score = 0;
    for (const term of terms) {
      if (title === term) score += 120;
      else if (title.includes(term)) score += 50;
      if (summary.includes(term)) score += 20;
      if (tags.includes(term)) score += 16;
      if (body.includes(term)) score += 6;
    }
    if (article.featured) score += 4;
    rows.push({
      ...article,
      score,
      excerpt: excerptAround(article.summary || articlePlainText(article), highlightTerms),
    });
  }

  return rows.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'zh-CN'));
}

export function articleWordCount(article) {
  const text = articlePlainText(article).replace(/\s+/g, '');
  return Array.from(text).length;
}

export function articleMarkdown(article, categoryTitle = '') {
  if (!article) return '';
  const lines = [
    `# ${article.title}`,
    '',
    article.summary || '',
    '',
    `- 分类：${categoryTitle || article.category}`,
    `- 适用端：${(article.platforms || []).join(' / ')}`,
    `- 更新时间：${article.updated || ''}`,
    `- 阅读时间：约 ${article.readMinutes || 3} 分钟`,
    '',
  ];
  if (article.intro) lines.push(article.intro, '');

  for (const section of article.sections || []) {
    lines.push(`## ${section.title}`, '');
    for (const block of section.blocks || []) {
      if (block.type === 'paragraph') {
        lines.push(block.text, '');
      } else if (block.type === 'steps') {
        (block.items || []).forEach((item, index) => {
          lines.push(`${index + 1}. **${item.title || `步骤 ${index + 1}`}**：${item.text || ''}`);
        });
        lines.push('');
      } else if (block.type === 'bullets') {
        (block.items || []).forEach((item) => {
          const text = typeof item === 'string' ? item : `${item.title ? `**${item.title}**：` : ''}${item.text || ''}`;
          lines.push(`- ${text}`);
        });
        lines.push('');
      } else if (block.type === 'callout') {
        lines.push(`> ${block.title ? `**${block.title}**：` : ''}${block.text || ''}`, '');
      } else if (block.type === 'table') {
        lines.push(`| ${(block.headers || []).join(' | ')} |`);
        lines.push(`| ${(block.headers || []).map(() => '---').join(' | ')} |`);
        for (const row of block.rows || []) lines.push(`| ${row.join(' | ')} |`);
        lines.push('');
      }
    }
  }
  if (article.faqs?.length) {
    lines.push('## 常见问题', '');
    for (const faq of article.faqs) lines.push(`### ${faq.q}`, '', faq.a, '');
  }
  if (article.tips?.length) {
    lines.push('## 小贴士', '');
    for (const tip of article.tips) lines.push(`- ${tip}`);
  }
  lines.push('', '---', '内容来自 Engineer-Compass 使用说明书。');
  return lines.join('\n');
}

export function fullManualMarkdown(content) {
  const categories = content.categories || [];
  const articles = content.articles || [];
  const lines = [
    `# ${content.manual?.title || 'Engineer-Compass 使用说明书'}`,
    '',
    `版本：${content.manual?.version || ''}　更新：${content.manual?.updatedAt || ''}`,
    '',
    content.manual?.description || '',
    '',
  ];
  for (const category of categories) {
    const rows = articles.filter((article) => article.category === category.id);
    if (!rows.length) continue;
    lines.push(`# ${category.title}`, '');
    for (const article of rows) {
      lines.push(articleMarkdown(article, category.title), '');
    }
  }
  return lines.join('\n');
}
