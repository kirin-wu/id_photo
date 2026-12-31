<template>
  <main class="address-tool">
    <div class="workspace">
      <section class="panel lookup" aria-label="地址查询">
        <aside class="filter-rail">
          <button type="button" class="filter-toggle" :aria-expanded="filtersOpen" aria-controls="address-filters" @click="filtersOpen = !filtersOpen">筛选条件 {{ filtersOpen ? '收起' : '展开' }}</button>
          <div id="address-filters" class="filters" :class="{ expanded: filtersOpen }">
          <label>
            功能分类
            <select v-model="group">
              <option value="all">全部地址</option>
              <optgroup label="常用功能">
                <option v-for="title in commonGroups" :key="title">{{ title }}</option>
              </optgroup>
              <optgroup label="地址索引">
                <option value="">全部主要功能</option>
                <option value="details">详细地址表</option>
              </optgroup>
              <optgroup label="专项功能">
                <option v-for="item in otherGroups" :key="item.title">{{ item.title }}</option>
              </optgroup>
            </select>
          </label>
          <fieldset class="radio-filter">
            <legend>寄存器区</legend>
            <label><input v-model="type" type="radio" name="modbus-register" value="" /> 全部</label>
            <label><input v-model="type" type="radio" name="modbus-register" value="3x" /> <b data-register="3x">3x</b> 输入寄存器</label>
            <label><input v-model="type" type="radio" name="modbus-register" value="4x" /> <b data-register="4x">4x</b> 保持寄存器</label>
          </fieldset>
          <fieldset class="radio-filter">
            <legend>机器人范围</legend>
            <label><input v-model="robotScope" type="radio" name="modbus-scope" value="" /> 不限</label>
            <label v-for="scope in ['当前机器人', '全部机器人']" :key="scope">
              <input v-model="robotScope" type="radio" name="modbus-scope" :value="scope" />
              <span class="function-scope" :data-scope="scope">{{ scope }}</span>
            </label>
          </fieldset>
          </div>
        </aside>

        <header class="list-heading">
          <h2 ref="resultsHeading" tabindex="-1">{{ addressQuery ? '跨分类地址搜索' : group === 'details' ? '详细地址表' : group === 'all' ? '全部地址' : group || '全部主要功能' }}</h2>
          <input v-model="query" aria-label="搜索地址或描述功能" type="search" placeholder="输入地址或描述功能，如「所有机器人上电」" />
          <a class="source-download" :href="sourceWorkbookUrl" download="Modbus地址列表码 V1.0.1.xlsx">下载源表</a>
        </header>
        <div ref="resultsPanel" class="results" aria-label="地址结果">
          <table>
            <thead>
              <tr>
                <th scope="col" class="ordinal">序号</th>
                <th scope="col">功能</th>
                <th scope="col">原表地址 <small>从 1 开始</small></th>
                <th scope="col">PLC 地址 <small>从 0 开始</small></th>
                <th scope="col" class="write-column">读写值及含义</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="({ record, scope, title }, index) in displayRows" :key="record.id">
                <td class="ordinal">{{ (page - 1) * pageSize + index + 1 }}</td>
                <td>
                  <button class="record-button" type="button" aria-haspopup="dialog" @click="open(record)">
                    <span>{{ title }}</span>
                    <span v-if="scope" class="function-scope" :data-scope="scope">{{ scope }}</span>
                  </button>
                  <small v-if="addressQuery || !group || group === 'all'">{{ record.group || "详细地址表" }}</small>
                </td>
                <td><span class="mobile-label">原表地址（从 1 开始）</span><code><b :data-register="record.type">{{ record.type }}</b> {{ record.address }}</code></td>
                <td class="plc-value"><span class="mobile-label">PLC 地址（从 0 开始）</span><code>{{ record.plc }}</code></td>
                <td class="write-column">
                  <small v-if="record.type === '3x'">只读</small>
                  <template v-if="record.description">
                    <small v-if="record.descriptionRow">详细地址表 · 第 {{ record.descriptionRow }} 行</small>
                    <template v-for="(part, i) in record.description.split(/(\d+(?=[：:])|写\s*\d+)/)" :key="i">
                      <strong v-if="i % 2">{{ part }}</strong><template v-else>{{ part }}</template>
                    </template>
                  </template>
                  <span v-else-if="record.type === '3x'">{{ record.id === 'm8' ? '当前选中的机器人编号' : record.name }}</span>
                  <small v-else>原表未注明</small>
                  <small v-if="record.sourceNote" class="source-note">{{ record.sourceNote }}</small>
                  <small v-if="record.writeReference">配套写入 · 4x {{ record.writeReference.address }}：{{ record.writeReference.description }}</small>
                </td>
              </tr>
            </tbody>
          </table>
          <p v-if="!matches.length" class="empty">没有匹配的地址。</p>
        </div>

        <footer class="pagination">
          <span aria-live="polite">{{ matches.length }} 条 · {{ page }} / {{ pageCount }} 页</span>
          <button type="button" :disabled="page === 1" @click="changePage(-1)">上一页</button>
          <button type="button" :disabled="page === pageCount" @click="changePage(1)">下一页</button>
        </footer>
      </section>

      <dialog ref="detailDialog" class="detail-dialog" aria-labelledby="address-detail-title" @close="resetDetail">
        <div class="detail-toolbar">
          <button v-if="detailHistory.length" type="button" @click="goBack">返回上一条</button>
          <button type="button" autofocus @click="detailDialog.close()">关闭</button>
        </div>
        <div ref="detailPanel" class="details">
          <template v-if="selected">
            <div class="provenance">{{ selected.group ? selected.group + " · 主要功能" : "详细地址表" }}第 {{ selected.id.slice(1) }} 行</div>
            <h2 id="address-detail-title">{{ selected.name }}</h2>
            <dl class="address-pair">
              <div><dt>原表地址</dt><dd><code><b :data-register="selected.type">{{ selected.type }}</b> {{ selected.address }}</code></dd></div>
              <div><dt>PLC 逻辑地址</dt><dd><code>{{ selected.plc }}</code></dd></div>
              <div v-if="selected.size">
                <dt>{{ selected.group ? "占用地址长度" : "数据类型 / 占位数" }}</dt><dd>{{ selected.size }}</dd>
              </div>
            </dl>
            <p v-if="selected.sourceNote" class="source-note">{{ selected.sourceNote }}</p>
            <small v-if="selected.descriptionRow">详细地址表 · 第 {{ selected.descriptionRow }} 行</small>
            <p v-if="selected.description" class="source-text">{{ selected.description }}</p>
            <p v-if="selected.writeReference">配套写入 · 4x {{ selected.writeReference.address }}（{{ selected.writeReference.name }}）：{{ selected.writeReference.description }}</p>
            <p v-if="selected.note" class="note source-text">{{ selected.note }}</p>
  
            <section v-for="section in relationSections" :key="section.title" class="relation">
              <h3>{{ section.title }}</h3>
              <p v-if="section.text" class="source-text">{{ section.text }}</p>
              <ul v-if="section.links?.length" class="link-list">
                <li v-for="link in section.links" :key="link.value">
                  <span class="link-address"><code>{{ link.value }}</code> · PLC <code>{{ link.plc }}</code></span>
                  <button v-for="target in link.targets" :key="target.id" class="relation-button" type="button" @click="open(target)">
                    <code><b :data-register="target.type">{{ target.type }}</b> {{ target.address }}</code> {{ target.name }}
                  </button>
                  <small v-if="!link.targets.length">{{ link.self ? '本条地址' : '表内未定位到对应条目' }}</small>
                </li>
              </ul>
              <button v-for="target in section.records" :key="target.id" class="relation-button" type="button" @click="open(target)">
                <code><b :data-register="target.type">{{ target.type }}</b> {{ target.address }}</code> {{ target.name }}
              </button>
            </section>
            <details v-if="groupNotes.length" class="relation">
              <summary>分类备注</summary>
              <p v-for="note in groupNotes" :key="note" class="source-text">{{ note }}</p>
            </details>
            <p class="provenance">来源《Modbus地址列表码 V1.0.1》</p>
          </template>
        </div>
      </dialog>
    </div>
  </main>
