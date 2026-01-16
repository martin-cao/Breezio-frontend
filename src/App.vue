<template>
  <a-layout class="app-shell">
    <a-layout-header class="app-header">
      <div class="brand">
        <div class="brand-title">Breezio</div>
        <div class="brand-subtitle">智能家居开窗控制系统</div>
      </div>
      <a-space wrap>
        <a-tag :color="gatewayOnline ? 'green' : 'red'">
          {{ gatewayOnline ? "Gateway Online" : "Gateway Offline" }}
        </a-tag>
        <a-tag :color="windowTagColor">Window {{ windowStateLabel }}</a-tag>
        <a-tag>{{ currentMode }}</a-tag>
        <span class="meta">Updated {{ formatTime(latest?.updated_at) }}</span>
      </a-space>
    </a-layout-header>

    <a-layout class="app-body">
      <a-layout-sider :width="220" class="side-nav" breakpoint="lg" collapsed-width="0" collapsible>
        <div class="nav-title">导航</div>
        <a-menu v-model:selectedKeys="selectedMenu" mode="inline" :items="menuItems" />
      </a-layout-sider>

      <a-layout-content class="app-content">
        <a-alert v-if="errorMessage" type="error" show-icon class="page-alert" :message="errorMessage" />

        <section v-if="activeMenu === 'overview'" class="section-stack">
          <a-row :gutter="[16, 16]" class="content-grid">
            <a-col :xs="24" :xl="14">
              <a-card title="实时概览">
                <a-row :gutter="[16, 16]">
                  <a-col :xs="12" :md="6">
                    <a-statistic title="室内温度" :value="statValue(currentState?.tin)" :precision="1" suffix="°C" />
                  </a-col>
                  <a-col :xs="12" :md="6">
                    <a-statistic title="室内湿度" :value="statValue(currentState?.hin)" :precision="1" suffix="%" />
                  </a-col>
                  <a-col :xs="12" :md="6">
                    <a-statistic title="室外温度" :value="statValue(outdoorTemp)" :precision="1" suffix="°C" />
                  </a-col>
                  <a-col :xs="12" :md="6">
                    <a-statistic title="室外湿度" :value="statValue(outdoorHum)" :precision="1" suffix="%" />
                  </a-col>
                </a-row>
                <a-divider />
                <a-descriptions size="small" :column="2">
                  <a-descriptions-item label="节点">
                    {{ currentState?.node_id || "-" }}
                  </a-descriptions-item>
                  <a-descriptions-item label="最新上报">
                    {{ formatTime(currentState?.last_ts) }}
                  </a-descriptions-item>
                  <a-descriptions-item label="窗状态">
                    {{ windowStateLabel }}
                  </a-descriptions-item>
                  <a-descriptions-item label="HVAC">
                    {{ hvacStateLabel }}
                  </a-descriptions-item>
                </a-descriptions>
              </a-card>
            </a-col>
            <a-col :xs="24" :xl="10">
              <a-space direction="vertical" size="middle" style="width: 100%">
                <a-card title="天气信息">
                  <a-descriptions size="small" :column="1">
                    <a-descriptions-item label="地点">
                      {{ latest?.weather?.location || "-" }}
                    </a-descriptions-item>
                    <a-descriptions-item label="描述">
                      {{ latest?.weather?.summary || "-" }}
                    </a-descriptions-item>
                    <a-descriptions-item label="更新时间">
                      {{ formatTime(latest?.weather?.ts) }}
                    </a-descriptions-item>
                  </a-descriptions>
                </a-card>

                <a-card title="网关状态">
                  <a-descriptions size="small" :column="1">
                    <a-descriptions-item label="Gateway ID">
                      {{ latest?.gateway?.gateway_id || "-" }}
                    </a-descriptions-item>
                    <a-descriptions-item label="IP">
                      {{ latest?.gateway?.ip || "-" }}
                    </a-descriptions-item>
                    <a-descriptions-item label="最后在线">
                      {{ formatTime(latest?.gateway?.last_seen) }}
                    </a-descriptions-item>
                  </a-descriptions>
                </a-card>
              </a-space>
            </a-col>
          </a-row>
        </section>

        <section v-else-if="activeMenu === 'control'" class="section-stack">
          <a-row :gutter="[16, 16]" class="content-grid">
            <a-col :xs="24" :lg="12">
              <a-card title="开窗控制">
                <a-descriptions size="small" :column="2">
                  <a-descriptions-item label="窗状态">
                    {{ windowStateLabel }}
                  </a-descriptions-item>
                  <a-descriptions-item label="模式">
                    <a-segmented v-model:value="configForm.mode" :options="modeOptions" @change="updateMode" />
                  </a-descriptions-item>
                </a-descriptions>
                <a-space wrap class="action-buttons">
                  <a-button type="primary" :disabled="!manualEnabled || controlBusy" @click="sendWindowCommand('open')">
                    开窗
                  </a-button>
                  <a-button danger :disabled="!manualEnabled || controlBusy" @click="sendWindowCommand('close')">
                    关窗
                  </a-button>
                </a-space>
                <div class="hint">手动控制仅在 MANUAL 模式可用</div>
              </a-card>
            </a-col>
            <a-col :xs="24" :lg="12">
              <a-card title="虚拟设备">
                <a-descriptions size="small" :column="2">
                  <a-descriptions-item label="HVAC 状态">
                    {{ hvacStateLabel }}
                  </a-descriptions-item>
                  <a-descriptions-item label="WS 连接">
                    {{ wsConnected ? "Connected" : "Offline" }}
                  </a-descriptions-item>
                </a-descriptions>
                <a-space wrap class="action-buttons">
                  <a-button :disabled="controlBusy" @click="toggleHvac('ac', true)">空调开</a-button>
                  <a-button :disabled="controlBusy" @click="toggleHvac('ac', false)">空调关</a-button>
                  <a-button :disabled="controlBusy" @click="toggleHvac('heater', true)">暖气开</a-button>
                  <a-button :disabled="controlBusy" @click="toggleHvac('heater', false)">暖气关</a-button>
                </a-space>
              </a-card>
            </a-col>
          </a-row>
        </section>

        <section v-else-if="activeMenu === 'monitor'" class="section-stack">
          <a-card title="历史曲线">
            <a-segmented v-model:value="historyRange" :options="historyOptions" class="history-segmented" />
            <div v-if="historyData.length" class="spark-wrap">
              <svg class="sparkline" viewBox="0 0 600 140" preserveAspectRatio="none">
                <path :d="tempPath" fill="none" stroke="#1677ff" stroke-width="2" />
                <path :d="humPath" fill="none" stroke="#faad14" stroke-width="2" />
              </svg>
              <a-space size="large" class="legend">
                <span>温度</span>
                <span>湿度</span>
                <span>样本 {{ historyData.length }}</span>
              </a-space>
            </div>
            <a-empty v-else description="暂无历史数据" />
          </a-card>

          <a-card title="报警中心">
            <a-alert
              v-if="activeAlarms.length"
              type="warning"
              show-icon
              :message="`${activeAlarms.length} 条未处理报警`"
              class="page-alert"
            />
            <div class="table-wrap">
              <a-table
                :columns="alarmColumns"
                :data-source="alarms"
                :pagination="false"
                row-key="id"
                size="small"
              >
                <template #bodyCell="{ column, record }">
                  <template v-if="column.key === 'ts'">
                    {{ formatTime(record.ts) }}
                  </template>
                  <template v-else-if="column.key === 'alarm_type'">
                    {{ record.alarm_type.replace('_', ' ') }}
                  </template>
                  <template v-else-if="column.key === 'level'">
                    <a-tag :color="record.level === 'critical' ? 'red' : 'orange'">
                      {{ record.level.toUpperCase() }}
                    </a-tag>
                  </template>
                  <template v-else-if="column.key === 'actions'">
                    <a-space>
                      <a-button size="small" @click="ackAlarmAction(record)" :disabled="!!record.ack_at">
                        Ack
                      </a-button>
                      <a-button size="small" danger @click="clearAlarmAction(record)">Clear</a-button>
                    </a-space>
                  </template>
                </template>
              </a-table>
            </div>
          </a-card>
        </section>

        <section v-else class="section-stack">
          <a-card title="阈值与策略">
            <a-form layout="vertical">
              <a-form-item label="高温开窗阈值">
                <a-input-number v-model:value="configForm.t_high" :min="10" :max="60" :step="0.5" style="width: 100%" />
              </a-form-item>
              <a-form-item label="低温关窗阈值">
                <a-input-number v-model:value="configForm.t_low" :min="0" :max="50" :step="0.5" style="width: 100%" />
              </a-form-item>
              <a-form-item label="报警阈值">
                <a-input-number v-model:value="configForm.t_alarm" :min="20" :max="80" :step="0.5" style="width: 100%" />
              </a-form-item>
              <a-form-item label="迟滞温差">
                <a-input-number v-model:value="configForm.delta_t" :min="0" :max="10" :step="0.5" style="width: 100%" />
              </a-form-item>
              <a-form-item label="冷却时间（秒）">
                <a-input-number v-model:value="configForm.cooldown_seconds" :min="0" :max="600" :step="10" style="width: 100%" />
              </a-form-item>
              <a-form-item label="报警持续时间（秒）">
                <a-input-number v-model:value="configForm.alarm_duration" :min="0" :max="600" :step="10" style="width: 100%" />
              </a-form-item>
              <a-divider />
              <a-form-item label="纬度">
                <a-input-number v-model:value="configForm.weather_lat" :min="-90" :max="90" :step="0.0001" style="width: 100%" />
              </a-form-item>
              <a-form-item label="经度">
                <a-input-number v-model:value="configForm.weather_lon" :min="-180" :max="180" :step="0.0001" style="width: 100%" />
              </a-form-item>
              <a-form-item label="地点名称">
                <a-input v-model:value="configForm.weather_location" />
              </a-form-item>
            </a-form>
            <a-space wrap>
              <a-button type="primary" :loading="savingConfig" @click="saveConfig">保存配置</a-button>
              <a-button @click="resetConfig">重置</a-button>
            </a-space>
          </a-card>
        </section>
      </a-layout-content>
    </a-layout>
  </a-layout>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { message, notification } from "ant-design-vue";
