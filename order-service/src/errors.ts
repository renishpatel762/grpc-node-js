import * as grpc from '@grpc/grpc-js';

export interface HttpErrorResponse {
  statusCode: number;
  error: string;
  message: string;
}

/**
 * Maps a gRPC status code to its corresponding HTTP status code.
 * 
 * Production Rationale:
 * When building hybrid REST-gRPC backends, API consumers expect standard HTTP status codes.
 * Mapping codes like NOT_FOUND -> 404 or FAILED_PRECONDITION -> 400 provides a RESTful
 * interface that hides internal RPC implementation details.
 */
export function mapGrpcToHttpError(grpcError: any): HttpErrorResponse {
  const code = grpcError.code as grpc.status | undefined;
  const message = grpcError.message || 'An unexpected error occurred';

  // Strip gRPC message metadata prefixes (e.g. "5 NOT_FOUND: ...") if present
  const cleanMessage = message.replace(/^\d+\s+[A-Z_]+:\s*/, '');

  switch (code) {
    case grpc.status.INVALID_ARGUMENT:
      return {
        statusCode: 400,
        error: 'Bad Request',
        message: cleanMessage || 'Invalid request arguments',
      };
      
    case grpc.status.FAILED_PRECONDITION:
      return {
        statusCode: 400, // Bad Request (out of stock, invalid state)
        error: 'Bad Request',
        message: cleanMessage || 'System state does not allow execution of request',
      };

    case grpc.status.UNAUTHENTICATED:
      return {
        statusCode: 401,
        error: 'Unauthorized',
        message: cleanMessage || 'Authentication credentials missing or invalid',
      };

    case grpc.status.PERMISSION_DENIED:
      return {
        statusCode: 403,
        error: 'Forbidden',
        message: cleanMessage || 'Permission denied',
      };

    case grpc.status.NOT_FOUND:
      return {
        statusCode: 404,
        error: 'Not Found',
        message: cleanMessage || 'Requested resource not found',
      };

    case grpc.status.ALREADY_EXISTS:
      return {
        statusCode: 409,
        error: 'Conflict',
        message: cleanMessage || 'Resource already exists',
      };

    case grpc.status.RESOURCE_EXHAUSTED:
      return {
        statusCode: 429,
        error: 'Too Many Requests',
        message: cleanMessage || 'Rate limit exceeded or resource exhausted',
      };

    case grpc.status.DEADLINE_EXCEEDED:
      return {
        statusCode: 504,
        error: 'Gateway Timeout',
        message: 'The internal service took too long to respond (deadline exceeded).',
      };

    case grpc.status.UNIMPLEMENTED:
      return {
        statusCode: 501,
        error: 'Not Implemented',
        message: cleanMessage || 'Requested RPC method is not implemented',
      };

    case grpc.status.UNAVAILABLE:
      return {
        statusCode: 503,
        error: 'Service Unavailable',
        message: 'The inventory service is temporarily unavailable. Please try again later.',
      };

    case grpc.status.INTERNAL:
    default:
      return {
        statusCode: 500,
        error: 'Internal Server Error',
        message: 'An internal error occurred inside the backing services.',
      };
  }
}
