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

  async increment(payload: PlayCountPayload): Promise<boolean> {
    if (this.available === false) return false;

    try {
      const response = await fetch(this.endpoint('/increment'), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
      });

      if (!response.ok) {
        if (response.status === 400) {
          console.error('[play-counts] invalid payload:', await response.text());
          return false;
        }
        this.available = false;
        return false;
      }

      const data = (await response.json()) as PlayCountResponse;
      if (data.ok) {
        this.available = true;
        return true;
      }
      return false;
    } catch (error) {
      this.available = false;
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