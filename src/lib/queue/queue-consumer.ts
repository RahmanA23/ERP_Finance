// ============================================================================
// Queue Consumer — Base class for all queue consumers/workers
// Architecture: "Exponential backoff: retry after 1s, 5s, 30s, 5min, 30min"
// "After max retries, message moves to Dead Letter Exchange"
// ============================================================================

import { logger } from "@/lib/logger/logger";
import { config } from "@/config";
import { getRetryDelay, QUEUES } from "./queue-config";
import type { QueueName } from "./queue-config";

type Channel = any;
type Message = any;

export interface QueueMessage<T = unknown> {
  id: string;
  type: string;
  timestamp: string;
  correlationId: string;
  data: T;
  retryCount: number;
}

export abstract class BaseConsumer {
  protected abstract readonly queueName: QueueName;
  protected channel: Channel | null = null;
  protected isRunning = false;

  setChannel(channel: Channel): void {
    this.channel = channel;
  }

  async start(): Promise<void> {
    if (!this.channel) {
      logger.error("Cannot start consumer: no channel set", undefined, {
        queue: this.queueName,
      });
      return;
    }

    this.isRunning = true;

    await this.channel.consume(
      this.queueName,
      async (msg: Message) => {
        if (!msg) return;

        try {
          const content: QueueMessage = JSON.parse(msg.content.toString());
          logger.debug("Consumer received message", {
            queue: this.queueName,
            messageId: content.id,
            retryCount: content.retryCount,
          });

          await this.handleMessage(content);

          this.channel!.ack(msg);
        } catch (error) {
          await this.handleFailure(msg, error);
        }
      },
      { noAck: false }
    );

    logger.info("Consumer started", { queue: this.queueName });
  }

  async stop(): Promise<void> {
    this.isRunning = false;
  }

  protected abstract handleMessage(message: QueueMessage): Promise<void>;

  private async handleFailure(msg: Message, error: unknown): Promise<void> {
    const content: QueueMessage = JSON.parse(msg.content.toString());
    const attempt = content.retryCount ?? 0;

    logger.error("Message processing failed", error as Error, {
      queue: this.queueName,
      messageId: content.id,
      retryCount: attempt,
    });

    if (attempt < config.queue.retryMaxAttempts - 1) {
      // Retry with delay — reject + re-queue
      const delayMs = getRetryDelay(attempt);
      content.retryCount = attempt + 1;

      logger.info(`Scheduling retry in ${delayMs}ms`, {
        queue: this.queueName,
        messageId: content.id,
        nextAttempt: attempt + 1,
      });

      // Re-publish with updated retry count
      if (this.channel) {
        const updatedBuffer = Buffer.from(JSON.stringify(content));
        this.channel.publish("commands", this.queueName, updatedBuffer, {
          persistent: true,
          headers: {
            "x-delay": delayMs,
          },
        });
      }

      this.channel?.ack(msg);
    } else {
      // Max retries exceeded — send to DLX
      logger.error("Message sent to dead letter queue after max retries", undefined, {
        queue: this.queueName,
        messageId: content.id,
        retryCount: attempt,
      });

      // Publish to DLX exchange
      if (this.channel) {
        this.channel.publish("dlx", this.queueName, msg.content, {
          persistent: true,
          headers: {
            "original-queue": this.queueName,
            "failure-reason": (error as Error)?.message ?? "Unknown",
          },
        });
      }

      this.channel?.ack(msg);
    }
  }
}
