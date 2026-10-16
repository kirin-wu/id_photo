<template>
  <main class="servo-tool">
    <header class="servo-header">
      <div>
        <div class="servo-eyebrow"><Gauge :size="17" /><span>Servo setup</span></div>
        <h1>伺服参数单位换算</h1>
      </div>
      <button class="icon-button" type="button" title="重置" aria-label="重置" @click="resetForm">
        <RotateCcw :size="18" />
      </button>
    </header>

    <nav class="category-tabs" aria-label="参数类型">
      <button
        v-for="item in categories"
        :key="item.id"
        type="button"
        :class="{ active: categoryId === item.id }"
        :aria-pressed="categoryId === item.id"
        @click="selectCategory(item.id)"
      >
        <component :is="item.icon" :size="17" />
        <span>{{ item.label }}</span>
      </button>
    </nav>

    <section class="converter-panel">
      <div class="converter-fields">
        <label class="value-field" for="servo-input-value">
          <span>电机规格 / 输入值</span>
          <input id="servo-input-value" v-model="inputValue" type="text" inputmode="decimal" autocomplete="off" placeholder="输入数值">
          <select v-model="fromUnit" aria-label="输入单位">
            <option v-for="unit in activeCategory.units" :key="unit.id" :value="unit.id">{{ unit.label }}</option>
          </select>
        </label>

        <button class="swap-button" type="button" title="交换输入和输出单位" aria-label="交换输入和输出单位" @click="swapUnits">
          <ArrowRightLeft :size="19" />
        </button>

        <div class="value-field output-field" aria-live="polite">
          <span>伺服调试软件 / 换算结果</span>
          <output class="output-value">{{ resultText }}</output>
          <select v-model="toUnit" aria-label="输出单位">
            <option v-for="unit in activeCategory.units" :key="unit.id" :value="unit.id">{{ unit.label }}</option>
          </select>
        </div>
      </div>

      <label v-if="needsRatedValue" class="rated-field" for="rated-value">
        <span>{{ ratedLabel }}</span>
        <div class="rated-input">
          <input id="rated-value" v-model="ratedValue" type="text" inputmode="decimal" autocomplete="off" :placeholder="ratedPlaceholder">
          <span>{{ activeCategory.ratedUnit }}</span>
        </div>
      </label>

      <div class="result-footer">
        <p class="status-message" :class="{ invalid: validationMessage }">{{ validationMessage || formulaText }}</p>
        <button class="copy-button" type="button" :disabled="!hasResult" title="复制换算结果" @click="copyResult">
          <Clipboard :size="16" /><span>复制结果</span>
        </button>
      </div>
    </section>

    <section class="quick-panel" aria-label="快速选择输出单位">
      <span class="section-label">常用输出单位</span>
      <div class="unit-chips">
        <button
          v-for="unit in activeCategory.units.filter((item) => item.id !== toUnit)"
          :key="unit.id"
          type="button"
          @click="toUnit = unit.id"
        >{{ unit.label }}</button>
      </div>
    </section>

    <aside class="note-panel">
      <Info :size="17" />
      <p>{{ activeCategory.note }}</p>
    </aside>
  </main>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { Activity, ArrowRightLeft, Clipboard, Gauge, Info, RotateCcw, Waves, Weight, Zap } from "lucide-vue-next";

