export interface QueueMetrics {
  inFlight: number;
  queued: number;
  processedTotal: number;
  oversellPrevented: number;
  recentEvents: Array<{
    jobId: string;
    status: 'COMPLETED' | 'CONFLICT_NO_STOCK' | 'ERROR';
    detail: string;
    waitMs: number;
    processedAt: string;
  }>;
}

class SerializedOrderQueue {
  private chain: Promise<void> = Promise.resolve();
  private inFlight = 0;
  private queued = 0;
  private processedTotal = 0;
  private oversellPrevented = 0;
  private recentEvents: QueueMetrics['recentEvents'] = [];

  enqueue<T>(label: string, task: () => Promise<T>): Promise<T> {
    const enqueuedAt = Date.now();
    const jobId = `Q-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 90 + 10)}`;
    this.queued += 1;

    return new Promise<T>((resolve, reject) => {
      this.chain = this.chain
        .then(async () => {
          this.queued = Math.max(0, this.queued - 1);
          this.inFlight += 1;
          const waitMs = Date.now() - enqueuedAt;
          try {
            const result = await task();
            this.processedTotal += 1;
            this.pushEvent({
              jobId,
              status: 'COMPLETED',
              detail: label,
              waitMs,
              processedAt: new Date().toISOString(),
            });
            resolve(result);
          } catch (err: any) {
            if (err?.code === 'OUT_OF_STOCK') {
              this.oversellPrevented += 1;
              this.pushEvent({
                jobId,
                status: 'CONFLICT_NO_STOCK',
                detail: err.message,
                waitMs,
                processedAt: new Date().toISOString(),
              });
            } else {
              this.pushEvent({
                jobId,
                status: 'ERROR',
                detail: err?.message || 'Queue job failed',
                waitMs,
                processedAt: new Date().toISOString(),
              });
            }
            reject(err);
          } finally {
            this.inFlight = Math.max(0, this.inFlight - 1);
          }
        })
        .catch(() => {
          // keep queue chain alive even if an individual job rejects
        });
    });
  }

  private pushEvent(ev: QueueMetrics['recentEvents'][number]) {
    this.recentEvents.unshift(ev);
    if (this.recentEvents.length > 25) this.recentEvents.pop();
  }

  getStatus(): QueueMetrics {
    return {
      inFlight: this.inFlight,
      queued: this.queued,
      processedTotal: this.processedTotal,
      oversellPrevented: this.oversellPrevented,
      recentEvents: this.recentEvents,
    };
  }
}

export const orderQueue = new SerializedOrderQueue();
