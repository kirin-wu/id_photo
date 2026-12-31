// Query vocabulary maps field terminology and common operator expressions to catalog text.
const concepts = [
  ["所有机器人", "全部机器人", "所有机械臂", "全部机械臂", "所有机器手"],
  ["当前机器人", "这台机器人", "当前机械臂"],
  ["单个机器人", "单台机器人", "指定机器人"],
  ["上电", "上使能", "伺服就绪", "使能伺服"],
  ["下电", "下使能", "伺服停止"],
  ["启动程序", "程序启动", "运行程序", "程序启停"],
  ["清除报警", "消除报警", "清报警", "复位报警", "报警复位", "清除伺服报警"],
  ["报警码", "故障码", "错误代码", "报警号"],
  ["急停", "紧急停止"],
  ["机械臂", "机器人"],
  ["编码器", "encoder"],
  ["传送带", "输送带", "输送线"],
  ["回零", "回原点", "回到复位点"],
  ["转速", "旋转速度"],
  ["扭矩", "转矩"],
  ["作业文件", "程序文件"],
  ["读取", "获取", "查询", "查看"],
  ["设置", "设定", "修改"],
];
const terms = new Map(concepts.flatMap(words => words.map(word => [word, words])));
// Action queries can lead to a shared control without making opposite actions synonyms.
for (const action of ["启动", "启停", "开跑", "停机", "停止", "暂停", "停止程序", "暂停程序"]) {
  terms.set(action, [action, "程序启停"]);
}
const vocabulary = [...terms.keys()].sort((a, b) => b.length - a.length);
// All vocabulary entries are literal Chinese/Latin words.
const phrases = new RegExp('(' + vocabulary.join('|') + ')', 'g');
const filler = new Set(["我", "想", "要", "怎么", "如何", "让", "把", "的", "请", "一下", "帮", "帮我", "哪个", "地址", "寄存器"]);
const segmenter = new Intl.Segmenter("zh", { granularity: "word" });
const normalize = value => (value ?? "").normalize("NFKC").toLowerCase();

export function createAddressSearch(records) {
  const fields = new Map(records.map(record => [record.id, [
    normalize(record.name),
    normalize(record.description),
    normalize([record.group, record.note].filter(Boolean).join(" ")),
  ]]));

  return function search(candidates, query) {
    const text = normalize(query).trim();
    const intent = /gp\d+/i.test(text) ? text.replace(/(gp\d+)的值/g, "$1") : text;
    const parts = intent.split(phrases).filter(Boolean).flatMap(part => {
      if (terms.has(part)) return [terms.get(part)];
      return [...segmenter.segment(part)].filter(token => token.isWordLike && !filler.has(token.segment))
        .map(token => [token.segment]);
    });

    const hits = [];
    for (const record of candidates) {
      const values = fields.get(record.id);
      const exact = values.findIndex(value => value.includes(text));
      let score = exact < 0 ? 0 : [100, 40, 15][exact];
      let matched = 0;
      for (const alternatives of parts) {
        const field = values.findIndex(value => alternatives.some(term => value.includes(term)));
        if (field < 0) continue;
        matched++;
        score += [50, 5, 2][field];
      }
      if (exact >= 0 || (parts.length && matched === parts.length)) hits.push({ record, score });
    }
    return hits.sort((a, b) => b.score - a.score).map(hit => hit.record);
  };
}