const categories = [
  {
    id: "current", label: "电流", icon: Zap, baseUnit: "A RMS", ratedUnit: "A RMS",
    ratedLabel: "电机额定电流", ratedPlaceholder: "如 4.2", ratedName: "额定电流",
    note: "Apeak 按正弦电流峰值定义，换算关系为峰值 = RMS × √2。额定百分比按电机额定 RMS 电流计算；请确认驱动器显示的是相电流还是线电流。",
    units: [
      { id: "a", label: "A（RMS）", factor: 1 },
      { id: "ma", label: "mA（RMS）", factor: 0.001 },
      { id: "apeak", label: "A（peak）", factor: 1 / Math.SQRT2 },
      { id: "percent", label: "% 额定电流", rated: true },
    ],
  },
  {
    id: "torque", label: "转矩", icon: Activity, baseUnit: "N·m", ratedUnit: "N·m",
    ratedLabel: "电机额定转矩", ratedPlaceholder: "如 2.4", ratedName: "额定转矩",
    note: "kgf·cm 使用标准重力加速度换算（1 kgf·cm = 0.0980665 N·m）。额定百分比需要电机额定转矩作为基准。",
    units: [
      { id: "nm", label: "N·m", factor: 1 },
      { id: "ncm", label: "N·cm", factor: 0.01 },
      { id: "mnm", label: "mN·m", factor: 0.001 },
      { id: "kgfcm", label: "kgf·cm", factor: 0.0980665 },
      { id: "kgfm", label: "kgf·m", factor: 9.80665 },
      { id: "percent", label: "% 额定转矩", rated: true },
    ],
  },
  {
    id: "inductance", label: "电感", icon: Waves, baseUnit: "H",
    note: "电感单位按 H（亨）统一换算。电机规格常以 mH 标注，驱动器参数也可能使用 μH，请留意小数点和量程。",
    units: [
      { id: "h", label: "H", factor: 1 },
      { id: "mh", label: "mH", factor: 0.001 },
      { id: "uh", label: "μH", factor: 0.000001 },
    ],
  },
  {
    id: "resistance", label: "电阻", icon: Zap, baseUnit: "Ω",
    note: "电阻单位按 Ω（欧姆）统一换算。低阻电机绕组常使用 mΩ 标注，比较规格时还要确认测量相间还是单相绕组电阻。",
    units: [
      { id: "ohm", label: "Ω", factor: 1 },
      { id: "mohm", label: "mΩ", factor: 0.001 },
      { id: "kohm", label: "kΩ", factor: 1000 },
    ],
  },
  {
    id: "inertia", label: "惯量", icon: Weight, baseUnit: "kg·m²",
    note: "统一换算为 kg·m²。电机目录常见 g·cm²，驱动器也可能以 kg·cm² 或 kg·mm² 显示；惯量比（%）不是惯量单位，不能仅靠单位比例换算。",
    units: [
      { id: "kgm2", label: "kg·m²", factor: 1 },
      { id: "kgcm2", label: "kg·cm²", factor: 0.0001 },
      { id: "gcm2", label: "g·cm²", factor: 0.0000001 },
      { id: "kgmm2", label: "kg·mm²", factor: 0.000001 },
      { id: "gmm2", label: "g·mm²", factor: 0.000000001 },
  ],
  },
];

const categoryId = ref("current");
const inputValue = ref("1");
const fromUnit = ref("a");
const toUnit = ref("ma");
const ratedValue = ref("");
const activeCategory = computed(() => categories.find((category) => category.id === categoryId.value));
const sourceUnit = computed(() => activeCategory.value.units.find((unit) => unit.id === fromUnit.value));
const targetUnit = computed(() => activeCategory.value.units.find((unit) => unit.id === toUnit.value));
const needsRatedValue = computed(() => Boolean(sourceUnit.value?.rated || targetUnit.value?.rated));
const ratedLabel = computed(() => activeCategory.value.ratedLabel);
const ratedPlaceholder = computed(() => activeCategory.value.ratedPlaceholder);
const numericInput = computed(() => parseNumber(inputValue.value));
const numericRated = computed(() => parseNumber(ratedValue.value));

function unitFactor(unit) {
  if (!unit?.rated) return unit?.factor;
  return numericRated.value / 100;
}