</template>

<script setup>
import { computed, nextTick, ref, watch } from "vue";
import { groups, matchesAddress, parseAddress, records, relations } from "./address-index";
import { createAddressSearch } from "./address-search";
import sourceWorkbookUrl from "./Modbus地址列表码 V1.0.1.xlsx?url";

const query = ref(new URLSearchParams(window.location.search).get("q") ?? "");
const filtersOpen = ref(false);
const group = ref("all");
const commonGroups = ["机器人运动相关", "基础通用功能", "全局位置变量", "读取电机信息"];
const otherGroups = groups.filter(item => !commonGroups.includes(item.title));
const type = ref("");
const robotScope = ref("");
const page = ref(1);
const selected = ref(null);
const detailHistory = ref([]);
const detailDialog = ref(null);
const resultsPanel = ref(null);
const resultsHeading = ref(null);
const detailPanel = ref(null);
const pageSize = 16;
const searchFunctions = createAddressSearch(records);

const groupNotes = computed(() => groups.find(item => item.title === selected.value?.group)?.notes ?? []);
const addressQuery = computed(() => parseAddress(query.value));
const matches = computed(() => {
  const text = query.value.normalize("NFKC").trim().toLowerCase();
  const address = addressQuery.value;
  const filtered = records.filter(record => {
    // A fully qualified address identifies its own register area across all scopes.
    if (address?.type) {
      return matchesAddress(record, address);
    }
    if (robotScope.value && !record.name.includes(robotScope.value)) return false;
    if (type.value && record.type !== type.value) return false;
    if (address) {
      return matchesAddress(record, address);
    }
    if (group.value === "details" && record.group) return false;
    if (!group.value && !record.group && !text) return false;
    if (group.value && !["details", "all"].includes(group.value) && record.group !== group.value) return false;
    return true;
  });
  if (text && !address) return searchFunctions(filtered, text);
  if (group.value === "all") {
    filtered.sort((a, b) => a.range.start - b.range.start || a.type.localeCompare(b.type));
  }
  return filtered;
});