import {
  ackAlarm,
  clearAlarm,
  connectWs,
  controlHvac,
  controlWindow,
  getAlarms,
  getConfig,
  getHistory,
  getLatest,
  updateConfig,
} from "./api";
import type { Alarm, LatestResponse, SensorReading, WsEvent } from "./types";

const latest = ref<LatestResponse | null>(null);
const alarms = ref<Alarm[]>([]);
const historyData = ref<SensorReading[]>([]);
const historyRange = ref<"1h" | "6h" | "24h">("1h");
const wsConnected = ref(false);
const errorMessage = ref<string | null>(null);
const savingConfig = ref(false);
const controlBusy = ref(false);
const modeReady = ref(false);
const selectedMenu = ref<string[]>(["overview"]);

const menuItems = [
  { key: "overview", label: "概览" },
  { key: "control", label: "设备控制" },
  { key: "monitor", label: "数据监控" },
  { key: "settings", label: "设置" },
];

const configForm = reactive({
  mode: "AUTO",
  t_high: 30,
  t_low: 26,
  t_alarm: 35,
  delta_t: 2,
  cooldown_seconds: 120,
  alarm_duration: 120,
  weather_lat: 31.2304,
  weather_lon: 121.4737,
  weather_location: "Shanghai",
});

const modeOptions = ["AUTO", "MANUAL"];
const historyOptions = [
  { label: "1H", value: "1h" },
  { label: "6H", value: "6h" },
  { label: "24H", value: "24h" },
];