const validationMessage = computed(() => {
  if (inputValue.value.trim() === "") return "请输入需要换算的数值。";
  if (!Number.isFinite(numericInput.value)) return "请输入有效数值。";
  if (["inductance", "resistance", "inertia"].includes(categoryId.value) && numericInput.value < 0) {
    return "电感、电阻和惯量不能小于 0。";
  }
  if (needsRatedValue.value && (!Number.isFinite(numericRated.value) || numericRated.value <= 0)) {
    return `请输入大于 0 的${activeCategory.value.ratedName}，用于额定百分比换算。`;
  }
  return "";
});
const result = computed(() => {
  if (validationMessage.value) return null;
  return numericInput.value * unitFactor(sourceUnit.value) / unitFactor(targetUnit.value);
});
const hasResult = computed(() => Number.isFinite(result.value));
const resultText = computed(() => hasResult.value ? formatNumber(result.value) : "--");
const formulaText = computed(() => {
  if (needsRatedValue.value) return `按 ${activeCategory.value.ratedName} ${formatNumber(numericRated.value)} ${activeCategory.value.ratedUnit} 为 100% 换算`;
  return `${sourceUnit.value.label} → ${targetUnit.value.label}，统一换算基准：${activeCategory.value.baseUnit}`;
});

watch(categoryId, (id) => {
  const next = categories.find((category) => category.id === id);
  fromUnit.value = next.units[0].id;
  toUnit.value = next.units[1]?.id ?? next.units[0].id;
  ratedValue.value = "";
});

function parseNumber(value) {
  const normalized = String(value ?? "").trim();
  return normalized === "" ? NaN : Number(normalized);
}

function formatNumber(value) {
  if (!Number.isFinite(value)) return "--";
  const rounded = Math.abs(value) < 1e-14 ? 0 : value;
  return new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 12, useGrouping: false }).format(rounded);
}

function selectCategory(id) { categoryId.value = id; }

function swapUnits() {
  if (hasResult.value) inputValue.value = resultText.value;
  [fromUnit.value, toUnit.value] = [toUnit.value, fromUnit.value];
}

function resetForm() {
  categoryId.value = "current";
  inputValue.value = "1";
  fromUnit.value = "a";
  toUnit.value = "ma";
  ratedValue.value = "";
}

async function copyResult() {
  if (!hasResult.value) return;
  try {
    await navigator.clipboard.writeText(`${resultText.value} ${targetUnit.value.label}`);
    ElMessage.success("结果已复制");
  } catch {
    ElMessage.error("复制失败");
  }
}
</script>

