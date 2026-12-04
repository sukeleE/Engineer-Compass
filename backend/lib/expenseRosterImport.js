import * as XLSX from 'xlsx';
import { callDeepSeek } from '../routes/ai.js';

export class ExpenseRosterImportError extends Error {
  constructor(message, hint = '') {
    super(message);
    this.name = 'ExpenseRosterImportError';
    this.hint = hint;
  }
}

const TEAM_KEYS = /队伍|小队|队名|团队|组别|分组/;
const MEMBER_KEYS = /姓名|成员|队员|名字|人员/;
const GENERIC_SHEET = /^(sheet\d*|工作表\d*|总表|名单|成员名单)$/i;
const AI_MAX_ROWS = 800;

const text = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const cleanTeamName = (value) => {
  const name = text(value).replace(/[：:]+$/, '').slice(0, 30);
  if (/^\d+$/.test(name)) return `${name}队`;
  return name;
};
const cleanMemberName = (value) => text(value).slice(0, 20);
const splitMembers = (value) => text(value)
  .split(/[、,，;；\n\r]+/)
  .map(cleanMemberName)
  .filter(Boolean);

function findHeader(rows) {
  const last = Math.min(rows.length, 12);
  for (let r = 0; r < last; r++) {
    const row = rows[r] || [];
    let teamCol = -1;
    const memberCols = [];
    for (let c = 0; c < row.length; c++) {
      const value = text(row[c]);
      if (teamCol < 0 && TEAM_KEYS.test(value)) teamCol = c;
      if (MEMBER_KEYS.test(value)) memberCols.push(c);
    }
    if (memberCols.length) return { row: r, teamCol, memberCol: memberCols[0], memberCols };
  }
  return null;
}

function sheetRows(ws) {
  const rows = XLSX.utils.sheet_to_json(ws, {
    header: 1, blankrows: false, raw: false, defval: '',
  }).map((row) => Array.isArray(row) ? row : []);
  for (const merge of ws?.['!merges'] || []) {
    const source = text(rows[merge.s.r]?.[merge.s.c]);
    if (!source) continue;
    for (let r = merge.s.r; r <= merge.e.r; r++) {
      if (!rows[r]) rows[r] = [];
      for (let c = merge.s.c; c <= merge.e.c; c++) {
        if (!text(rows[r][c])) rows[r][c] = source;
      }
    }
  }
  return rows;
}

function looksLikeTeamColumn(rows, col) {
  const values = rows
    .map((row) => cleanTeamName(row?.[col]))
    .filter(Boolean)
    .slice(0, 50);
  return values.length >= 2 && new Set(values).size >= 2 && new Set(values).size < values.length;
}

export function normalizeRosterTeams(input) {
  const warnings = [];
  const teams = [];
  const teamMap = new Map();
  const seenMembers = new Set();
  let memberTotal = 0;
  let truncated = false;

  for (const rawTeam of Array.isArray(input) ? input : []) {
    if (teams.length >= 200) {
      truncated = true;
      warnings.push('队伍最多 200 个，后续队伍已忽略');
      break;
    }
    const name = cleanTeamName(rawTeam?.name);
    if (!name) {
      warnings.push('发现空队伍名，已跳过');
      continue;
    }
    let team = teamMap.get(name);
    if (!team) {
      team = { name, members: [] };
      teamMap.set(name, team);
      teams.push(team);
    }
    const rawMembers = Array.isArray(rawTeam?.members) ? rawTeam.members : splitMembers(rawTeam?.members);
    for (const item of rawMembers) {
      if (memberTotal >= 5000) {
        truncated = true;
        warnings.push('成员最多 5000 人，后续成员已忽略');
        break;
      }
      for (const member of splitMembers(item)) {
        if (seenMembers.has(member)) {
          warnings.push(`成员「${member}」重复，已保留第一次出现的队伍`);
          continue;
        }
        seenMembers.add(member);
        team.members.push(member);
        memberTotal += 1;
      }
    }
  }

  return {
    teams: teams.filter((team) => team.name),
    warnings: [...new Set(warnings)],
    total_teams: teams.length,
    total_members: seenMembers.size,
    truncated,
  };
}

