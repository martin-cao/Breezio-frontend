import type {
  ActionResponse,
  AlarmList,
  ConfigResponse,
  GatewayList,
  HistoryResponse,
  LatestResponse,
  WsEvent,
} from "./types";

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";
const UI_TOKEN = (import.meta.env.VITE_UI_TOKEN as string | undefined) ?? "";
const WS_URL = (import.meta.env.VITE_WS_URL as string | undefined) ?? "";

function buildUrl(path: string) {
  if (!API_BASE) {
    return path;
  }
  return `${API_BASE}${path}`;
}

function authHeaders() {
  if (!UI_TOKEN) {
    return {};
  }
  return { Authorization: `Bearer ${UI_TOKEN}` };
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(buildUrl(path), {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(),
      ...(init.headers || {}),
    },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `${res.status} ${res.statusText}`);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export function getLatest() {
  return apiFetch<LatestResponse>("/api/latest");
}

export function getHistory(params: { nodeId?: string; from: string; to: string }) {
  const query = new URLSearchParams({
    from: params.from,
    to: params.to,
  });
  if (params.nodeId) {
    query.set("node_id", params.nodeId);
  }
  return apiFetch<HistoryResponse>(`/api/history?${query.toString()}`);
}

export function getAlarms() {
  return apiFetch<AlarmList>("/api/alarms");
}

export function ackAlarm(id: number) {
  return apiFetch(`/api/alarms/${id}/ack`, { method: "POST" });
}

export function clearAlarm(id: number) {
  return apiFetch(`/api/alarms/${id}/clear`, { method: "POST" });
}

export function getConfig() {
  return apiFetch<ConfigResponse>("/api/config");
}

export function updateConfig(config: Record<string, unknown>) {
  return apiFetch<ConfigResponse>("/api/config", {
    method: "PUT",
    body: JSON.stringify({ config }),
  });
}

export function controlWindow(command: "open" | "close", reason?: string) {
  return apiFetch<ActionResponse>("/api/control/window", {
    method: "POST",
    body: JSON.stringify({ command, reason }),
  });
}

export function controlHvac(
  target: "ac" | "heater",
  command: "on" | "off",
  reason?: string,
) {
  return apiFetch<ActionResponse>("/api/control/hvac", {
    method: "POST",
    body: JSON.stringify({ target, command, reason }),
  });
}

export function getGateways() {
  return apiFetch<GatewayList>("/api/gateways");
}

function ensureTokenParam(url: string) {
  if (!UI_TOKEN) {
    return url;
  }
  if (url.includes("token=")) {
    return url;
  }
  const joiner = url.includes("?") ? "&" : "?";
  return `${url}${joiner}token=${encodeURIComponent(UI_TOKEN)}`;
}

function deriveWsUrl() {
  if (WS_URL) {
    return ensureTokenParam(WS_URL);
  }
  if (!API_BASE) {
    return "";
  }
  const wsBase = API_BASE.replace(/^http/i, "ws");
  return ensureTokenParam(`${wsBase}/ws`);
}

export function connectWs(
  onEvent: (event: WsEvent) => void,
  onStatus?: (connected: boolean) => void,
) {
  let socket: WebSocket | null = null;
  let stopped = false;

  const connect = () => {
    const url = deriveWsUrl();
    if (!url) {
      return;
    }

    socket = new WebSocket(url);

    socket.onopen = () => {
      onStatus?.(true);
    };

    socket.onclose = () => {
      onStatus?.(false);
      if (!stopped) {
        setTimeout(connect, 2000);
      }
    };

    socket.onerror = () => {
      socket?.close();
    };

    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as WsEvent;
        onEvent(payload);
      } catch {
        // ignore
      }
    };
  };

  connect();

  return () => {
    stopped = true;
    socket?.close();
  };
}
