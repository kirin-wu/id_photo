<template>
  <main class="ethercat-page">
    <aside class="ethercat-toc panel" aria-label="本页目录">
      <div class="toc-heading">
        <span class="eyebrow">本页目录</span>
        <span class="toc-caption">快速跳转</span>
      </div>
      <nav class="toc-nav">
        <a v-for="item in tocItems.filter(({ id }) => id !== 'commands')" :key="item.id" :href="`#${item.id}`" :class="{ active: activeSection === item.id }" :aria-current="activeSection === item.id ? 'location' : undefined">
          <span class="toc-index">{{ item.index }}</span>
          <span>{{ item.label }}</span>
        </a>
        <button class="toc-command-link" type="button" :class="{ active: activeSection === 'commands' }" :aria-current="activeSection === 'commands' ? 'location' : undefined" @click="openCommandDialog">
          <span class="toc-index">04</span>
          <span>常用命令速查</span>
        </button>
      </nav>
    </aside>

    <div class="ethercat-tool">
    <section class="reference-header panel" id="overview">
      <div class="eyebrow"><Network :size="18" /><span>ETHERCAT / CiA 402</span></div>
      <div class="reference-title-row">
        <h1>EtherCAT 常用对象速查</h1>
        <button class="command-open-button" type="button" @click="openCommandDialog"><Terminal :size="17" />常用命令</button>
      </div>
      <p>以 PLC / 主站视角区分输入与输出，查看伺服驱动器常用对象。</p>
    </section>

    <section class="direction-cards" id="direction-overview" aria-label="PDO 数据方向">
      <article class="direction-card output-card">
        <div class="direction-heading"><h2>主站输出</h2><span>驱动器 RxPDO</span></div>
        <p class="data-flow">PLC / 主站 <ArrowRight :size="20" aria-hidden="true" /> 伺服驱动器</p>
        <p>主站发送指令，驱动器接收：控制字、目标位置、目标速度等。</p>
      </article>
      <article class="direction-card input-card">
        <div class="direction-heading"><h2>主站输入</h2><span>驱动器 TxPDO</span></div>
        <p class="data-flow">伺服驱动器 <ArrowRight :size="20" aria-hidden="true" /> PLC / 主站</p>
        <p>驱动器发送反馈，主站接收：状态字、实际位置、实际速度等。</p>
      </article>
    </section>

    <section class="diagnostic-grid" id="diagnostics" aria-label="EtherCAT 信息读取与状态字解析">
      <article class="status-decoder panel">
        <div class="section-heading">
          <div>
            <div class="eyebrow"><Activity :size="17" /><span>CiA 402 / 0x6041</span></div>
            <h2>状态字解析</h2>
          </div>
          <span class="object-tag">uint16</span>
        </div>
        <p class="section-intro">粘贴 <code>ethercat upload</code> 的返回值，自动识别十六进制状态字与 CiA 402 驱动状态。</p>
        <label class="status-input-label" for="statusword-input">状态字或命令输出</label>
        <div class="status-input-row">
          <input id="statusword-input" v-model="statusInput" type="text" inputmode="text" placeholder="例如：0x1237 4663" autocomplete="off" />
          <button type="button" class="primary-button" @click="decodeStatus">解析</button>
        </div>
        <p v-if="statusError" class="status-error" role="alert">{{ statusError }}</p>
        <div v-else-if="decodedStatus" class="decode-result" aria-live="polite">
          <div class="state-summary">
            <span class="hex-value">{{ decodedStatus.hex }}</span>
            <div><strong>{{ decodedStatus.state.label }}</strong><span>{{ decodedStatus.state.english }}</span></div>
          </div>
          <p class="state-explanation">{{ decodedStatus.state.description }}</p>
          <div class="decode-meta"><span>十进制 {{ decodedStatus.value }}</span><span>状态掩码 <code>{{ decodedStatus.maskedHex }}</code></span></div>
          <ul class="bit-list" aria-label="状态字置位标志">
            <li v-for="bit in decodedStatus.activeBits" :key="bit.bit"><code>bit {{ bit.bit }}</code><span>{{ bit.name }}</span><small>{{ bit.detail }}</small></li>
          </ul>
        </div>
        <div class="sample-row" aria-label="状态字示例">
          <span>快速示例</span>
          <button type="button" @click="loadStatusSample('0x1237 4663')">0x1237 · 运行</button>
          <button type="button" @click="loadStatusSample('0x0231 561')">0x0231 · 待使能</button>
        </div>
      </article>

      <article class="read-panel panel">
        <div class="section-heading">
          <div>
            <div class="eyebrow"><Server :size="17" /><span>IGH ETHERCAT CLI</span></div>
            <h2>读取主站 / 从站信息</h2>
          </div>
          <span class="object-tag">只读</span>
        </div>
        <p class="section-intro">在运行 EtherCAT 主站的 Ubuntu 终端执行。<code>-p 1</code> 表示位置为 1 的从站；从站编号以 <code>ethercat slaves</code> 输出为准。</p>
        <div class="command-list">
          <div v-for="command in readCommands" :key="command.id" class="command-item">
            <div class="command-copy-row"><code>{{ command.command }}</code><button type="button" :aria-label="`复制 ${command.title} 命令`" @click="copyCommand(command)"><Check v-if="copiedCommand === command.id" :size="16" /><Copy v-else :size="16" /></button></div>
            <strong>{{ command.title }}</strong><p>{{ command.description }}</p>
          </div>
        </div>
      </article>
    </section>

    <section class="objects-panel panel" id="objects" aria-labelledby="objects-title">
      <div class="table-toolbar">
        <h2 id="objects-title">常用对象</h2>
        <label class="search-field">
          <Search :size="18" aria-hidden="true" />
          <input v-model="query" type="search" aria-label="搜索对象索引或名称" placeholder="搜索 603F、6041、速度…" autocomplete="off" />
        </label>
      </div>
      <div class="filter-bar">
        <div class="direction-filter" role="group" aria-label="按主站方向筛选">
          <button v-for="option in filters" :key="option.value" type="button" :class="{ active: direction === option.value }" :aria-pressed="direction === option.value" @click="setDirection(option.value)">
            {{ option.label }}
          </button>
        </div>
        <span class="result-count" role="status">共 {{ filteredObjects.length }} 项</span>
      </div>
      <div class="table-scroll" role="region" aria-label="CiA 402 常用对象表，可横向滚动" tabindex="0">
        <table>
          <thead><tr><th scope="col">索引</th><th scope="col">对象名称</th><th scope="col">DataType</th><th scope="col">主站方向</th><th scope="col">PDO 方向¹</th><th scope="col">含义 / 用途</th></tr></thead>
          <tbody>
            <tr v-for="object in pagedObjects" :key="object.index">
              <td><code>{{ object.index }}</code></td>
              <td><strong>{{ object.name }}</strong><span class="english-name">{{ object.english }}</span></td>
              <td><code class="datatype-code">{{ object.dataType }}</code><span class="bit-length">{{ object.bitLen }} bit</span></td>
              <td><span class="direction-badge" :class="object.direction">{{ object.direction === 'output' ? '主站输出' : '主站输入' }}</span></td>
              <td>{{ object.pdo }}</td>
              <td>{{ object.description }}</td>
            </tr>
            <tr v-if="!filteredObjects.length"><td colspan="6" class="empty-state">没有匹配的对象，请尝试其他索引、名称或方向。</td></tr>
          </tbody>
        </table>
      </div>
      <ul v-if="pagedObjects.length" class="mobile-objects" aria-label="CiA 402 常用对象列表">
        <li v-for="object in pagedObjects" :key="object.index" class="object-card">
          <div class="object-card-heading">
            <code>{{ object.index }}</code>
            <span class="direction-badge" :class="object.direction">{{ object.direction === 'output' ? '主站输出' : '主站输入' }}</span>
          </div>
          <h3>{{ object.name }}</h3>
          <span class="english-name">{{ object.english }}</span>
          <p class="object-datatype">DataType：<strong>{{ object.dataType }}</strong>（{{ object.bitLen }} bit）</p>
          <p class="object-pdo">驱动器 PDO 方向¹：<strong>{{ object.pdo }}</strong></p>
          <p class="object-description">{{ object.description }}</p>
        </li>
      </ul>
      <p v-else class="mobile-objects empty-state">没有匹配的对象，请尝试其他索引、名称或方向。</p>
      <section class="entry-builder" aria-labelledby="entry-builder-title">
        <div class="entry-builder-heading">
          <div>
            <div class="eyebrow"><Copy :size="16" /><span>ENI / PDO XML</span></div>
            <h3 id="entry-builder-title">快捷复制 Entry</h3>
          </div>
          <span class="result-count">输入索引自动生成</span>
        </div>
        <div class="entry-builder-controls">
          <label for="entry-index-input">索引</label>
          <input id="entry-index-input" v-model="entryIndexInput" type="text" inputmode="text" placeholder="例如 0x6040" autocomplete="off" />
          <label for="entry-subindex-input">SubIndex</label>
          <input id="entry-subindex-input" v-model="entrySubIndexInput" type="text" inputmode="numeric" placeholder="0" autocomplete="off" />
          <button class="primary-button" type="button" @click="copyEntryXml"><Check v-if="entryCopied" :size="16" />{{ entryCopied ? '已复制' : '复制 Entry' }}</button>
        </div>
        <p v-if="entryError" class="entry-error" role="alert">{{ entryError }}</p>
        <div v-else class="entry-preview-wrap">
          <div class="entry-match">{{ entryObject ? `${entryObject.name} · ${entryObject.dataType} · ${entryObject.bitLen} bit` : '未匹配标准对象，按当前输入生成' }}</div>
          <pre class="entry-preview"><code>{{ entryXml }}</code></pre>
        </div>
      </section>
      <nav v-if="totalPages > 1" class="pagination" aria-label="对象表分页">
        <button class="page-button" type="button" title="上一页" aria-label="上一页" :disabled="currentPage === 1" @click="currentPage -= 1">
          <ChevronLeft :size="18" />
        </button>
        <span>第 {{ currentPage }} / {{ totalPages }} 页</span>
        <button class="page-button" type="button" title="下一页" aria-label="下一页" :disabled="currentPage === totalPages" @click="currentPage += 1">
          <ChevronRight :size="18" />
        </button>
      </nav>
      <p class="table-note">¹ PDO 方向表示对象映射后的数据流向，不代表设备默认已映射或一定支持映射。索引使用十六进制表示。</p>
    </section>

    <section class="notes-panel panel" id="notes" aria-labelledby="notes-title">
      <h2 id="notes-title">怎么理解 PDO 和 SDO？</h2>
      <dl>
        <div><dt>Rx / Tx 以驱动器为参照</dt><dd>Rx 是从站接收，对应主站输出；Tx 是从站发送，对应主站输入。上表统一采用主站视角。</dd></div>
        <div><dt>PDO 周期交换，SDO 按需读写</dt><dd>PDO 常用于周期交换控制与反馈数据；SDO 通过索引和子索引访问参数。同一个对象可能同时支持 SDO 访问和 PDO 映射，SDO 不固定属于输入或输出。</dd></div>
        <div><dt>如何读取并判断 0x6041</dt><dd>使用 <code>ethercat upload -p 1 0x6041 0x00 -t uint16</code>。例如 <code>0x1237 4663</code> 经过 CiA 402 状态掩码 <code>0x006F</code> 后为 <code>0x0027</code>，即“操作使能”；<code>0x0231 561</code> 为 <code>0x0021</code>，即“准备切换到使能”，并非驱动器已处于操作使能。</dd></div>
        <div><dt>0x603F 是错误码</dt><dd>可通过 SDO 按需读取；如果驱动器支持并配置了映射，也可通过 TxPDO 周期反馈。它不是控制字。</dd></div>
        <div><dt>以设备 ESI 文件和手册为准</dt><dd>CiA 402 定义对象的标准含义。实际支持的对象、读写权限、PDO 映射、默认布局以及数值单位和缩放，需要核对具体驱动器。</dd></div>
      </dl>
    </section>
    </div>

    <dialog ref="commandDialog" class="command-dialog" aria-labelledby="commands-title" @click="handleDialogClick" @close="activeSection = 'overview'">
      <section class="command-reference" id="commands">
        <div class="section-heading command-heading">
          <div><div class="eyebrow"><Terminal :size="17" /><span>IGH ETHERCAT</span></div><h2 id="commands-title">常用命令速查</h2></div>
          <div class="dialog-heading-actions">
            <span class="result-count">★ 推荐优先掌握</span>
            <button class="dialog-close-button" type="button" aria-label="关闭常用命令速查" @click="closeCommandDialog"><X :size="19" /></button>
          </div>
        </div>
        <div class="command-table-scroll" role="region" aria-label="EtherCAT 命令速查表，可横向滚动" tabindex="0">
          <table class="command-table">
            <thead><tr><th scope="col">命令</th><th scope="col">用途</th><th scope="col">常用度</th></tr></thead>
            <tbody><tr v-for="command in commands" :key="command.name"><td><code>{{ command.name }}</code></td><td>{{ command.description }}</td><td><span class="popularity" :class="{ top: command.popularity === '★★' }">{{ command.popularity || '—' }}</span></td></tr></tbody>
          </table>
        </div>
      </section>
    </dialog>
  </main>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { Activity, ArrowRight, Check, ChevronLeft, ChevronRight, Copy, Network, Search, Server, Terminal, X } from "lucide-vue-next";