export function parseExpenseRosterWorkbook(buffer) {
  let wb;
  try {
    wb = XLSX.read(buffer, { type: 'buffer' });
  } catch (error) {
    throw new ExpenseRosterImportError(
      `Excel 解析失败：${String(error?.message || error).slice(0, 120)}`,
      '请确认文件为 .xlsx/.xls/.csv，且没有损坏',
    );
  }

  const rawTeams = [];
  const warnings = [];
  let confidence = 'high';
  for (const sheetName of wb.SheetNames || []) {
    const rows = sheetRows(wb.Sheets[sheetName]);
    if (!rows.length) continue;

    const header = findHeader(rows);
    const dataStart = header ? header.row + 1 : 0;
    let teamCol = header?.teamCol ?? -1;
    let memberCols = header?.memberCols ? [...header.memberCols] : [];

    if (!memberCols.length && rows[0]?.length >= 2 && looksLikeTeamColumn(rows, 0)) {
      teamCol = 0;
      memberCols = [1];
      confidence = 'medium';
    }

    if (memberCols.length) {
      let lastTeam = '';
      for (let r = dataStart; r < rows.length; r++) {
        const row = rows[r] || [];
        const names = memberCols.flatMap((col) => splitMembers(row[col]));
        if (!names.length) continue;
        const rowTeam = teamCol >= 0 ? cleanTeamName(row[teamCol]) : '';
        if (rowTeam) lastTeam = rowTeam;
        const teamName = rowTeam || (!GENERIC_SHEET.test(sheetName) ? cleanTeamName(sheetName) : '默认小队');
        rawTeams.push({ name: lastTeam || teamName, members: names });
      }
      continue;
    }

    const teamName = GENERIC_SHEET.test(sheetName) ? '默认小队' : cleanTeamName(sheetName);
    confidence = 'low';
    const names = [];
    for (const row of rows) {
      const candidate = (row || []).map(cleanMemberName).find(Boolean);
      if (!candidate || MEMBER_KEYS.test(candidate) || TEAM_KEYS.test(candidate)) continue;
      names.push(candidate);
    }
    if (names.length) rawTeams.push({ name: teamName, members: names });
  }

  if (!rawTeams.length) {
    throw new ExpenseRosterImportError(
      '没有识别到队伍和成员',
      '建议每个工作表放一个队伍，并在首列写姓名；或使用“队伍/小队”和“姓名/成员”两列表头',
    );
  }

  const normalized = normalizeRosterTeams(rawTeams);
  return {
    ...normalized,
    warnings: [...warnings, ...normalized.warnings],
    source: 'xlsx',
    recognition: 'rules',
    confidence,
  };
}

function readRosterSheets(buffer) {
  let wb;
  try {
    wb = XLSX.read(buffer, { type: 'buffer' });
  } catch (error) {
    throw new ExpenseRosterImportError(
      `Excel 解析失败：${String(error?.message || error).slice(0, 120)}`,
      '请确认文件为 .xlsx/.xls/.csv，且没有损坏',
    );
  }
  return (wb.SheetNames || []).map((name) => ({
    name,
    rows: sheetRows(wb.Sheets[name]).map((cells, index) => ({
      row: index + 1,
      cells: (Array.isArray(cells) ? cells : []).map(text),
    })).filter((row) => row.cells.some(Boolean)),
  }));
}

function compactForCheck(value) {
  return text(value).replace(/[\s、,，;；:：()（）【】\[\]_-]/g, '').toLowerCase();
}

function rosterTeamKey(value) {
  return compactForCheck(value).replace(/(队伍|小队|队)$/g, '');
}

function aiPayload(sheets) {
  let remaining = AI_MAX_ROWS;
  let truncated = 0;
  const compact = sheets.map((sheet) => {
    const rows = [];
    for (const row of sheet.rows) {
      if (remaining <= 0) {
        truncated += 1;
        continue;
      }
      rows.push([row.row, ...row.cells.slice(0, 12).map((cell) => cell.slice(0, 80))]);
      remaining -= 1;
    }
    return { name: sheet.name, rows };
  });
  return { payload: { sheets: compact }, truncated };
}

const AI_ROSTER_PROMPT = `你是竞赛报销项目的“分队伍名单”表格识别器。
输入是一个或多个工作表，每行第一个数字是 Excel 原始行号，后面是单元格。
请识别所有小队及成员姓名。支持：
1) 每个工作表代表一个小队；
2) 单表包含“队伍/小队/组别”和“姓名/成员/队员”两列；
3) 标题、合并单元格、空白列、分组标题、说明文字等不规则布局。
严禁编造表格中不存在的姓名或小队。跳过表头、合计、备注、序号。
如果单元格用顿号、逗号、换行分隔多个姓名，请拆成多个成员。
输出严格 JSON，不要 Markdown：
{"teams":[{"name":"硬件队","members":["张三","李四"]}],"warnings":["跳过了第2行表头"]}`;

function parseAiRoster(raw, sheets) {
  const value = String(raw || '').replace(/^```json\s*|```$/g, '').trim();
  const match = value.match(/\{[\s\S]*\}/);
  if (!match) throw new ExpenseRosterImportError('AI 未返回可解析的名单');
  let data;
  try {
    data = JSON.parse(match[0]);
  } catch {
    throw new ExpenseRosterImportError('AI 返回的名单不是合法 JSON');
  }
  const allText = compactForCheck(sheets.map((sheet) =>
    `${sheet.name}\n${sheet.rows.map((row) => row.cells.join(' ')).join('\n')}`).join('\n'));
  const warnings = Array.isArray(data.warnings)
    ? data.warnings.map((item) => text(item).slice(0, 100)).filter(Boolean).slice(0, 20)
    : [];
  const teams = [];
  for (const rawTeam of Array.isArray(data.teams) ? data.teams : []) {
    const name = cleanTeamName(rawTeam?.name) || '默认小队';
    const teamKey = rosterTeamKey(name);
    const members = [];
    for (const rawMember of Array.isArray(rawTeam?.members) ? rawTeam.members : []) {
      for (const member of splitMembers(rawMember)) {
        const key = compactForCheck(member);
        if (!key || !allText.includes(key)) {
          warnings.push(`AI 识别的「${member}」无法在原表中定位，已丢弃`);
          continue;
        }
        members.push(member);
      }
    }
    if (!members.length) continue;
    if (teamKey && !allText.includes(teamKey)) warnings.push(`队伍名「${name}」为 AI 归纳名称，请核对`);
    teams.push({ name, members });
  }
  const normalized = normalizeRosterTeams(teams);
  return { ...normalized, warnings: [...warnings, ...normalized.warnings] };
}

