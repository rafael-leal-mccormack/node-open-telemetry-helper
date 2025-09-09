import { trace, Span, SpanStatusCode, context, Context } from '@opentelemetry/api';

export interface SpanAttributes {
  [key: string]: string | number | boolean;
}

const serviceName = process.env.OTEL_SERVICE_NAME!;

export interface TracingOptions {
  attributes?: SpanAttributes;
  onError?: (error: Error, span: Span) => void;
  parentContext?: Context; // OpenTelemetry Context
}

/**
 * Tracing utility class that provides clean abstractions for span management
 */
export class TracingHelper {
  private static tracer = trace.getTracer(serviceName);

  /**
   * Execute an operation within a span with automatic error handling
   */
  static async withSpan<T>(
    spanName: string,
    operation: (span: Span) => Promise<T>,
    options: TracingOptions = {}
  ): Promise<T> {
    // Use provided parent context or fall back to currently active context
    const parentContext = options.parentContext || context.active();
    
    // Start span with the appropriate parent context
    const span = this.tracer.startSpan(spanName, {
      attributes: {
        'service.name': serviceName,
        ...options.attributes,
      },
    }, parentContext);

    // Execute the operation within the span context to ensure proper parent-child relationships
    return context.with(trace.setSpan(parentContext, span), async () => {
      try {
        const result = await operation(span);
        span.setStatus({ code: SpanStatusCode.OK });
        return result;
      } catch (error) {
        const err = error as Error;
        span.recordException(err);
        span.setStatus({ 
          code: SpanStatusCode.ERROR, 
          message: err.message 
        });
        
        if (options.onError) {
          options.onError(err, span);
        }
        
        throw error;
      } finally {
        span.end();
      }
    });
  }

  /**
   * Execute a synchronous operation within a span
   */
  static withSpanSync<T>(
    spanName: string,
    operation: (span: Span) => T,
    options: TracingOptions = {}
  ): T {
    // Use provided parent context or fall back to currently active context
    const parentContext = options.parentContext || context.active();
    
    // Start span with the appropriate parent context
    const span = this.tracer.startSpan(spanName, {
      attributes: {
        'service.name': serviceName,
        ...options.attributes,
      },
    }, parentContext);

    // Execute the operation within the span context to ensure proper parent-child relationships
    return context.with(trace.setSpan(parentContext, span), () => {
      try {
        const result = operation(span);
        span.setStatus({ code: SpanStatusCode.OK });
        return result;
      } catch (error) {
        const err = error as Error;
        span.recordException(err);
        span.setStatus({ 
          code: SpanStatusCode.ERROR, 
          message: err.message 
        });
        
        if (options.onError) {
          options.onError(err, span);
        }
        
        throw error;
      } finally {
        span.end();
      }
    });
  }

  /**
   * Create a span without executing an operation (for manual management)
   * Note: When using this method, you must manually manage the span context
   */
  static createSpan(spanName: string, attributes: SpanAttributes = {}, parentContext?: Context): Span {
    const contextToUse = parentContext || context.active();
    const span = this.tracer.startSpan(spanName, {
      attributes: {
        'service.name': serviceName,
        ...attributes,
      },
    }, contextToUse);
    return span
  }

  /**
   * Add attributes to the current active span
   */
  static addAttributes(attributes: SpanAttributes): void {
    const span = trace.getActiveSpan();
    if (span) {
      span.setAttributes(attributes);
    }
  }

  /**
   * Record an exception in the current active span
   */
  static recordException(error: Error): void {
    const span = trace.getActiveSpan();
    if (span) {
      span.recordException(error);
      span.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
    }
  }
}

/**
 * Convenience function for quick span creation
 */
export const withSpan = TracingHelper.withSpan.bind(TracingHelper);
export const withSpanSync = TracingHelper.withSpanSync.bind(TracingHelper); 
