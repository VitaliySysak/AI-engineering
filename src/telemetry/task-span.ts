/**
 * Один запит = один батьківський спан = один trace_id у відповіді й журналі (Лабораторна 4, крок 06).
 * Спани AI SDK (invoke_agent, кроки) стають його дітьми, бо виклик моделі йде всередині startActiveSpan.
 * Вмісту запитів і відповідей немає: виклики моделі мають recordInputs/recordOutputs: false.
 */
import { trace, type Span } from '@opentelemetry/api';

const tracer = trace.getTracer('lab4-app');

export async function withTaskSpan<T>(workflow: string, taskId: string, fn: (traceId: string) => Promise<T>): Promise<T> {
  return tracer.startActiveSpan(`invoke_workflow ${workflow}`, async (span: Span) => {
    // імʼя з конвенції GenAI: "invoke_workflow {gen_ai.workflow.name}"
    span.setAttribute('gen_ai.workflow.name', workflow);
    // власний атрибут: у конвенції поля для task_id немає
    span.setAttribute('lab4.task_id', taskId);
    try {
      return await fn(span.spanContext().traceId);
    } finally {
      span.end();
    }
  });
}
