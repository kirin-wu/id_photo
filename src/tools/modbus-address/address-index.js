import data from "./addresses.json";

export const groups = data.groups;

export function parseAddress(value) {
  const match = /^(?:([34]x)(?:->|-)?\s*)?(\d+)(?:\s*-\s*(\d+)|\s*\+\s*\(\s*(\d+)\s*-\s*(\d+)\s*\))?$/i.exec(value.normalize("NFKC").trim());
  if (!match) return null;

  const [, type, baseText, endText, firstOffset, lastOffset] = match;
  const base = Number(baseText);
  const start = base + Number(firstOffset ?? 0);
  const end = lastOffset !== undefined ? base + Number(lastOffset) : Number(endText ?? baseText);
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end < start) return null;
  return { type: type?.toLowerCase(), start, end, base, firstOffset, lastOffset };
}

export function plcAddress(range) {
  if (!range || range.start < 1) return "—";
  if (range.firstOffset !== undefined && range.base > 0) {
    return `${range.base - 1}+(${range.firstOffset}-${range.lastOffset})`;
  }
  return range.start === range.end ? String(range.start - 1) : `${range.start - 1}-${range.end - 1}`;
}

const reservedSlots = data.records.filter(record => record.size === "预留");
const availableRecords = data.records.filter(record =>
  record.size !== "预留" && record.description !== "此功能预留。未做"
);
const byId = new Map(availableRecords.map(record => [record.id, record]));
const blockKey = record => JSON.stringify([record.type, record.address, record.name]);
const blockNotes = new Map(availableRecords
  .filter(record => !record.group && !record.parent && record.description)
  .map(record => [blockKey(record), record]));
// Only link confirmed readback/setpoint pairs. Equal addresses can represent unrelated commands.
const writeReferenceIds = new Map([
  ["m8", "m7"], ["m66", "m64"], ["m70", "m68"], ["m86", "m84"], ["m244", "m245"],
]);
const sourceNotes = {
  m291: "第 584 行的轴地址公式与逐轴明细不一致。GP0001 的明细列出 3000 为坐标系、3001 为形态，首轴低位和高位分别为 3002、3003。",
  m59: "写值含义由用户补充，原表说明为空。",
  m163: "主要功能列占用 2 个地址；详细地址表第 185 行的“数据类型/占位数”为 6。",
  m161: "主要功能标为 32 位，详细地址表第 519 行标为字符串（最长 4 字节）。",
  m168: "主要功能列占用 2 个地址；详细地址表第 522 行的“数据类型/占位数”为 20。",
  m277: "原表范围为 2096–2997，占用长度为 2。详细地址表只列出 2096、2097；按单个地址查找时仅匹配这两项。",
};
const noteSource = { d185: "m163", d519: "m161", d522: "m168", d580: "m277", d584: "m291" };
export const records = availableRecords.map(record => {
  const range = parseAddress(record.address);
  const block = record.group ? blockNotes.get(blockKey(record)) : undefined;
  const explicitLength = record.group && /^\d+$/.test(record.address) ? Number(record.size) : 0;
  const end = record.id === "m277" || record.id === "d580" ? 2097
    : explicitLength > 1 ? range.start + explicitLength - 1 : range.end;
  return {
    ...record,
    description: record.description || block?.description,
    descriptionRow: !record.description && block ? block.id.slice(1) : undefined,
    writeReference: byId.get(writeReferenceIds.get(record.id)),
    range,
    lookupEnd: end,
    sourceNote: sourceNotes[noteSource[record.id] ?? record.id],
    plc: plcAddress(range),
    name: record.name ?? byId.get(record.parent)?.name ?? "未注明功能",
  };
});

export function matchesAddress(record, address) {
  const start = Math.max(record.range.start, address.start);
  const end = Math.min(record.lookupEnd, address.end);
  if (start > end || (address.type && record.type !== address.type)) return false;
  const reservedCount = reservedSlots.filter(slot => slot.type === record.type
    && Number(slot.address) >= start && Number(slot.address) <= end).length;
  return end - start + 1 > reservedCount;
}

const mainRecords = records.filter(record => record.group);
const detailBlocks = records.filter(record => !record.group && !record.parent);

function sameRange(a, b) {
  return a.type === b.type && a.range.start === b.range.start && a.range.end === b.range.end;
}

function findTargets(range, sourceId) {
  const contains = record => record.id !== sourceId
    && (!range.type || record.type === range.type)
    && record.range.start <= range.start && record.lookupEnd >= range.end;
  const exact = record => contains(record)
    && record.range.start === range.start && record.range.end === range.end;
  const targets = [];
  for (const type of range.type ? [range.type] : ["3x", "4x"]) {
    const entries = mainRecords.filter(record => record.type === type);
    const details = detailBlocks.filter(record => record.type === type);
    const matches = entries.filter(exact);
    targets.push(...(matches.length ? matches : details.filter(exact)));
    if (!targets.some(record => record.type === type)) {
      targets.push(...entries.filter(contains), ...details.filter(contains));
    }
  }
  return targets;
}

function addressLinks(text, sourceId, explicitOnly) {
  const normalized = (text ?? "").normalize("NFKC");
  const address = String.raw`\d+(?:\s*-\s*\d+|\s*\+\s*\(\s*\d+\s*-\s*\d+\s*\))?`;
  const pattern = explicitOnly
    ? new RegExp(String.raw`[34]x(?:->|-)?\s*${address}`, "gi")
    : new RegExp(String.raw`[34]x(?:->|-)?\s*${address}|(?<![\d.+-])${address}(?!\s*\+)(?=\s*\([^\d)]|\s*[\u4e00-\u9fff])`, "gi");

  const links = new Map();
  for (const match of normalized.matchAll(pattern)) {
    const value = match[0];
    const range = parseAddress(value);
    if (!range) continue;
    let targets = findTargets(range, sourceId);
    if (!range.type) {
      // In prose, a number may be a command value ("1且已经选择程序"), not an address.
      const tail = normalized.slice(match.index + value.length).trimStart();
      const label = /^\(([^)]+)\)/.exec(tail)?.[1];
      const named = targets.filter(target => label
        ? target.name.normalize("NFKC") === label
        : tail.startsWith(target.name.normalize("NFKC")));
      if (named.length || !label) targets = named;
    }
    const source = byId.get(sourceId);
    const self = !targets.length && range.type === source.type && parseAddress(source.address).start === range.start
      && parseAddress(source.address).end === range.end;
    if (range.type || targets.length) links.set(value, { value, plc: plcAddress(range), targets, self });
  }
  return [...links.values()];
}

const relatedById = new Map(records.map(record => [
  record.id,
  {
    prerequisites: addressLinks(record.prerequisite, record.id, false),
    dependencies: addressLinks(record.dependency, record.id, true),
    details: record.group
      ? detailBlocks.filter(item => sameRange(record, item))
      : records.filter(item => item.parent === record.id),
    summaries: record.group ? [] : mainRecords.filter(item => sameRange(record, item)),
    parents: record.parent ? records.filter(item => item.id === record.parent) : [],
    usedBy: [],
  },
]));

for (const record of mainRecords) {
  const links = relatedById.get(record.id);
  const targets = new Set([...links.prerequisites, ...links.dependencies].flatMap(link => link.targets));
  for (const target of targets) relatedById.get(target.id).usedBy.push(record);
}

export function relations(record) {
  return relatedById.get(record.id);
}
