import * as XLSX from 'xlsx';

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

const text = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const cleanTeamName = (value) => text(value).replace(/[：:]+$/, '').slice(0, 30);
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
    let memberCol = -1;
    for (let c = 0; c < row.length; c++) {
      const value = text(row[c]);
      if (teamCol < 0 && TEAM_KEYS.test(value)) teamCol = c;
      if (memberCol < 0 && MEMBER_KEYS.test(value)) memberCol = c;
    }
    if (memberCol >= 0) return { row: r, teamCol, memberCol };
  }
  return null;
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
  for (const sheetName of wb.SheetNames || []) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], {
      header: 1, blankrows: false, raw: false, defval: '',
    });
    if (!rows.length) continue;

    const header = findHeader(rows);
    const dataStart = header ? header.row + 1 : 0;
    let teamCol = header?.teamCol ?? -1;
    let memberCol = header?.memberCol ?? -1;

    if (memberCol < 0 && rows[0]?.length >= 2 && looksLikeTeamColumn(rows, 0)) {
      teamCol = 0;
      memberCol = 1;
    }

    if (memberCol >= 0) {
      for (let r = dataStart; r < rows.length; r++) {
        const row = rows[r] || [];
        const names = splitMembers(row[memberCol]);
        if (!names.length) continue;
        const rowTeam = teamCol >= 0 ? cleanTeamName(row[teamCol]) : '';
        const teamName = rowTeam || (!GENERIC_SHEET.test(sheetName) ? cleanTeamName(sheetName) : '默认小队');
        rawTeams.push({ name: teamName, members: names });
      }
      continue;
    }

    const teamName = GENERIC_SHEET.test(sheetName) ? '默认小队' : cleanTeamName(sheetName);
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
  };
}
