// ============================================================================
// In-Memory Event Bus — Sync event handling within the same process
// Architecture: "Services emit domain events to the event bus"
// Handlers execute synchronously for transactional consistency
// ============================================================================

import { DomainEvent, EventMetadata } from "./domain-event";
import { generateCorrelationId, getCorrelationId } from "@/lib/logger/correlation";
import { logger } from "@/lib/logger/logger";
import crypto from "crypto";

export type EventHandler<T = unknown> = (event: DomainEvent<T>) => Promise<void> | void;

export class EventBus {
  private handlers = new Map<string, Set<EventHandler>>();
  private static instance: EventBus;

  static getInstance(): EventBus {
    if (!EventBus.instance) {
      EventBus.instance = new EventBus();
    }
    return EventBus.instance;
  }

  subscribe<T>(eventName: string, handler: EventHandler<T>): void {
    if (!this.handlers.has(eventName)) {
      this.handlers.set(eventName, new Set());
    }
    this.handlers.get(eventName)!.add(handler as EventHandler);
    logger.debug(`Event handler registered`, { eventName, handler: handler.constructor.name });
  }

  unsubscribe<T>(eventName: string, handler: EventHandler<T>): void {
    const handlers = this.handlers.get(eventName);
    if (handlers) {
      handlers.delete(handler as EventHandler);
    }
  }

  async publish<T>(eventName: string, data: T, metadata?: Partial<EventMetadata>): Promise<void> {
    const event: DomainEvent<T> = {
      metadata: {
        eventId: crypto.randomUUID(),
        eventName,
        eventVersion: 1,
        correlationId: getCorrelationId(),
        occurredAt: new Date().toISOString(),
        ...metadata,
      },
      data,
    };

    const handlers = this.handlers.get(eventName);
    if (!handlers || handlers.size === 0) {
      logger.debug(`No handlers for event`, { eventName });
      return;
    }

    logger.info(`Publishing event`, {
      eventName,
      handlerCount: handlers.size,
      correlationId: event.metadata.correlationId,
    });

    const errors: Error[] = [];
    for (const handler of handlers) {
      try {
        await handler(event);
      } catch (error) {
        logger.error(`Event handler failed`, error as Error, {
          eventName,
          correlationId: event.metadata.correlationId,
        });
        errors.push(error as Error);
      }
    }

    if (errors.length > 0) {
      throw errors[0];
    }
  }

  removeAllListeners(): void {
    this.handlers.clear();
  }
}

export const eventBus = EventBus.getInstance();
