import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
@Catch()
export class ApiErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiErrorFilter.name);
  catch(error: any, host: ArgumentsHost) {
    let status = error instanceof HttpException ? error.getStatus() : 500;
    let message = error instanceof HttpException ? (error.getResponse() as any)?.message || error.message : 'Unable to complete this operation.';
    if (error?.code?.startsWith('SQLITE_CONSTRAINT')) { status=409; message='The change conflicts with existing records or database rules.'; }
    if (error?.code?.startsWith('SQLITE_BUSY')) { status=409; message='Another update is in progress. Please try again.'; }
    if (status===500) this.logger.error('Unexpected operation failure', error?.stack);
    host.switchToHttp().getResponse().status(status).json({success:false,message});
  }
}