const currentState = computed(() => latest.value?.state ?? null);
const currentMode = computed(() => configForm.mode || currentState.value?.mode || "AUTO");
const windowStateLabel = computed(() => currentState.value?.window_state || "UNKNOWN");
const hvacStateLabel = computed(() => currentState.value?.hvac_state || "OFF");
const manualEnabled = computed(() => currentMode.value === "MANUAL");
const gatewayOnline = computed(() => latest.value?.gateway?.status === "online");
const activeMenu = computed(() => selectedMenu.value[0] ?? "overview");

const windowTagColor = computed<string | undefined>(() => {
  const state = windowStateLabel.value;
  if (state === "OPEN" || state === "OPENING") {
    return "blue";
  }
  if (state === "CLOSED" || state === "CLOSING") {
    return "orange";
  }
  return undefined;
});

const outdoorTemp = computed(() => {
  return currentState.value?.tout ?? latest.value?.weather?.tout ?? null;
});

const outdoorHum = computed(() => {
  return currentState.value?.hout ?? latest.value?.weather?.hout ?? null;
});

const activeAlarms = computed(() => alarms.value.filter((alarm) => !alarm.cleared_at));

const alarmColumns = [
  { title: "时间", key: "ts" },
  { title: "类型", dataIndex: "alarm_type", key: "alarm_type" },
  { title: "等级", dataIndex: "level", key: "level" },
  { title: "内容", dataIndex: "message", key: "message" },
  { title: "操作", key: "actions" },
];

