// ============================================================================
// Queue Producer — Publishes messages to RabbitMQ queues
// ============================================================================

import { logger } from "@/lib/logger/logger";
import { config } from "@/config";
import { QUEUES, QueueName } from "./queue-config";
import type { DomainEvent } from "@/lib/events/domain-event";
import { getCorrelationId } from "@/lib/logger/correlation";

type Channel = any;

interface QueueMessage<T = unknown> {
  id: string;
  type: string;
  timestamp: string;
  correlationId: string;
  data: T;
  retryCount: number;
}

export class QueueProducer {
  private channel: Channel | null = null;
  private isConnected = false;

  setChannel(channel: Channel): void {
    this.channel = channel;
    this.isConnected = true;
  }

  async publish<T>(queue: QueueName, data: T, options?: { delayMs?: number }): Promise<void> {
    if (!this.isConnected || !this.channel) {
      logger.warn("Queue not connected. Message not published.", { queue });
      return;
    }

    const message: QueueMessage<T> = {
      id: crypto.randomUUID(),
      type: queue,
      timestamp: new Date().toISOString(),
      correlationId: getCorrelationId(),
      data,
      retryCount: 0,
    };

    const buffer = Buffer.from(JSON.stringify(message));
    const routingKey = queue;

    try {
      this.channel.publish("commands", routingKey, buffer, {
        persistent: true,
        contentType: "application/json",
        headers: {
          "correlation-id": message.correlationId,
          "x-delay": options?.delayMs,
        },
      });

      logger.debug("Message published to queue", { queue, messageId: message.id });
    } catch (error) {
      logger.error("Failed to publish message to queue", error as Error, { queue });
    }
  }

  async publishEvent(event: DomainEvent): Promise<void> {
    if (!this.isConnected || !this.channel) {
      return;
    }

    const buffer = Buffer.from(JSON.stringify(event));
    const routingKey = event.metadata.eventName;

    try {
      this.channel.publish("domain-events", routingKey, buffer, {
        persistent: true,
        contentType: "application/json",
        headers: {
          "correlation-id": event.metadata.correlationId,
        },
      });
    } catch (error) {
      logger.error("Failed to publish event", error as Error, {
        eventName: event.metadata.eventName,
      });
    }
  }

  disconnect(): void {
    this.isConnected = false;
    this.channel = null;
  }
}

function getRandomValues(array: Uint8Array): Uint8Array {
  for (let i = 0; i < array.length; i++) {
    array[i] = Math.floor(Math.random() * 256);
  }
  return array;
}

const crypto = { randomUUID: () => {
  const bytes = getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}};

export const queueProducer = new QueueProducer();
