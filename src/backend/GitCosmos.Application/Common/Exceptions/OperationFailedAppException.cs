namespace GitCosmos.Application.Common.Exceptions;

public sealed class OperationFailedAppException : AppException
{
    public OperationFailedAppException(string message, string errorCode = "operation_failed", int statusCode = 500)
        : base(message, statusCode, errorCode)
    {
    }
}
