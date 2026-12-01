import { useDebugLog } from './debugMode';

interface PlayCountPayload {
  trackId: string;
  title: string;
  artists: string;
  imageUrl?: string;
}

interface PlayCountResponse {
  ok: boolean;
  plays?: number;
  line?: string;
  error?: string;
}

class PlayCountsClient {
  private readonly baseUrl: string;
  private available: boolean | null = null;
  private probePromise: Promise<boolean> | null = null;

  constructor(baseURL: string) {
    this.baseUrl = baseURL.replace(/\/$/, '');
  }

  private endpoint(path: string): string {
    return `${this.baseUrl}${path}`;
  }

  async probe(): Promise<boolean> {
    if (this.probePromise) return this.probePromise;

    this.probePromise = (async () => {
      try {
        const response = await fetch(this.endpoint('/health'), {
          method: 'GET',
          credentials: 'same-origin',
        });
        this.available = response.ok;
      } catch {
        this.available = false;
      }
      return this.available;
    })();

    return this.probePromise;
  }

  async increment(payload: PlayCountPayload, debug = false): Promise<boolean> {
    if (!debug && this.available === false) return false;
    const url = this.endpoint(debug ? '/debug' : '/increment');

    try {
      const response = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
      });
      const text = await response.text();
      let data: PlayCountResponse | string = text;
      try {
        data = text ? (JSON.parse(text) as PlayCountResponse) : { ok: false };
      } catch {
        data = text;
      }
      if (debug) {
        console.info('[clio:debug]', url, payload, response.status, data);
        useDebugLog.getState().push({ url, payload, status: response.status, response: data });
      }

      if (!response.ok) {
        if (response.status === 400) {
          console.error('[play-counts] invalid payload:', text);
          return false;
        }
        if (!debug) this.available = false;
        return false;
      }

      if (typeof data === 'object' && data.ok) {
        this.available = true;
        return true;
      }
      return false;
    } catch (error) {
      if (debug) {
        useDebugLog.getState().push({ url, payload, status: null, response: String(error) });
      } else {
        this.available = false;
      }
      console.error('[play-counts] network error:', error);
      return false;
    }
  }

  isAvailable(): boolean {
    return this.available === true;
  }

  reset(): void {
    this.available = null;
    this.probePromise = null;
  }
}

export { PlayCountsClient, type PlayCountPayload, type PlayCountResponse };