const query = ref("");
const direction = ref("all");
const currentPage = ref(1);
const activeSection = ref("overview");
const commandDialog = ref(null);
const statusInput = ref("0x1237 4663");
const statusError = ref("");
const statusValue = ref(0x1237);
const copiedCommand = ref("");
const entryIndexInput = ref("0x6040");
const entrySubIndexInput = ref("0");
const entryCopied = ref(false);
const entryError = ref("");
const pageSize = 10;
const filters = [
  { value: "all", label: "全部对象" },
  { value: "output", label: "主站输出 · RxPDO" },
  { value: "input", label: "主站输入 · TxPDO" },
];
const tocItems = [
  { id: "overview", index: "01", label: "页面概览" },
  { id: "direction-overview", index: "02", label: "PDO 数据方向" },
  { id: "diagnostics", index: "03", label: "状态与信息读取" },
  { id: "commands", index: "04", label: "常用命令速查" },
  { id: "objects", index: "05", label: "CiA 402 常用对象" },
  { id: "notes", index: "06", label: "PDO / SDO 说明" },
];
const objects = [
  { index: "0x6040", name: "控制字", english: "Controlword", dataType: "UINT16", bitLen: 16, direction: "output", pdo: "RxPDO", description: "请求使能、停机、故障复位。" },
  { index: "0x6060", name: "运行模式设置", english: "Modes of operation", dataType: "INT8", bitLen: 8, direction: "output", pdo: "RxPDO", description: "请求位置、速度、转矩等运行模式。" },
  { index: "0x607A", name: "目标位置", english: "Target position", dataType: "INT32", bitLen: 32, direction: "output", pdo: "RxPDO", description: "主站下发的位置指令。" },
  { index: "0x60FF", name: "目标速度", english: "Target velocity", dataType: "INT32", bitLen: 32, direction: "output", pdo: "RxPDO", description: "主站下发的速度指令。" },
  { index: "0x6071", name: "目标转矩", english: "Target torque", dataType: "INT16", bitLen: 16, direction: "output", pdo: "RxPDO", description: "主站下发的转矩指令。" },
  { index: "0x60FE", name: "数字输出", english: "Digital outputs", dataType: "UINT32", bitLen: 32, direction: "output", pdo: "RxPDO", description: "主站输出数字量，常用于抱闸、通用 IO 或厂商自定义输出。具体位定义以驱动器手册为准。" },
  { index: "0x6041", name: "状态字", english: "Statusword", dataType: "UINT16", bitLen: 16, direction: "input", pdo: "TxPDO", description: "反馈驱动器的使能、运行、故障等状态。" },
  { index: "0x6061", name: "运行模式显示", english: "Modes of operation display", dataType: "INT8", bitLen: 8, direction: "input", pdo: "TxPDO", description: "反馈驱动器实际采用的运行模式。" },
  { index: "0x6064", name: "实际位置", english: "Position actual value", dataType: "INT32", bitLen: 32, direction: "input", pdo: "TxPDO", description: "驱动器的位置反馈。" },
  { index: "0x606C", name: "实际速度", english: "Velocity actual value", dataType: "INT32", bitLen: 32, direction: "input", pdo: "TxPDO", description: "驱动器的速度反馈，单位与缩放以手册为准。" },
  { index: "0x6077", name: "实际转矩", english: "Torque actual value", dataType: "INT16", bitLen: 16, direction: "input", pdo: "TxPDO", description: "驱动器的转矩反馈。" },
  { index: "0x603F", name: "错误码", english: "Error code", dataType: "UINT16", bitLen: 16, direction: "input", pdo: "TxPDO（若支持）", description: "查看故障原因；也可通过 SDO 按需读取。" },
];
const readCommands = [
  { id: "master", title: "主站与网卡信息", command: "ethercat master", description: "查看主站状态、链路状态、工作计数器与绑定的以太网设备。" },
  { id: "slaves", title: "从站列表与应用层状态", command: "ethercat slaves -v", description: "查看从站位置、别名、厂商/产品信息、AL 状态及详细配置。" },
  { id: "statusword", title: "读取 1 号从站状态字", command: "ethercat upload -p 1 0x6041 0x00 -t uint16", description: "读取 CiA 402 状态字；把返回的 0xXXXX 粘贴到左侧即可解析。" },
  { id: "error", title: "读取 1 号从站错误码", command: "ethercat upload -p 1 0x603F 0x00 -t uint16", description: "读取当前错误码。错误码定义以具体驱动器手册为准。" },
];
const commands = [
  { name: "alias", description: "写入从站别名地址", popularity: "" },
  { name: "config", description: "显示从站配置", popularity: "★" },
  { name: "crc", description: "读 CRC 错误寄存器，判断通信质量", popularity: "★" },
  { name: "cstruct", description: "生成从站 PDO 信息的 C 语言结构", popularity: "" },
  { name: "data", description: "输出二进制域过程数据", popularity: "" },
  { name: "debug", description: "设置主站调试级别", popularity: "" },
  { name: "diag", description: "输出从站 ESC 错误寄存器", popularity: "★" },
  { name: "domains", description: "显示已配置的域", popularity: "" },
  { name: "download", description: "向从站写 SDO 条目", popularity: "" },
  { name: "foe_read", description: "通过 FoE 从从站读文件", popularity: "" },
  { name: "foe_write", description: "通过 FoE 向从站写文件", popularity: "" },
  { name: "graph", description: "输出总线拓扑图", popularity: "★" },
  { name: "master", description: "显示主站和以太网设备信息", popularity: "★★" },
  { name: "pcap", description: "输出二进制 pcap 抓包数据", popularity: "" },
  { name: "pdos", description: "列出同步管理器、PDO 分配与映射", popularity: "★" },
  { name: "reg_read", description: "读从站寄存器", popularity: "" },
  { name: "reg_write", description: "写从站寄存器", popularity: "" },
  { name: "reg_rdwr", description: "读写从站寄存器", popularity: "" },
  { name: "reboot", description: "请求从站硬件重启", popularity: "" },
  { name: "rescan", description: "重新扫描总线", popularity: "★" },
  { name: "sdos", description: "列出 SDO 字典", popularity: "★" },
  { name: "sii_read", description: "读从站 SII 内容（厂商、型号）", popularity: "★" },
  { name: "sii_write", description: "写从站 SII 内容", popularity: "" },
  { name: "slaves", description: "显示总线上的从站", popularity: "★★" },
  { name: "soe_read", description: "读从站 SoE IDN", popularity: "" },
  { name: "soe_write", description: "写从站 SoE IDN", popularity: "" },
  { name: "states", description: "请求 / 查看应用层状态", popularity: "★" },
  { name: "upload", description: "从从站读 SDO 条目", popularity: "★" },
  { name: "version", description: "显示版本信息", popularity: "" },
  { name: "xml", description: "生成从站信息 XML", popularity: "★" },
];
const stateDefinitions = {
  0x0000: { label: "未准备切换", english: "Not ready to switch on", description: "驱动器正在初始化，尚不能接受使能流程。" },
  0x0040: { label: "切换使能已禁用", english: "Switch on disabled", description: "驱动器未允许切换到使能，通常需要按 CiA 402 控制字流程解除禁用。" },
  0x0021: { label: "准备切换到使能", english: "Ready to switch on", description: "驱动器已就绪，但尚未切换为 Switched on / Operation enabled。" },
  0x0023: { label: "已切换使能", english: "Switched on", description: "驱动器已切换使能，但未进入 Operation enabled。" },
  0x0027: { label: "操作使能", english: "Operation enabled", description: "驱动器已按 CiA 402 进入操作使能，可以在当前模式下执行运动指令。" },
  0x0007: { label: "快速停止激活", english: "Quick stop active", description: "驱动器正处于快速停止状态；恢复流程取决于控制字与驱动器参数。" },
  0x000f: { label: "故障反应激活", english: "Fault reaction active", description: "驱动器正在执行故障反应，随后通常会进入 Fault。" },
  0x0008: { label: "故障", english: "Fault", description: "驱动器处于故障状态。先读取 0x603F 和驱动器告警信息，再按要求执行故障复位。" },
};
const bitDefinitions = [
  { bit: 0, name: "Ready to switch on", detail: "驱动器已准备好进入使能流程" },
  { bit: 1, name: "Switched on", detail: "驱动器已切换使能" },
  { bit: 2, name: "Operation enabled", detail: "驱动器已进入操作使能" },
  { bit: 3, name: "Fault", detail: "故障有效" },
  { bit: 4, name: "Voltage enabled", detail: "功率级电压已使能" },
  { bit: 5, name: "Quick stop", detail: "快速停止未激活 / 允许正常运行" },
  { bit: 6, name: "Switch on disabled", detail: "切换使能被禁用" },
  { bit: 7, name: "Warning", detail: "存在警告" },
  { bit: 8, name: "Manufacturer specific", detail: "厂商自定义" },
  { bit: 9, name: "Remote", detail: "由远程控制接口控制" },
  { bit: 10, name: "Target reached", detail: "目标到达（模式相关）" },
  { bit: 11, name: "Internal limit active", detail: "内部限位生效" },
  { bit: 12, name: "Operation mode specific", detail: "运行模式相关，需查驱动器手册" },
  { bit: 13, name: "Manufacturer specific", detail: "厂商自定义" },
  { bit: 14, name: "Operation mode specific", detail: "运行模式相关，需查驱动器手册" },
  { bit: 15, name: "Manufacturer specific", detail: "厂商自定义" },
];
const decodedStatus = computed(() => {
  if (statusError.value || statusValue.value === null) return null;
  const value = statusValue.value;
  const masked = value & 0x006f;
  return {
    value,
    hex: formatHex(value),
    maskedHex: formatHex(masked),
    state: stateDefinitions[masked] ?? { label: "非标准组合", english: "Vendor / mode specific", description: "基础 CiA 402 状态位不是标准状态组合；请结合驱动器手册及模式相关位判断。" },
    activeBits: bitDefinitions.filter(({ bit }) => (value & (1 << bit)) !== 0),
  };
});
const filteredObjects = computed(() => {
  const keywords = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return objects.filter((object) => {
    const matchesDirection = direction.value === "all" || direction.value === object.direction;
    const content = `${object.index} ${object.name} ${object.english} ${object.dataType} ${object.pdo} ${object.description}`.toLowerCase();
    return matchesDirection && keywords.every((keyword) => content.includes(keyword));
  });
});
const totalPages = computed(() => Math.max(1, Math.ceil(filteredObjects.value.length / pageSize)));
const pagedObjects = computed(() => {
  const start = (currentPage.value - 1) * pageSize;
  return filteredObjects.value.slice(start, start + pageSize);
});
const entryObject = computed(() => {
  const normalized = normalizeObjectIndex(entryIndexInput.value);
  return objects.find((object) => object.index.toUpperCase() === normalized);
});
const entryXml = computed(() => {
  const normalized = normalizeObjectIndex(entryIndexInput.value);
  const dataType = entryObject.value?.dataType ?? "UINT16";
  const bitLen = entryObject.value?.bitLen ?? 16;
  const subIndex = entrySubIndexInput.value.trim() || "0";
  if (!normalized) return "<Entry>\n  <Index>#x6040</Index>\n  <SubIndex>0</SubIndex>\n  <BitLen>16</BitLen>\n  <Name></Name>\n  <DataType>UINT16</DataType>\n</Entry>";
  return `<Entry>\n  <Index>#x${normalized.slice(2)}</Index>\n  <SubIndex>${subIndex}</SubIndex>\n  <BitLen>${bitLen}</BitLen>\n  <Name>${entryObject.value?.name ?? ""}</Name>\n  <DataType>${dataType}</DataType>\n</Entry>`;
});

