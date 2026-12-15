import { useEffect, useMemo, useState } from 'react';
import { subscribeConsultation } from '../services/consultationEvents.js';

const idle = { thread: null, connection: 'idle', error: '', errorStatus: null };
const connecting = { ...idle, connection: 'connecting' };
const terminalStatuses = [400, 401, 403, 404];

/** Tự kết nối lại khi mất mạng và lấy lịch sử mới từ máy chủ. */
export function useConsultationThread({ id, accessKey, customerId, operations = false, enabled = true }) {
  const target = useMemo(() => enabled && id && (operations || accessKey || customerId)
    ? { id, accessKey, customerId, operations }
    : null, [enabled, id, accessKey, customerId, operations]);
  const [snapshot, setSnapshot] = useState(idle);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!target) {
      setSnapshot(idle);
      return;
    }
    const lifetime = new AbortController();
    let delay = 1000;
    let timer;
    setSnapshot(previous => previous.target === target && previous.thread
      ? { ...previous, connection: 'reconnecting', error: '', errorStatus: null }
      : { ...connecting, target });

    async function connect() {
      let disconnect;
      try {
        await subscribeConsultation({ ...target, signal: lifetime.signal, onThread(thread) {
          if (lifetime.signal.aborted) return;
          delay = 1000;
          setSnapshot({ ...idle, target, thread, connection: 'open' });
        } });
      } catch (error) {
        disconnect = error;
      }
      if (lifetime.signal.aborted) return;
      if (terminalStatuses.includes(disconnect?.status)) {
        setSnapshot({ ...idle, target, connection: 'failed', error: disconnect.message, errorStatus: disconnect.status });
        return;
      }
      setSnapshot(previous => ({ ...previous, connection: 'reconnecting' }));
      const retryAfter = disconnect?.retryAfterMs;
      timer = setTimeout(connect, Math.max(delay, Number.isFinite(retryAfter) ? retryAfter : 0));
      delay = Math.min(delay * 2, 15_000);
    }

    connect();
    return () => {
      lifetime.abort();
      clearTimeout(timer);
    };
  }, [target, attempt]);

  const { thread, connection, error, errorStatus } = snapshot.target === target ? snapshot : target ? connecting : idle;
  return { thread, connection, error, errorStatus, retry: () => setAttempt(previous => previous + 1) };
}