const pageCount = computed(() => Math.max(1, Math.ceil(matches.value.length / pageSize)));
const pageRecords = computed(() => matches.value.slice((page.value - 1) * pageSize, page.value * pageSize));
const displayRows = computed(() => pageRecords.value.map(record => {
  const parts = /^(全部机器人|单个机器人|当前机器人)[：:]\s*(.+)$/.exec(record.name);
  return { record, scope: parts?.[1], title: parts?.[2] ?? record.name };
}));

watch([query, group, type, robotScope], () => { page.value = 1; });
watch(pageRecords, () => {
  if (resultsPanel.value) resultsPanel.value.scrollTop = 0;
});
watch(selected, () => {
  if (detailPanel.value) detailPanel.value.scrollTop = 0;
});

const relationSections = computed(() => {
  if (!selected.value) return [];
  const record = selected.value;
  const links = relations(record);
  return [
    { title: "前置条件", text: record.prerequisite, links: links.prerequisites },
    { title: "依赖地址", text: record.dependency, links: links.dependencies },
    { title: "主要功能", records: links.summaries },
    { title: "所属地址块", records: links.parents },
    { title: "详细地址", records: links.details },
    { title: "块内地址明细", records: record.group ? links.details.flatMap(block => relations(block).details) : [] },
    { title: "被这些功能引用", records: links.usedBy },
  ].filter(section => section.text || section.records?.length);
});

async function changePage(offset) {
  page.value += offset;
  if (window.matchMedia("(max-width: 760px)").matches) {
    await nextTick();
    resultsHeading.value.focus({ preventScroll: true });
    resultsHeading.value.scrollIntoView({ block: "start" });
  }
}

async function open(record) {
  if (detailDialog.value.open && selected.value && record.id !== selected.value.id) {
    detailHistory.value.push(selected.value);
  }
  selected.value = record;
  await nextTick();
  if (!detailDialog.value.open) detailDialog.value.showModal();
}