let sectionObserver;

watch([query, direction], () => {
  currentPage.value = 1;
});

onMounted(() => {
  sectionObserver = new IntersectionObserver((entries) => {
    const visibleEntry = entries
      .filter((entry) => entry.isIntersecting)
      .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (visibleEntry) activeSection.value = visibleEntry.target.id;
  }, { rootMargin: "-18% 0px -68%", threshold: [0, 0.25, 0.6] });

  tocItems.forEach(({ id }) => {
    const section = document.getElementById(id);
    if (section) sectionObserver.observe(section);
  });
});

onBeforeUnmount(() => {
  sectionObserver?.disconnect();
});

function setDirection(value) {
  direction.value = value;
}

function normalizeObjectIndex(value) {
  const trimmed = value.trim().replace(/^#?x/i, "0x");
  if (!/^0x[0-9a-f]{1,4}$/i.test(trimmed)) return "";
  return `0x${trimmed.slice(2).padStart(4, "0")}`.toUpperCase();
}

function openCommandDialog() {
  activeSection.value = "commands";
  commandDialog.value?.showModal();
}

function closeCommandDialog() {
  commandDialog.value?.close();
}

function handleDialogClick(event) {
  if (event.target === commandDialog.value) closeCommandDialog();
}

function formatHex(value) {
  return `0x${value.toString(16).toUpperCase().padStart(4, "0")}`;
}

function decodeStatus() {
  const hexadecimal = [...statusInput.value.matchAll(/0x([0-9a-f]{1,4})\b/gi)].at(-1);
  const decimal = statusInput.value.trim().match(/^\d+$/);
  const value = hexadecimal ? Number.parseInt(hexadecimal[1], 16) : decimal ? Number.parseInt(decimal[0], 10) : Number.NaN;
  if (!Number.isInteger(value) || value < 0 || value > 0xffff) {
    statusError.value = "请输入 0x0000–0xFFFF，或粘贴包含该十六进制值的 ethercat upload 输出。";
    statusValue.value = null;
    return;
  }
  statusError.value = "";
  statusValue.value = value;
}

function loadStatusSample(sample) {
  statusInput.value = sample;
  decodeStatus();
}

async function copyCommand(command) {
  try {
    await navigator.clipboard.writeText(command.command);
    copiedCommand.value = command.id;
    window.setTimeout(() => { if (copiedCommand.value === command.id) copiedCommand.value = ""; }, 1800);
  } catch {
    copiedCommand.value = "";
  }
}

async function copyEntryXml() {
  const normalized = normalizeObjectIndex(entryIndexInput.value);
  if (!normalized) {
    entryError.value = "请输入有效索引，例如 0x6040。";
    entryCopied.value = false;
    return;
  }
  if (!/^\d+$/.test(entrySubIndexInput.value.trim() || "0")) {
    entryError.value = "SubIndex 请输入十进制数字。";
    entryCopied.value = false;
    return;
  }
  entryError.value = "";
  try {
    await navigator.clipboard.writeText(entryXml.value);
    entryCopied.value = true;
    window.setTimeout(() => { entryCopied.value = false; }, 1800);
  } catch {
    entryError.value = "浏览器未允许自动复制，请手动选中下方 XML。";
    entryCopied.value = false;
  }
}
</script>

<style scoped>
.ethercat-page { width: min(1360px, 100%); min-width: 0; margin: 0 auto; display: grid; grid-template-columns: 220px minmax(0, 1120px); align-items: start; justify-content: center; gap: 20px; }
.ethercat-toc { position: sticky; top: 16px; padding: 18px 12px; }
.toc-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding: 0 8px 12px; border-bottom: 1px solid var(--line); }
.toc-heading .eyebrow { font-size: 13px; }
.toc-caption { color: var(--muted); font-size: 12px; }
.toc-nav { display: grid; gap: 4px; padding-top: 10px; }
.toc-nav a { display: flex; align-items: center; gap: 9px; min-height: 38px; padding: 7px 8px; border-left: 2px solid transparent; border-radius: 0 6px 6px 0; color: var(--muted); font-size: 14px; font-weight: 650; text-decoration: none; transition: color .15s, background .15s, border-color .15s; }
.toc-nav a:hover { background: #f8fafc; color: var(--text); }
.toc-nav a.active { border-left-color: var(--primary); background: #eff6ff; color: #1d4ed8; }
.toc-command-link { display: flex; align-items: center; gap: 9px; min-height: 38px; padding: 7px 8px; border: 0; border-left: 2px solid transparent; border-radius: 0 6px 6px 0; background: transparent; color: var(--muted); font-family: inherit; font-size: 14px; font-weight: 650; line-height: 1.5; text-align: left; cursor: pointer; }
.toc-command-link:hover { background: #f8fafc; color: var(--text); }
.toc-command-link.active { border-left-color: var(--primary); background: #eff6ff; color: #1d4ed8; }
.toc-command-link.active .toc-index { color: #2563eb; }
.toc-index { min-width: 22px; color: #94a3b8; font: 700 11px/1 ui-monospace, SFMono-Regular, Consolas, monospace; }
.toc-nav a.active .toc-index { color: #2563eb; }
.ethercat-tool { width: 100%; min-width: 0; display: grid; align-content: start; gap: 16px; padding-bottom: 24px; font-size: 15px; }
.panel { min-width: 0; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; box-shadow: var(--shadow); }
.reference-header { padding: 24px; scroll-margin-top: 20px; }
.eyebrow { display: flex; align-items: center; gap: 7px; color: #0f766e; font-size: 13px; font-weight: 800; }
h1 { margin: 7px 0; font-size: 28px; line-height: 1.3; }
h2 { margin: 0; font-size: 17px; }
.reference-title-row { display: flex; align-items: center; justify-content: space-between; gap: 18px; }
.reference-title-row h1 { min-width: 0; }
.command-open-button { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; gap: 8px; min-height: 40px; padding: 0 13px; border: 1px solid #bfdbfe; border-radius: 6px; background: #eff6ff; color: #1d4ed8; font-weight: 700; cursor: pointer; }
.command-open-button:hover { border-color: #93c5fd; background: #dbeafe; }
.reference-header p { margin: 0; color: var(--muted); font-size: 15px; }
.direction-cards, .diagnostic-grid, .objects-panel, .notes-panel { scroll-margin-top: 20px; }
.direction-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.direction-card { padding: 20px; border: 1px solid; border-radius: 8px; }
.output-card { background: #eff6ff; border-color: #bfdbfe; color: #1e40af; }
.input-card { background: #f0fdfa; border-color: #99f6e4; color: #115e59; }
.direction-heading { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.direction-heading span { font-size: 13px; font-weight: 700; }
.data-flow { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; font-size: 18px; font-weight: 700; }
.direction-card p:last-child { margin-bottom: 0; font-size: 14px; }
.datatype-code { display: block; color: #0f766e; font-size: 13px; }
.bit-length { display: block; margin-top: 2px; color: var(--muted); font-size: 11px; }
.diagnostic-grid { display: grid; grid-template-columns: minmax(0, 1.12fr) minmax(340px, .88fr); gap: 16px; }
.status-decoder, .read-panel { padding: 20px; }
.section-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.section-heading h2 { margin-top: 5px; }
.object-tag { flex-shrink: 0; padding: 4px 8px; border-radius: 5px; background: #f1f5f9; color: #475569; font: 700 11px/1 ui-monospace, SFMono-Regular, Consolas, monospace; }
.section-intro { margin: 14px 0; color: var(--muted); font-size: 14px; line-height: 1.7; }
.section-intro code, .state-explanation code, dd code { color: #1e3a8a; font: 700 .95em/1.4 ui-monospace, SFMono-Regular, Consolas, monospace; }
.status-input-label { display: block; margin-bottom: 6px; font-size: 13px; font-weight: 700; color: #475569; }
.status-input-row { display: flex; gap: 8px; }
.status-input-row input { flex: 1; width: 100%; min-width: 0; min-height: 42px; padding: 0 12px; border: 1px solid var(--line); border-radius: 7px; outline: none; color: var(--text); font: 600 14px/1.4 ui-monospace, SFMono-Regular, Consolas, monospace; }
.status-input-row input:focus { border-color: var(--primary); box-shadow: 0 0 0 3px #dbeafe; }
.primary-button { min-height: 42px; padding: 0 15px; border: 1px solid #1d4ed8; border-radius: 7px; background: #2563eb; color: #fff; font-weight: 700; cursor: pointer; }
.primary-button:hover { background: #1d4ed8; }
.status-error { margin: 10px 0 0; color: #b91c1c; font-size: 14px; }
.decode-result { margin-top: 14px; padding: 14px; border: 1px solid #bae6fd; border-radius: 8px; background: #f0f9ff; }
.state-summary { display: flex; align-items: center; gap: 12px; }
.hex-value { padding: 7px 9px; border-radius: 6px; background: #0f172a; color: #e0f2fe; font: 800 17px/1.1 ui-monospace, SFMono-Regular, Consolas, monospace; }
.state-summary strong, .state-summary span { display: block; }
.state-summary strong { color: #0c4a6e; font-size: 16px; }
.state-summary div span { margin-top: 3px; color: #64748b; font-size: 12px; }
.state-explanation { margin: 10px 0; color: #334155; font-size: 13px; line-height: 1.6; }
.decode-meta { display: flex; flex-wrap: wrap; gap: 12px; color: #64748b; font-size: 12px; }
.bit-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 10px; margin: 13px 0 0; padding: 12px 0 0; border-top: 1px solid #bae6fd; list-style: none; }
.bit-list li { display: grid; grid-template-columns: auto 1fr; align-items: baseline; gap: 2px 7px; min-width: 0; }
.bit-list code { grid-row: span 2; padding: 2px 4px; border-radius: 3px; background: #dbeafe; color: #1e40af; font-size: 11px; white-space: nowrap; }
.bit-list span { overflow: hidden; color: #334155; font-size: 12px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.bit-list small { color: #64748b; font-size: 11px; line-height: 1.35; }
.sample-row { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; margin-top: 12px; color: var(--muted); font-size: 12px; }
.sample-row button { padding: 5px 8px; border: 1px solid var(--line); border-radius: 5px; background: #fff; color: #334155; font: 600 12px/1.2 ui-monospace, SFMono-Regular, Consolas, monospace; cursor: pointer; }
.sample-row button:hover { border-color: #93c5fd; background: #eff6ff; color: #1d4ed8; }
.command-list { display: grid; gap: 9px; }
.command-item { padding: 10px; border: 1px solid #e2e8f0; border-radius: 7px; background: #f8fafc; }
.command-copy-row { display: flex; align-items: center; gap: 8px; }
.command-copy-row code { flex: 1; min-width: 0; color: #1e3a8a; font-size: 12px; overflow-wrap: anywhere; }
.command-copy-row button { width: 29px; height: 29px; display: grid; flex-shrink: 0; place-items: center; border: 1px solid #cbd5e1; border-radius: 5px; background: #fff; color: #475569; cursor: pointer; }
.command-copy-row button:hover { color: #1d4ed8; border-color: #93c5fd; }
.command-item strong { display: block; margin-top: 7px; font-size: 13px; }
.command-item p { margin: 3px 0 0; color: var(--muted); font-size: 12px; line-height: 1.45; }
.entry-builder { margin-top: 4px; padding: 18px 20px 20px; border-top: 1px solid var(--line); background: #fbfdff; }
.entry-builder-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.entry-builder-heading h3 { margin: 5px 0 0; font-size: 16px; }
.entry-builder-controls { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.entry-builder-controls label { color: #475569; font-size: 12px; font-weight: 700; }
.entry-builder-controls input { width: 124px; min-height: 38px; padding: 0 10px; border: 1px solid var(--line); border-radius: 6px; outline: none; color: var(--text); font: 600 13px/1.4 ui-monospace, SFMono-Regular, Consolas, monospace; }
.entry-builder-controls input:focus { border-color: var(--primary); box-shadow: 0 0 0 3px #dbeafe; }
.entry-builder-controls .primary-button { min-height: 38px; margin-left: auto; }
.entry-preview-wrap { margin-top: 12px; }
.entry-match { margin-bottom: 6px; color: var(--muted); font-size: 12px; }
.entry-preview { max-height: 220px; margin: 0; padding: 13px 15px; overflow: auto; border: 1px solid #dbeafe; border-radius: 7px; background: #0f172a; color: #dbeafe; font: 12px/1.7 ui-monospace, SFMono-Regular, Consolas, monospace; white-space: pre; }
.entry-preview code { color: inherit; font: inherit; }
.entry-error { margin: 10px 0 0; color: #b91c1c; font-size: 13px; }
.command-dialog { width: min(900px, calc(100vw - 40px)); max-width: none; max-height: min(82vh, 760px); padding: 0; overflow: hidden; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); color: var(--text); box-shadow: 0 24px 80px rgba(15, 23, 42, .25); }
.command-dialog::backdrop { background: rgba(15, 23, 42, .48); backdrop-filter: blur(2px); }
.command-reference { overflow: hidden; }
.dialog-heading-actions { display: flex; align-items: center; gap: 12px; }
.dialog-close-button { width: 36px; height: 36px; display: grid; flex-shrink: 0; place-items: center; border: 1px solid var(--line); border-radius: 6px; background: #fff; color: #475569; cursor: pointer; }
.dialog-close-button:hover { border-color: #cbd5e1; background: #f8fafc; color: var(--text); }
.command-heading { padding: 20px 20px 12px; }
.command-table-scroll { max-height: calc(min(82vh, 760px) - 90px); overflow: auto; }
.command-table { min-width: 560px; }
.command-table td { padding: 11px 18px; font-size: 14px; }
.command-table td:first-child { width: 150px; }
.popularity { color: #94a3b8; font-weight: 800; letter-spacing: 1px; }
.popularity:not(.top) { color: #d97706; }
.popularity.top { color: #d97706; }
.table-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 20px 20px 12px; }
.search-field { display: flex; align-items: center; gap: 8px; width: min(360px, 100%); padding: 0 12px; border: 1px solid var(--line); border-radius: 8px; color: var(--muted); }
.search-field:focus-within { border-color: var(--primary); outline: 2px solid #dbeafe; }
.search-field input { width: 100%; min-width: 0; min-height: 42px; border: 0; outline: 0; background: transparent; color: var(--text); }
.filter-bar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; padding: 0 20px 16px; }
.direction-filter { display: flex; flex-wrap: wrap; gap: 6px; }
.direction-filter button { padding: 7px 12px; border: 1px solid var(--line); border-radius: 6px; background: #fff; color: var(--muted); cursor: pointer; }
.direction-filter button:hover { border-color: var(--primary); }
.direction-filter button.active { background: #eff6ff; border-color: #93c5fd; color: #1d4ed8; font-weight: 700; }
.result-count { color: var(--muted); font-size: 13px; }
.table-scroll { overflow-x: auto; }
.mobile-objects { display: none; }
.table-scroll:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }
table { width: 100%; min-width: 800px; border-collapse: collapse; text-align: left; }
th { padding: 13px 18px; background: #f8fafc; color: #475569; font-size: 13px; font-weight: 700; white-space: nowrap; }
td { padding: 15px 18px; border-top: 1px solid #e8edf3; vertical-align: middle; }
tbody tr:hover { background: #f8fbff; }
code { color: #1e3a8a; font: 700 15px/1.5 ui-monospace, SFMono-Regular, Consolas, monospace; }
td strong { font-weight: 600; }
.english-name { display: block; margin-top: 3px; color: var(--muted); font-size: 13px; }
.direction-badge { display: inline-block; padding: 3px 8px; border-radius: 5px; font-size: 12px; font-weight: 700; white-space: nowrap; }
.direction-badge.output { background: #eff6ff; color: #1d4ed8; }
.direction-badge.input { background: #ccfbf1; color: #115e59; }
.empty-state { padding: 36px 18px; text-align: center; color: var(--muted); }
.pagination { display: flex; align-items: center; justify-content: center; gap: 12px; padding: 14px 20px; border-top: 1px solid var(--line); color: var(--muted); font-size: 13px; font-weight: 700; }
.page-button { width: 34px; height: 34px; display: grid; place-items: center; border: 1px solid var(--line); border-radius: 6px; background: #fff; color: var(--text); cursor: pointer; }
.page-button:not(:disabled):hover { border-color: var(--primary); color: var(--primary); }
.page-button:disabled { cursor: not-allowed; opacity: .45; }
.table-note { margin: 0; padding: 14px 20px; border-top: 1px solid var(--line); color: var(--muted); font-size: 12px; }
.notes-panel { padding: 20px; }
dl { display: grid; gap: 16px; margin: 18px 0 0; }
dt { margin-bottom: 4px; font-weight: 700; }
dd { margin: 0; color: var(--muted); font-size: 15px; line-height: 1.75; }
@media (max-width: 760px) {
  .ethercat-page { display: block; }
  .ethercat-toc { position: sticky; z-index: 2; top: 12px; margin-bottom: 12px; padding: 12px; }
  .toc-heading { padding: 0 4px 8px; }
  .toc-nav { display: flex; overflow-x: auto; gap: 6px; padding-top: 8px; scrollbar-width: thin; }
  .toc-nav a { flex: 0 0 auto; min-height: 36px; padding: 7px 9px; border: 1px solid var(--line); border-radius: 6px; font-size: 13px; white-space: nowrap; }
  .toc-nav a.active { border-color: #93c5fd; }
  .toc-command-link { flex: 0 0 auto; min-height: 36px; padding: 7px 9px; border: 1px solid var(--line); border-radius: 6px; font-size: 13px; white-space: nowrap; }
  .toc-command-link.active { border-color: #93c5fd; }
  .toc-index { display: none; }
  .ethercat-tool { gap: 12px; }
  .direction-cards { grid-template-columns: 1fr; gap: 12px; }
  .diagnostic-grid { grid-template-columns: 1fr; gap: 12px; }
  .reference-header, .direction-card, .notes-panel { padding: 16px; }
  .status-decoder, .read-panel { padding: 16px; }
  .entry-builder { padding: 16px; }
  .entry-builder-controls .primary-button { width: 100%; margin-left: 0; }
  .entry-builder-controls input { flex: 1; min-width: 100px; }
  h1 { font-size: 24px; }
  .reference-header p { font-size: 14px; }
  .data-flow { margin: 12px 0 8px; gap: 8px; font-size: 15px; }
  .data-flow svg, .search-field svg { flex-shrink: 0; }
  .direction-card p:last-child { margin-top: 0; }
  .table-toolbar { align-items: stretch; flex-direction: column; padding: 16px 16px 12px; }
  .search-field { width: 100%; }
  .search-field input { min-height: 44px; font-size: 16px; }
  .filter-bar { padding: 0 16px 14px; }
  .direction-filter { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); width: 100%; }
  .direction-filter button { min-height: 44px; padding: 8px 4px; font-size: 12px; }
  .direction-filter button:first-child { grid-column: 1 / -1; }
  .table-scroll { display: none; }
  .command-dialog { width: calc(100vw - 24px); max-height: 86vh; }
  .command-heading { align-items: center; padding: 16px 16px 12px; }
  .dialog-heading-actions { gap: 8px; }
  .dialog-heading-actions .result-count { display: none; }
  .dialog-close-button { width: 40px; height: 40px; }
  .command-table-scroll { max-height: calc(86vh - 78px); }
  .bit-list { grid-template-columns: 1fr; }
  .mobile-objects { display: grid; gap: 12px; margin: 0; padding: 0 16px 16px; list-style: none; }
  .object-card { min-width: 0; padding: 14px; border: 1px solid var(--line); border-radius: 8px; overflow-wrap: anywhere; }
  .object-card-heading { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
  .object-card h3 { margin: 10px 0 0; font-size: 16px; }
  .object-pdo { margin: 12px 0 6px; color: var(--muted); font-size: 12px; }
  .object-pdo strong { color: var(--text); font-weight: 600; }
  .object-description { margin: 0; line-height: 1.7; }
  .mobile-objects.empty-state { padding: 24px 16px; }
  .pagination { gap: 20px; padding: 12px 16px; }
  .page-button { width: 44px; height: 44px; }
  .table-note { padding: 14px 16px; }
}
</style>