const tempPath = computed(() => buildPath(historyData.value.map((row) => row.tin)));
const humPath = computed(() => buildPath(historyData.value.map((row) => row.hin)));

let stopWs: (() => void) | null = null;
let refreshTimer: number | null = null;
let historyTimer: number | null = null;

// Format ISO timestamps for display.
function formatTime(value?: string | null) {
  if (!value) {
    return "-";
  }
  return new Date(value).toLocaleString();
}

// Normalize values so missing data renders as empty in Statistic.
function statValue(value?: number | null) {
  if (value === null || value === undefined) {
    return null;
  }
  return value;
}

// Build a lightweight SVG path for the history sparkline.
function buildPath(values: Array<number | null | undefined>) {
  const width = 600;
  const height = 140;
  const points = values
    .map((value, index) => {
      if (value === null || value === undefined) {
        return null;
      }
      return { value, index };
    })
    .filter((item): item is { value: number; index: number } => item !== null);

  if (points.length < 2) {
    return "";
  }

  const min = Math.min(...points.map((item) => item.value));
  const max = Math.max(...points.map((item) => item.value));
  const range = max - min || 1;

  return points
    .map((point, idx) => {
      const x = (point.index / Math.max(values.length - 1, 1)) * width;
      const y = height - ((point.value - min) / range) * height;
      return `${idx === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join(" ");
}

// Apply config payload into the local form state.
function applyConfig(payload: Record<string, unknown>) {
  const thresholds = (payload.thresholds as Record<string, unknown>) || {};
  const hysteresis = (payload.hysteresis as Record<string, unknown>) || {};
  const alarm = (payload.alarm as Record<string, unknown>) || {};
  const weather = (payload.weather as Record<string, unknown>) || {};

  configForm.mode = (payload.mode as string) || configForm.mode;
  configForm.t_high = toNumber(thresholds.t_high, configForm.t_high);
  configForm.t_low = toNumber(thresholds.t_low, configForm.t_low);
  configForm.t_alarm = toNumber(thresholds.t_alarm, configForm.t_alarm);
  configForm.delta_t = toNumber(hysteresis.delta_t, configForm.delta_t);
  configForm.cooldown_seconds = toNumber(payload.cooldown_seconds, configForm.cooldown_seconds);
  configForm.alarm_duration = toNumber(alarm.duration_seconds, configForm.alarm_duration);
  configForm.weather_lat = toNumber(weather.latitude, configForm.weather_lat);
  configForm.weather_lon = toNumber(weather.longitude, configForm.weather_lon);
  if (typeof weather.location === "string") {
    configForm.weather_location = weather.location;
  }
}

// Safely parse numeric inputs from config payloads.
function toNumber(value: unknown, fallback: number) {
  if (typeof value === "number" && !Number.isNaN(value)) {
    return value;
  }
  if (typeof value === "string") {
    const parsed = Number(value);
    if (!Number.isNaN(parsed)) {
      return parsed;
    }
  }
  return fallback;
}

// Fetch the latest state snapshot from the backend.
async function refreshLatest() {
  try {
    const data = await getLatest();
    latest.value = data;
    errorMessage.value = null;
  } catch (error) {
    errorMessage.value = (error as Error).message;
  }
}

// Fetch config and hydrate the settings form.
async function refreshConfig() {
  try {
    const data = await getConfig();
    if (data.config) {
      applyConfig(data.config);
      modeReady.value = true;
    }
  } catch (error) {
    message.error((error as Error).message);
  }
}

// Refresh alarm list for the alarm center.
async function refreshAlarms() {
  try {
    const data = await getAlarms();
    alarms.value = data.items;
  } catch (error) {
    message.error((error as Error).message);
  }
}

// Fetch history data based on the active time range.
async function refreshHistory() {
  try {
    const now = new Date();
    const hours = historyRange.value === "1h" ? 1 : historyRange.value === "6h" ? 6 : 24;
    const from = new Date(now.getTime() - hours * 3600 * 1000);
    const nodeId = currentState.value?.node_id || (import.meta.env.VITE_NODE_ID as string | undefined);
    const data = await getHistory({ nodeId, from: from.toISOString(), to: now.toISOString() });
    historyData.value = data.data;
  } catch (error) {
    message.error((error as Error).message);
  }
}

// Send a manual window command to the backend.
async function sendWindowCommand(command: "open" | "close") {
  if (!manualEnabled.value) {
    message.warning("请先切换到 MANUAL 模式");
    return;
  }
  try {
    controlBusy.value = true;
    await controlWindow(command, "dashboard");
    message.success(`已发送指令：${command}`);
  } catch (error) {
    message.error((error as Error).message);
  } finally {
    controlBusy.value = false;
  }
}

// Toggle virtual HVAC device state via backend control.
async function toggleHvac(target: "ac" | "heater", on: boolean) {
  try {
    controlBusy.value = true;
    await controlHvac(target, on ? "on" : "off", "dashboard");
    message.success(`${target.toUpperCase()} ${on ? "ON" : "OFF"}`);
  } catch (error) {
    message.error((error as Error).message);
  } finally {
    controlBusy.value = false;
  }
}

// Acknowledge an alarm from the table.
async function ackAlarmAction(record: Alarm) {
  try {
    await ackAlarm(record.id);
    await refreshAlarms();
  } catch (error) {
    message.error((error as Error).message);
  }
}

// Clear an alarm from the table.
async function clearAlarmAction(record: Alarm) {
  try {
    await clearAlarm(record.id);
    await refreshAlarms();
  } catch (error) {
    message.error((error as Error).message);
  }
}

// Update AUTO/MANUAL mode in config.
async function updateMode() {
  if (!modeReady.value) {
    return;
  }
  try {
    await updateConfig({ mode: configForm.mode });
    message.success(`模式已更新为 ${configForm.mode}`);
  } catch (error) {
    message.error((error as Error).message);
  }
}

// Persist threshold + weather config to the backend.
async function saveConfig() {
  try {
    savingConfig.value = true;
    await updateConfig({
      mode: configForm.mode,
      thresholds: {
        t_high: configForm.t_high,
        t_low: configForm.t_low,
        t_alarm: configForm.t_alarm,
      },
      hysteresis: {
        delta_t: configForm.delta_t,
      },
      cooldown_seconds: configForm.cooldown_seconds,
      alarm: {
        duration_seconds: configForm.alarm_duration,
      },
      weather: {
        latitude: configForm.weather_lat,
        longitude: configForm.weather_lon,
        location: configForm.weather_location,
      },
    });
    message.success("配置已保存");
    await refreshConfig();
    await refreshLatest();
  } catch (error) {
    message.error((error as Error).message);
  } finally {
    savingConfig.value = false;
  }
}

// Reload config from backend, discarding local edits.
function resetConfig() {
  refreshConfig();
}

// Handle real-time WS events and update UI state.
function handleWsEvent(event: WsEvent) {
  if (event.event_type === "sensor_update") {
    const tsValue = event.data.ts as number | undefined;
    const ts = tsValue ? new Date(tsValue * 1000).toISOString() : undefined;
    if (!latest.value) {
      latest.value = { state: { node_id: "n1" } } as LatestResponse;
    }
    if (!latest.value.state) {
      latest.value.state = { node_id: "n1" };
    }
    latest.value.state.tin = (event.data.tin as number) ?? latest.value.state.tin;
    latest.value.state.hin = (event.data.hin as number) ?? latest.value.state.hin;
    latest.value.state.last_ts = ts ?? latest.value.state.last_ts;
  }

  if (event.event_type === "window_state_update") {
    const state = event.data.state as { window?: string; hvac?: string } | undefined;
    if (state?.window && latest.value?.state) {
      latest.value.state.window_state = state.window;
    }
    if (state?.hvac && latest.value?.state) {
      latest.value.state.hvac_state = state.hvac;
    }
  }

  if (event.event_type === "alarm_raised") {
    notification.warning({
      message: "报警",
      description: String(event.data.message || "高温报警"),
    });
    refreshAlarms();
  }

  if (event.event_type === "alarm_cleared") {
    refreshAlarms();
  }

  if (event.event_type === "config_changed") {
    const config = event.data.config as Record<string, unknown> | undefined;
    if (config) {
      applyConfig(config);
    }
  }
}

onMounted(async () => {
  await Promise.all([refreshLatest(), refreshConfig(), refreshAlarms(), refreshHistory()]);

  stopWs = connectWs(handleWsEvent, (connected) => {
    wsConnected.value = connected;
  });

  refreshTimer = window.setInterval(refreshLatest, 15000);
  historyTimer = window.setInterval(refreshHistory, 60000);
});

watch(historyRange, () => {
  refreshHistory();
});

onBeforeUnmount(() => {
  stopWs?.();
  if (refreshTimer) {
    window.clearInterval(refreshTimer);
  }
  if (historyTimer) {
    window.clearInterval(historyTimer);
  }
});
</script>

<style scoped>
.app-shell {
  min-height: 100vh;
}

.app-header {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  padding: 16px 24px;
  background: #ffffff;
  border-bottom: 1px solid #f0f0f0;
}

.brand {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.brand-title {
  font-size: 18px;
  font-weight: 600;
}

.brand-subtitle {
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}

.meta {
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}

.app-body {
  min-height: calc(100vh - 72px);
}

.side-nav {
  background: #ffffff;
  border-right: 1px solid #f0f0f0;
}

.nav-title {
  padding: 16px 16px 8px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}

.app-content {
  padding: 24px;
  min-width: 0;
}

.section-stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.content-grid .ant-col {
  min-width: 0;
}

.page-alert {
  margin-bottom: 16px;
}

.action-buttons {
  margin-top: 12px;
}

.hint {
  margin-top: 8px;
  font-size: 12px;
  color: rgba(0, 0, 0, 0.45);
}

.history-segmented {
  width: 100%;
  margin-bottom: 12px;
}

.spark-wrap {
  margin-top: 8px;
}

.sparkline {
  width: 100%;
  height: 140px;
}

.legend {
  margin-top: 8px;
  color: rgba(0, 0, 0, 0.45);
}

.table-wrap {
  overflow-x: auto;
}

@media (max-width: 900px) {
  .app-content {
    padding: 16px;
  }
}
</style>
