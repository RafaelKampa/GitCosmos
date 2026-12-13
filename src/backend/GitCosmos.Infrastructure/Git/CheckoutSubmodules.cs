using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Infrastructure.Git;
public static class CheckoutSubmodules
{
    public static readonly string[] Arguments=["-c","protocol.file.allow=never","-c","protocol.ext.allow=never","submodule","update","--init","--recursive","--checkout"];
    public static async Task UpdateAsync(IGitMutationRunner writer,string path,CancellationToken ct)
    {
        try
        {
            var result=await writer.RunAsync(path,Arguments,ct);
            if(result.ExitCode!=0)throw GitFailure.From(result);
        }
        catch(OperationFailedAppException error){throw new OperationFailedAppException(LocalizedText.Get("advanced.checkout_partial")+Environment.NewLine+error.Message,error.ErrorCode,error.StatusCode);}
    }
}
