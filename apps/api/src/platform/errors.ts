import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { ZodError, type ZodType } from 'zod';
import { ErrorCode } from '@interviewly/contracts';

/** A failure with an HTTP status and a stable code, rendered as RFC 9457 problem+json. */
export class AppError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}

export const notFound = (what = 'Resource') => new AppError(404, ErrorCode.NOT_FOUND, `${what} not found.`);

/** Parse a request body with a shared schema; failures become 422 problems. */
export function parse<T extends ZodType>(schema: T, input: unknown) {
  return schema.parse(input ?? {}) as ReturnType<T['parse']>;
}

const TITLES: Record<number, string> = { 400: 'Bad request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not found', 409: 'Conflict', 413: 'Payload too large', 422: 'Unprocessable content', 429: 'Too many requests', 500: 'Internal server error' };

@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly log = new Logger('Problem');
  catch(err: unknown, host: ArgumentsHost) {
    const reply = host.switchToHttp().getResponse();
    let status = 500, code = 'INTERNAL', detail = 'Something went wrong. Try again.';
    let errors: { path: string; message: string }[] | undefined;
    if (err instanceof AppError) { status = err.status; code = err.code; detail = err.message; }
    else if (err instanceof ZodError) {
      status = 422; code = ErrorCode.VALIDATION; detail = 'Some fields are missing or invalid.';
      errors = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    } else if (err instanceof ThrottlerException) { status = 429; code = ErrorCode.RATE_LIMITED; detail = 'Too many requests. Wait a minute and try again.'; }
    else if (err instanceof HttpException) { status = err.getStatus(); code = status === 404 ? ErrorCode.NOT_FOUND : `HTTP_${status}`; detail = err.message; }
    else this.log.error(err instanceof Error ? err.stack ?? err.message : String(err));
    reply.status(status).header('content-type', 'application/problem+json').send({
      type: `https://docs.interviewly.app/errors/${code.toLowerCase()}`,
      title: TITLES[status] ?? 'Error', status, code, detail, ...(errors ? { errors } : {}),
    });
  }
}