async function aiParseExpenseRoster(buffer) {
  const sheets = readRosterSheets(buffer);
  const { payload, truncated } = aiPayload(sheets);
  const raw = await callDeepSeek([
    { role: 'system', content: AI_ROSTER_PROMPT },
    { role: 'user', content: `请识别以下分队伍名单：\n${JSON.stringify(payload)}` },
  ], { json: true, timeoutMs: 120000 });
  const parsed = parseAiRoster(raw, sheets);
  if (!parsed.teams.length) throw new ExpenseRosterImportError('AI 没有识别到有效队伍和成员');
  return {
    ...parsed,
    source: 'ai',
    recognition: 'ai',
    confidence: 'medium',
    ai_used: true,
    warnings: [
      `AI 已识别 ${parsed.teams.length} 个队伍、${parsed.total_members} 名成员，请预览核对`,
      ...(truncated ? [`单次最多交给 AI ${AI_MAX_ROWS} 行，已忽略后续 ${truncated} 行`] : []),
      ...parsed.warnings,
    ],
  };
}

function mergeAiWithRules(ai, rule) {
  if (!rule || rule.confidence === 'low') return ai;
  if (rule.confidence === 'high') {
    const teams = rule.teams.map((team) => ({ name: team.name, members: [...team.members] }));
    const byName = new Map(teams.map((team) => [rosterTeamKey(team.name), team]));
    let supplemented = 0;
    for (const aiTeam of ai.teams) {
      const team = byName.get(rosterTeamKey(aiTeam.name));
      if (!team) continue;
      const have = new Set(team.members);
      for (const member of aiTeam.members) {
        if (!have.has(member)) {
          team.members.push(member);
          have.add(member);
          supplemented += 1;
        }
      }
    }
    const normalized = normalizeRosterTeams(teams);
    return {
      ...ai,
      ...normalized,
      confidence: 'high',
      warnings: [
        '标准表格已由规则锁定队伍结构，AI 仅核验并补充遗漏成员',
        ...(supplemented ? [`AI 核验补充了 ${supplemented} 名成员，请核对`] : []),
        ...normalized.warnings,
      ],
    };
  }
  const teams = ai.teams.map((team) => ({ name: team.name, members: [...team.members] }));
  const byName = new Map(teams.map((team) => [rosterTeamKey(team.name), team]));
  let supplemented = 0;
  for (const ruleTeam of rule.teams) {
    const key = rosterTeamKey(ruleTeam.name);
    let team = byName.get(key);
    if (!team) {
      if (!ruleTeam.members.length) continue;
      team = { name: ruleTeam.name, members: [] };
      byName.set(key, team);
      teams.push(team);
    }
    const have = new Set(team.members);
    for (const member of ruleTeam.members) {
      if (!have.has(member)) {
        team.members.push(member);
        have.add(member);
        supplemented += 1;
      }
    }
  }
  const normalized = normalizeRosterTeams(teams);
  return {
    ...ai,
    ...normalized,
    warnings: [
      ...ai.warnings,
      ...(supplemented ? [`规则解析补充了 AI 遗漏的 ${supplemented} 名成员，请核对`] : []),
      ...normalized.warnings,
    ],
  };
}

export async function autoParseExpenseRosterWorkbook(buffer, options = {}) {
  let rule = null;
  let ruleError = null;
  try {
    rule = parseExpenseRosterWorkbook(buffer);
  } catch (error) {
    ruleError = error;
  }
  if (!options.deep && rule && rule.confidence === 'high') {
    return { ...rule, ai_used: false, warnings: ['已使用规则识别标准表格，未调用 AI', ...rule.warnings] };
  }
  try {
    const ai = await aiParseExpenseRoster(buffer);
    if (options.deep) return { ...mergeAiWithRules(ai, rule), ai_used: true, recognition: 'ai' };
    return ai;
  } catch (aiError) {
    if (rule) {
      return {
        ...rule,
        source: 'rules_fallback',
        recognition: 'rules',
        ai_used: false,
        warnings: [`AI 识别暂不可用，已使用规则结果：${text(aiError.message).slice(0, 100)}`, ...rule.warnings],
      };
    }
    throw new ExpenseRosterImportError(
      `智能识别失败：${text(aiError.message).slice(0, 120)}`,
      ruleError?.hint || '请确认表格中有队伍和姓名，或改用“每个工作表一队 / 队伍+姓名两列”的标准格式',
    );
  }
}
