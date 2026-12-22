import 'dotenv/config';
import { createServer } from 'http';
import { parse } from 'url';
import next from 'next';
import { WebSocketServer, WebSocket } from 'ws';
import type { RealtimeEvent } from './src/lib/ws-hub';
import { runPrivacyCleanup } from './src/lib/privacy';

const dev = process.env.NODE_ENV !== 'production';
const hostname = dev ? 'localhost' : '0.0.0.0';
const port = parseInt(process.env.PORT || '3000', 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

interface SubscribedClient {
  ws: WebSocket;
  channels: Set<string>;
}

const clients = new Set<SubscribedClient>();

function broadcast(event: Omit<RealtimeEvent, 'timestamp'>) {
  const payload: RealtimeEvent = {
    ...event,
    timestamp: new Date().toISOString(),
  };
  const serialized = JSON.stringify(payload);
  clients.forEach((client) => {
    if (client.ws.readyState !== WebSocket.OPEN) return;
    const matches =
      event.channels.length === 0 ||
      event.channels.some((ch) => client.channels.has(ch));
    if (matches) {
      try {
        client.ws.send(serialized);
      } catch {
        // Ignore broken sockets; close handler cleans them up
      }
    }
  });
}

// Register global broadcast hook so Next.js API routes can push real-time events
globalThis.__verandahBroadcast = broadcast;

app.prepare().then(() => {
  const server = createServer((req, res) => {
    const parsedUrl = parse(req.url || '/', true);
    handle(req, res, parsedUrl);
  });

  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (ws) => {
    const client: SubscribedClient = { ws, channels: new Set() };
    clients.add(client);

    ws.send(
      JSON.stringify({
        type: 'CONNECTED',
        timestamp: new Date().toISOString(),
      })
    );

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          action?: string;
          channels?: string[];
        };
        if (msg.action === 'subscribe' && Array.isArray(msg.channels)) {
          msg.channels.forEach((ch) => {
            if (typeof ch === 'string' && ch.length > 0 && ch.length < 120) {
              client.channels.add(ch);
            }
          });
          ws.send(
            JSON.stringify({
              type: 'SUBSCRIBED',
              channels: Array.from(client.channels),
            })
          );
        } else if (msg.action === 'unsubscribe' && Array.isArray(msg.channels)) {
          msg.channels.forEach((ch) => client.channels.delete(ch));
        } else if (msg.action === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
      } catch {
        // Ignore malformed frames
      }
    });

    ws.on('close', () => {
      clients.delete(client);
    });

    ws.on('error', () => {
      clients.delete(client);
    });
  });

  server.on('upgrade', (req, socket, head) => {
    const { pathname } = parse(req.url || '/');
    if (pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } else {
      // Allow Next.js HMR websocket upgrades in dev
      const upgradeHandler = app.getUpgradeHandler();
      upgradeHandler(req, socket, head);
    }
  });

  server.listen(port, () => {
    console.log(`> The Verandah Kitchen ready on http://${hostname}:${port}`);
    console.log(`> WebSocket endpoint ready on ws://${hostname}:${port}/ws`);

    // Schedule automated privacy retention cleanup (runs once 15s after boot, then every 6h)
    const runSweep = () => {
      runPrivacyCleanup()
        .then((res) => {
          if (res.deletedOtpRows > 0 || res.anonymizedCustomers > 0) {
            console.log(
              `[privacy-cleanup] deleted ${res.deletedOtpRows} OTP row(s), anonymized ${res.anonymizedCustomers} inactive customer phone(s)`
            );
          }
        })
        .catch((err) => console.error('[privacy-cleanup] failed:', err));
    };

    const bootTimer = setTimeout(runSweep, 15_000);
    bootTimer.unref?.();
    const sweepInterval = setInterval(runSweep, 6 * 60 * 60 * 1000);
    sweepInterval.unref?.();
  });
});
