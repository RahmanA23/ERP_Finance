// ============================================================================
// Event Publisher — RabbitMQ async event publisher
// Architecture: "Domain events are published to RabbitMQ for async processing"
// Falls back gracefully when RabbitMQ is not configured
// ============================================================================

import { DomainEvent } from "./domain-event";
import { logger } from "@/lib/logger/logger";
import { config } from "@/config";

type Connection = any;
type Channel = any;

export class EventPublisher {
  private connection: Connection | null = null;
  private channel: Channel | null = null;
  private isConnected = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  async connect(): Promise<void> {
    if (!config.queue.enabled) {
      logger.info("RabbitMQ is disabled. Events will not be published asynchronously.");
      return;
    }

    try {
      const amqplib = await import("amqplib");
      this.connection = await amqplib.connect(config.queue.url);
      this.channel = await this.connection.createChannel();

      await this.channel.assertExchange("domain-events", "topic", {
        durable: true,
      });

      await this.channel.assertExchange("dlx", "topic", {
        durable: true,
      });

      this.isConnected = true;
      logger.info("Connected to RabbitMQ");

      this.connection.on("close", () => {
        this.isConnected = false;
        this.scheduleReconnect();
      });

      this.connection.on("error", (err: Error) => {
        logger.error("RabbitMQ connection error", err);
        this.isConnected = false;
        this.scheduleReconnect();
      });
    } catch (error) {
      logger.error("Failed to connect to RabbitMQ", error as Error);
      this.isConnected = false;
      this.scheduleReconnect();
    }
  }

  async publish<T>(event: DomainEvent<T>): Promise<void> {
    if (!this.isConnected || !this.channel) {
      logger.warn("RabbitMQ not connected. Event not published.", {
        eventName: event.metadata.eventName,
        correlationId: event.metadata.correlationId,
      });
      return;
    }

    try {
      const routingKey = event.metadata.eventName;
      const buffer = Buffer.from(JSON.stringify(event));

      this.channel.publish("domain-events", routingKey, buffer, {
        persistent: true,
        contentType: "application/json",
        headers: {
          "correlation-id": event.metadata.correlationId,
          "event-version": event.metadata.eventVersion,
        },
      });

      logger.debug("Event published to RabbitMQ", {
        eventName: event.metadata.eventName,
        routingKey,
      });
    } catch (error) {
      logger.error("Failed to publish event to RabbitMQ", error as Error, {
        eventName: event.metadata.eventName,
      });
    }
  }

  async disconnect(): Promise<void> {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    try {
      await this.channel?.close();
      await this.connection?.close();
    } catch {
      // ignore close errors
    }
    this.isConnected = false;
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 5000);
  }
}

export const eventPublisher = new EventPublisher();