function goBack() {
  selected.value = detailHistory.value.pop();
}

function resetDetail() {
  detailHistory.value = [];
  selected.value = null;
}
</script>

<style scoped>
.address-tool { width: 100%; min-width: 0; align-self: start; }
.intro { margin: 6px 0 19px; }
.intro p, .provenance, dt, small, .pagination { color: var(--muted); }
.intro p { margin: 0; }
.panel { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; min-width: 0; height: max(360px, calc(100dvh - 164px)); }
.lookup { display: grid; grid-template-columns: clamp(180px, 17vw, 236px) minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto; overflow: hidden; height: max(400px, calc(100dvh - 118px)); }
.filter-rail { grid-row: 1 / 4; background: #f8fafc; border-right: 1px solid var(--line); }
.filter-toggle { display: none; }
.list-heading { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 18px 24px; }
.mobile-label { display: none; }
.list-heading h2 { margin: 0 auto 0 0; font-size: 15px; font-weight: 600; }
.source-download { color: var(--primary); font-weight: 600; white-space: nowrap; }
.list-heading input { width: min(42%, 320px); padding: 8px 12px; border: 1px solid var(--line); border-radius: 6px; }
.filters { display: grid; grid-template-columns: 1fr; gap: 24px; padding: 22px 16px; }
.filters > label { display: grid; gap: 4px; min-width: 0; font-weight: 600; }
.filters input[type="search"], .filters select { width: 100%; min-width: 0; padding: 7px 8px; color: var(--text); background: var(--panel); border: 1px solid var(--line); border-radius: 5px; }
.radio-filter { display: grid; gap: 10px; min-inline-size: 0; margin: 0; padding: 0; border: 0; }
.radio-filter legend { padding: 0; margin-bottom: 4px; font-weight: 600; }
.radio-filter label { display: inline-flex; align-items: center; gap: 4px; cursor: pointer; white-space: nowrap; }
.radio-filter input { margin: 0; accent-color: var(--primary); }
.results { flex: 1; min-height: 0; overflow: auto; }
table { border-collapse: collapse; width: 100%; }
th, td { padding: 11px clamp(10px, 2vw, 24px); text-align: left; border-bottom: 1px solid #e9edf2; }
th { position: sticky; top: 0; z-index: 1; background: var(--bg); box-shadow: 0 1px var(--line); white-space: nowrap; }
th small { display: block; font-weight: 400; }
td { vertical-align: top; }
td code, .ordinal { font-family: Consolas, ui-monospace, monospace; font-variant-numeric: tabular-nums; }
td code { white-space: nowrap; }
[data-register] { font-weight: 650; padding: 1px 4px; border-radius: 4px; }
[data-register="3x"] { color: #194d88; background: #eaf2fc; }
[data-register="4x"] { color: #794614; background: #fff1dd; }
.write-column { width: 33%; min-width: 15em; line-height: 1.6; }
td.write-column { color: #475569; white-space: pre-line; overflow-wrap: anywhere; }
.source-note { color: #80541b; }
.write-column strong { color: #203754; font-weight: 700; }
.ordinal { width: 1%; white-space: nowrap; color: #64748b; text-align: center; font-size: 13px; }
.plc-value { color: #126563; font-weight: 600; }
td small { display: block; }
.record-button, .relation-button { color: var(--primary); cursor: pointer; text-align: left; }
.record-button { display: inline-flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; background: transparent; border: 0; padding: 0; color: #203754; font: 600 15px/1.55 "Microsoft YaHei", system-ui, sans-serif; }
.function-scope { color: #5d6c7c; font-size: 13px; font-weight: 400; }
.function-scope:is([data-scope="全部机器人"], [data-scope="当前机器人"]) {
  padding: 1px 7px;
  border: 1px solid;
  border-radius: 4px;
  font-weight: 600;
  white-space: nowrap;
}
.function-scope[data-scope="全部机器人"] { color: #592887; background: #efe0ff; border-color: #c8a3e5; }
.function-scope[data-scope="当前机器人"] { color: #10553c; background: #d6f3e3; border-color: #8dcaab; }
.results tbody tr:hover { background: #f6f9fd; }
.record-button:hover, .relation-button:hover { text-decoration: underline; }
.pagination { display: flex; justify-content: flex-end; align-items: center; flex-wrap: wrap; gap: 8px; padding: 12px; }
.pagination button, .detail-toolbar button { border: 1px solid var(--line); border-radius: 5px; padding: 4px 8px; background: var(--panel); color: var(--text); cursor: pointer; }
.pagination button:disabled { opacity: .45; cursor: default; }
.detail-dialog { width: min(680px, calc(100% - 24px)); max-height: min(82dvh, 760px); padding: 0; color: var(--text); background: var(--panel); border: 1px solid var(--line); border-radius: 8px; box-shadow: var(--shadow); }
.detail-dialog[open] { display: flex; flex-direction: column; }
.detail-dialog::backdrop { background: rgb(23 32 51 / 38%); }
.detail-toolbar { display: flex; justify-content: flex-end; gap: 8px; padding: 10px 14px; border-bottom: 1px solid var(--line); }
.details { padding: 16px; min-height: 0; overflow: auto; }
.provenance { font-size: 12px; }
h2 { font-size: 21px; margin: 5px 0 12px; }
.address-pair { display: flex; flex-wrap: wrap; gap: 12px 22px; background: var(--bg); border-radius: 6px; padding: 10px; margin: 0; }
dd { margin: 2px 0 0; font-weight: 700; }
.source-text { white-space: pre-wrap; overflow-wrap: anywhere; }
.note { color: var(--muted); }
.relation { margin-top: 14px; border-top: 1px solid var(--line); padding-top: 10px; }
h3, .relation p { margin: 0 0 6px; }
h3 { font-size: 14px; }
.link-list { list-style: none; margin: 0; padding: 0; }
.link-list li { margin-bottom: 7px; }
.link-address, .link-list small { display: block; color: var(--muted); }
.relation-button { display: block; padding: 5px 7px; margin: 4px 0; border-radius: 5px; border: 1px solid var(--line); background: var(--panel); }
.empty { color: var(--muted); padding: 0 12px; }
@media (max-width: 760px) {
  .lookup { height: auto; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto; }
  .filter-rail { grid-row: auto; border-right: 0; border-bottom: 1px solid var(--line); }
  .filter-toggle { display: block; width: 100%; padding: 9px 14px; text-align: left; background: transparent; color: var(--primary); border: 0; }
  .filters { display: none; }
  .filters.expanded { display: grid; gap: 10px; padding: 8px 14px 14px; }
  .radio-filter { display: flex; flex-wrap: wrap; }
  .list-heading { padding: 12px; flex-wrap: wrap; }
  .list-heading input { order: 1; flex: 1 1 100%; min-width: 0; font-size: 16px; }
  .list-heading h2 { scroll-margin-top: 12px; }
  .radio-filter label, .record-button, .source-download { display: inline-flex; align-items: center; min-height: 44px; }
  .source-download { padding-inline: 6px; }
  .filters select { min-height: 44px; font-size: 16px; }
  .record-button { width: 100%; color: var(--primary); }
  .detail-toolbar button, .relation-button { min-height: 44px; }
  .detail-dialog { max-height: 90dvh; }
  .details { overscroll-behavior: contain; }
  .pagination span { margin-inline-end: auto; }
  table, tbody { display: block; }
  thead, .ordinal { display: none; }
  tbody tr { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; padding: 12px; border-top: 1px solid var(--line); }
  td { padding: 0; border: 0; overflow-wrap: anywhere; }
  td:nth-child(2), td.write-column { grid-column: 1 / -1; }
  td.write-column { width: auto; min-width: 0; }
  td code { white-space: normal; }
  .mobile-label { display: block; color: var(--muted); font-size: 12px; font-weight: 400; }
  .pagination button, .filter-toggle, .list-heading input { min-height: 44px; }
}
</style>
