export type RealtimeEventType =
  | 'SESSION_UPDATED'
  | 'MEMBER_JOINED'
  | 'CART_UPDATED'
  | 'ORDER_CREATED'
  | 'ORDER_UPDATED'
  | 'ORDER_CONFIRMED'
  | 'TABLE_UPDATED'
  | 'TABLE_CLOSED'
  | 'BILL_CREATED'
  | 'BILL_UPDATED'
  | 'MENU_UPDATED';

export interface RealtimeEvent {
  type: RealtimeEventType;
  channels: string[];
  payload?: Record<string, unknown>;
  timestamp: string;
}

type BroadcastFn = (event: Omit<RealtimeEvent, 'timestamp'>) => void;

declare global {
  // eslint-disable-next-line no-var
  var __verandahBroadcast: BroadcastFn | undefined;
}

export function emitRealtimeEvent(
  type: RealtimeEventType,
  channels: string[],
  payload?: Record<string, unknown>
): void {
  const fn = globalThis.__verandahBroadcast;
  if (typeof fn === 'function') {
    fn({ type, channels, payload });
  }
}
