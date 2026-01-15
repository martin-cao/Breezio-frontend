export interface CurrentState {
  node_id: string;
  last_ts?: string | null;
  tin?: number | null;
  hin?: number | null;
  tout?: number | null;
  hout?: number | null;
  window_state?: string | null;
  hvac_state?: string | null;
  mode?: string | null;
  updated_at?: string | null;
}

export interface OutdoorWeather {
  id: number;
  ts: string;
  location: string;
  tout?: number | null;
  hout?: number | null;
  summary?: string | null;
}

export interface Gateway {
  gateway_id: string;
  last_seen?: string | null;
  version?: string | null;
  ip?: string | null;
  status?: string | null;
}

export interface LatestResponse {
  state?: CurrentState | null;
  weather?: OutdoorWeather | null;
  gateway?: Gateway | null;
  updated_at?: string | null;
}

export interface SensorReading {
  message_id: string;
  ts: string;
  node_id: string;
  tin?: number | null;
  hin?: number | null;
  source: string;
}

export interface HistoryResponse {
  node_id: string;
  from?: string | null;
  to?: string | null;
  data: SensorReading[];
}

export interface Alarm {
  id: number;
  ts: string;
  alarm_type: string;
  level: string;
  message: string;
  ack_at?: string | null;
  cleared_at?: string | null;
  related_ts?: string | null;
}

export interface AlarmList {
  items: Alarm[];
}

export interface ConfigResponse {
  config: Record<string, unknown>;
}

export interface ActionResponse {
  correlation_id: string;
  status: string;
  ts: string;
}

export interface GatewayList {
  items: Gateway[];
}

export interface WsEvent {
  event_type: string;
  data: Record<string, unknown>;
}