<style scoped>
.servo-tool { width: min(1800px, 100%); margin: 0 auto; display: grid; grid-template-rows: auto; align-content: start; gap: 16px; }
.servo-header, .converter-panel, .quick-panel, .note-panel { border: 1px solid var(--line); border-radius: 8px; background: var(--panel); box-shadow: var(--shadow); }
.servo-header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 18px 20px; }
.servo-eyebrow { display: inline-flex; align-items: center; gap: 7px; margin-bottom: 5px; color: #0f766e; font-size: 12px; font-weight: 800; text-transform: uppercase; }
.servo-header h1 { margin: 0; font-size: 25px; line-height: 1.3; }
.icon-button, .copy-button, .swap-button { display: inline-grid; place-items: center; min-height: 38px; border: 1px solid var(--line); border-radius: 8px; background: #fff; color: var(--text); cursor: pointer; }
.icon-button { width: 38px; }.icon-button:hover, .swap-button:hover { background: #f8fafc; border-color: #cbd5e1; }
.category-tabs { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; padding: 4px; border: 1px solid #cbd5e1; border-radius: 8px; background: #f8fafc; }
.category-tabs button { display: flex; align-items: center; justify-content: center; gap: 8px; min-width: 0; min-height: 44px; border: 0; border-radius: 6px; background: transparent; color: #475569; cursor: pointer; font-size: 15px; font-weight: 800; }
.category-tabs button:hover { color: var(--primary); }
.category-tabs button.active { background: #fff; color: var(--primary); box-shadow: 0 1px 4px rgba(15, 23, 42, .12); }
.converter-panel { display: grid; gap: 16px; padding: 20px; }
.converter-fields { display: grid; grid-template-columns: minmax(0, 1fr) 42px minmax(0, 1fr); gap: 14px; align-items: end; }
.value-field { display: grid; grid-template-columns: minmax(0, 1fr) 170px; align-items: center; min-width: 0; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff; overflow: hidden; }
.value-field:focus-within { border-color: var(--primary); box-shadow: 0 0 0 2px rgba(37, 99, 235, .1); }
.value-field > span { grid-column: 1 / -1; padding: 11px 13px 0; color: #334155; font-size: 13px; font-weight: 800; }
.value-field input, .output-value { min-width: 0; width: 100%; min-height: 64px; padding: 11px 13px; border: 0; outline: 0; background: transparent; color: var(--text); font: 800 24px/1.35 ui-monospace, SFMono-Regular, Consolas, monospace; }
.output-value { display: flex; align-items: center; color: #1d4ed8; overflow-wrap: anywhere; }
.value-field select { width: 100%; min-height: 42px; padding: 0 8px; border: 0; border-left: 1px solid #e2e8f0; background: #f8fafc; color: #334155; font-size: 15px; font-weight: 700; }
.swap-button { width: 38px; height: 38px; align-self: center; color: var(--primary); }
.rated-field { display: grid; grid-template-columns: 190px minmax(0, 320px); align-items: center; gap: 12px; }.rated-field > span { color: #334155; font-weight: 800; }
.rated-input { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; min-height: 40px; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff; overflow: hidden; }.rated-input:focus-within { border-color: var(--primary); }
.rated-input input { min-width: 0; min-height: 40px; padding: 8px 11px; border: 0; outline: 0; color: var(--text); font-size: 15px; }.rated-input > span { padding: 0 11px; color: var(--muted); font-weight: 700; }
.result-footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; }.status-message { flex: 1; min-height: 42px; display: flex; align-items: center; margin: 0; padding: 9px 12px; border-radius: 8px; background: #ecfdf5; color: #047857; font-size: 14px; font-weight: 800; }.status-message.invalid { background: #fff7ed; color: #c2410c; }
.copy-button { display: inline-flex; grid-auto-flow: column; align-items: center; gap: 7px; padding: 0 12px; white-space: nowrap; font-weight: 800; }.copy-button:hover:not(:disabled) { border-color: #cbd5e1; background: #f8fafc; }.copy-button:disabled { cursor: not-allowed; opacity: .5; }
.quick-panel { display: grid; gap: 10px; padding: 15px 18px; }.section-label { color: var(--muted); font-size: 13px; font-weight: 800; }.unit-chips { display: flex; flex-wrap: wrap; gap: 7px; }.unit-chips button { min-height: 36px; padding: 0 11px; border: 1px solid #cbd5e1; border-radius: 6px; background: #fff; color: #334155; cursor: pointer; font-size: 15px; font-weight: 700; }
.unit-chips button:hover { border-color: var(--primary); color: var(--primary); }
.note-panel { display: flex; align-items: flex-start; gap: 9px; padding: 13px 16px; border-color: #bfdbfe; background: #eff6ff; color: #1e40af; }.note-panel > svg { flex: 0 0 auto; margin-top: 3px; }.note-panel p { margin: 0; font-size: 15px; line-height: 1.55; }
@media (max-width: 760px) { .servo-tool { grid-template-rows: auto; }.converter-fields { grid-template-columns: minmax(0, 1fr); }.swap-button { justify-self: center; transform: rotate(90deg); }.value-field { grid-template-columns: minmax(0, 1fr) minmax(120px, 38%); }.rated-field { grid-template-columns: 1fr; gap: 6px; }.rated-input { max-width: none; } }
@media (max-width: 560px) { .servo-header, .converter-panel { padding: 16px; }.servo-header h1 { font-size: 23px; }.category-tabs { grid-template-columns: repeat(3, minmax(0, 1fr)); }.category-tabs button { gap: 5px; font-size: 14px; }.result-footer { align-items: stretch; flex-direction: column; }.copy-button { justify-content: center; min-height: 40px; }.value-field input, .output-value { font-size: 22px; }.note-panel p { font-size: 14px; } }
</style>
