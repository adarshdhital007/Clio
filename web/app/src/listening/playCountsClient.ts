import axios, { type AxiosInstance, AxiosError } from 'axios';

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
  private client: AxiosInstance;
  private available: boolean | null = null;
  private probePromise: Promise<boolean> | null = null;
  private retryQueue: Map<string, number> = new Map();
  private maxRetries = 3;
  private baseRetryDelay = 1000;

  constructor(baseURL: string) {
    this.client = axios.create({
      baseURL,
      timeout: 5000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Response interceptor for automatic error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        if (error.code === 'ECONNABORTED') {
          console.warn('[play-counts] request timeout');
        } else if (error.response?.status === 500) {
          console.error('[play-counts] server error:', error.response.data);
        } else if (!error.response) {
          console.error('[play-counts] network error:', error.message);
        }
        return Promise.reject(error);
      }
    );
  }

  async probe(): Promise<boolean> {
    if (this.probePromise) return this.probePromise;

    this.probePromise = (async () => {
      try {
        const response = await this.client.get('/health', {
          timeout: 2500,
          validateStatus: (status) => status === 200,
        });
        this.available = response.status === 200;
      } catch {
        this.available = false;
      }
      return this.available;
    })();

    return this.probePromise;
  }

  private async sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private getRetryDelay(attemptNumber: number): number {
    // Exponential backoff: 1s, 2s, 4s
    return this.baseRetryDelay * Math.pow(2, attemptNumber);
  }

  async increment(payload: PlayCountPayload): Promise<boolean> {
    // Check availability first
    if (this.available === false) return false;
    if (this.available !== true) {
      const ok = await this.probe();
      if (!ok) return false;
    }

    const retryCount = this.retryQueue.get(payload.trackId) || 0;

    try {
      const response = await this.client.post<PlayCountResponse>('/increment', payload, {
        timeout: 10000, // Longer timeout since we now wait for blob sync
      });

      if (response.data.ok) {
        // Success - clear retry count
        this.retryQueue.delete(payload.trackId);
        return true;
      }

      throw new Error(response.data.error || 'Increment failed');
    } catch (error) {
      if (error instanceof AxiosError) {
        // Network errors, timeouts, or server errors
        const isRetryable =
          !error.response || // Network error
          error.code === 'ECONNABORTED' || // Timeout
          (error.response.status >= 500 && error.response.status < 600); // Server error

        if (isRetryable && retryCount < this.maxRetries) {
          // Schedule retry with exponential backoff
          this.retryQueue.set(payload.trackId, retryCount + 1);
          const delay = this.getRetryDelay(retryCount);

          console.warn(
            `[play-counts] retry ${retryCount + 1}/${this.maxRetries} for ${payload.trackId} in ${delay}ms`
          );

          await this.sleep(delay);
          return this.increment(payload);
        }

        // Max retries reached or non-retryable error
        this.retryQueue.delete(payload.trackId);

        if (error.response?.status === 400) {
          // Client error - don't mark as unavailable
          console.error('[play-counts] invalid payload:', error.response.data);
        } else {
          // Mark as unavailable for this session
          this.available = false;
          console.error('[play-counts] service unavailable:', error.message);
        }
      } else {
        console.error('[play-counts] unexpected error:', error);
      }

      return false;
    }
  }

  isAvailable(): boolean {
    return this.available === true;
  }

  reset(): void {
    this.available = null;
    this.probePromise = null;
    this.retryQueue.clear();
  }
}

export { PlayCountsClient, type PlayCountPayload, type PlayCountResponse };
