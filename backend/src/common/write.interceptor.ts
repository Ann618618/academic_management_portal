import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { defer, lastValueFrom, type Observable } from 'rxjs';
@Injectable()
export class WriteInterceptor implements NestInterceptor {
  private tail: Promise<unknown> = Promise.resolve();
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    // All handlers share one SQLite connection. Queue reads too, so they cannot
    // observe another handler's uncommitted transaction. Guards only read identity.
    return defer(() => {
      const current = this.tail.then(() => lastValueFrom(next.handle()));
      this.tail = current.catch(() => undefined);
      return current;
    });
  }
}
