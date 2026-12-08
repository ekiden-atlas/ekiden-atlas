import {ZHIPU_MODEL} from './zhipu.mjs';

export function buildMessages(sheet, previousIssues = []) {
  const others = (sheet.otherBests || []).map(row => `- ${row.eventZh} ${row.time}（${row.year}年）`).join('\n');
  const awards = (sheet.sectionAwards || [])
    .map(row => `${row.raceZh}${row.year}年第${row.edition}回${row.leg}区`)
    .join('、');
  const direction = sheet.trend5000?.faster
    ? '最近一年更快，第1句用“提升至”。'
    : '最近一年没有更快，第1句用“变为”，不要写“提升”“提高”或“进步”。';
  const awardLine = sheet.sectionAwardCount === 1 && awards
    ? `区间赏只有 1 次，可以在第3句末尾用括号写上：${awards}。`
    : '区间赏多于 1 次或为 0 次时，不要写括号里的回次和区间，以免超过 180 字。';
  const bannedMeets = (sheet.otherEkidenMeets || []).slice(0, 40);
  const retry = previousIssues.length
    ? `\n上一稿未通过核对（${previousIssues.join('；')}）。请只重写这一段，不要解释。`
    : '';
  const system = `你是 Ekiden Atlas（非官方的大学驿传资料网站）的编辑。根据给定事实写一段简体中文成长总结。只输出这一段，不要标题、Markdown、引号或解释。
必须正好 3 句，每句用中文句号“。”结尾。去掉空格后 120 到 180 个字符（含标点）。
第1句以选手日文姓名开头（使用给定拼写）。写 5000m 年度最好成绩从首个有记录的年份到最近一个有记录的年份。
第2句以“其他项目收录最好成绩为”开头，写 2 到 3 个非 5000m 项目，只能使用下面列出的收录最好成绩和对应年份。
第3句写“三大学生驿传共出场N次，获得M次区间赏”，N 和 M 使用给定数字。
禁止：持续进步、不断进步、稳步提升、年级、OB、毕业、卒业、高中、初中、中学、大学期、最好区间成绩。不要提到三大驿传以外的驿传。不要编造事实以外的数字、年份、区间或名次。不要写 PB。`;
  const user = `选手姓名：${sheet.canonicalName}
${direction}
第1句必须使用：${sheet.trend5000.firstYear}年 ${sheet.trend5000.firstTime} 到 ${sheet.trend5000.latestYear}年 ${sheet.trend5000.latestTime}
第2句只能从下列收录最好成绩里选 2 到 3 项：
${others}
第3句必须使用：三大学生驿传共出场 ${sheet.big3Count} 次，获得 ${sheet.sectionAwardCount} 次区间赏。
${awardLine}
${bannedMeets.length ? `不要提及这些比赛：\n${bannedMeets.join('\n')}` : ''}
事实表：
${sheet.text}${retry}`;
  return {
    model: ZHIPU_MODEL,
    messages: [
      {role: 'system', content: system},
      {role: 'user', content: user}
    ]
  };
}
