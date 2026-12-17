using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
using System.Security.Cryptography;
using System.Text;
namespace GitCosmos.Infrastructure.Git;

public static class BranchCreation
{
    public static async Task<string> DiscardStateAsync(IBoundedGitProcessRunner reader,string root,RepositoryBranchRequest request,CancellationToken ct)
    {
        if(!request.CheckoutAfterCreate || request.LocalChangesAction!="discard")return "";
        var diff=await reader.RunLimitedAsync(root,["diff","--no-ext-diff","--no-textconv","--binary","HEAD","--"],20_000_000,ct);
        var untracked=await reader.RunLimitedAsync(root,["ls-files","--others","--exclude-standard","-z"],1_000_000,ct);
        if(diff.ExitCode!=0 || diff.Truncated)throw GitFailure.From(diff);
        if(untracked.ExitCode!=0 || untracked.Truncated)throw GitFailure.From(untracked);
        var state=new StringBuilder(diff.Output);
        foreach(var path in untracked.Output.Split('\0',StringSplitOptions.RemoveEmptyEntries).Order(StringComparer.Ordinal))
        {
            var full=CommitExplorer.SafePath(root,path);
            using var stream=File.OpenRead(full);
            state.Append('\0').Append(path).Append(':').Append(Convert.ToHexString(await SHA256.HashDataAsync(stream,ct)));
        }
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(state.ToString())));
    }
    public static bool Checkout(RepositoryBranchRequest request,RepositoryBranchPlan plan)=>
        request.CheckoutAfterCreate && !(plan.HasLocalChanges && request.LocalChangesAction=="noCheckout");

    public static void Validate(RepositoryBranchRequest request,bool dirty)
    {
        if(request.LocalChangesAction is not ("" or "noCheckout" or "stash" or "discard"))
            throw new ValidationAppException(LocalizedText.Get("branch.invalid"));
        if(request.CheckoutAfterCreate && dirty && request.LocalChangesAction.Length==0)
            throw new ConflictAppException(LocalizedText.Get("branch.checkout_blocked"));
    }
    public static string[] CreateArguments(RepositoryBranchRequest request,RepositoryBranchPlan plan)=>
        ["branch","--no-track","--no-recurse-submodules","--",request.NewName,plan.Sha];
    public static string[] SwitchArguments(RepositoryBranchRequest request)=>
        ["switch","--no-guess","--no-overwrite-ignore","--no-recurse-submodules","--",request.NewName];

    public static async Task<string> ExecuteAsync(IBoundedGitProcessRunner reader,IGitMutationRunner writer,
        string path,RepositoryBranchRequest request,RepositoryBranchPlan plan,CancellationToken ct)
    {
        var created=await writer.RunAsync(path,CreateArguments(request,plan),ct);
        if(created.ExitCode!=0)throw GitFailure.From(created);
        try
        {
        if(!Checkout(request,plan))return request.NewName;
        async Task<LimitedGitOutput> Switch()
        {
            if(plan.HasLocalChanges && request.LocalChangesAction=="discard")
            {
                var reset=await writer.RunAsync(path,["reset","--hard","--no-recurse-submodules"],ct);
                if(reset.ExitCode!=0)return reset;
                var clean=await writer.RunAsync(path,["clean","-fd"],ct);
                if(clean.ExitCode!=0)return clean;
            }
            return await writer.RunAsync(path,SwitchArguments(request),ct);
        }
        var result=await RepositoryPull.RunAsync(reader,writer,path,request.LocalChangesAction=="stash",Switch,ct,"branch_create");
        if(result.ExitCode!=0)throw GitFailure.From(result);
        if(request.UpdateSubmodulesAfterCheckout)await CheckoutSubmodules.UpdateAsync(writer,path,ct);
        return request.NewName;
        }
        catch(OperationFailedAppException failure)
        {
            throw new OperationFailedAppException(failure.Message+Environment.NewLine+LocalizedText.Get("branch_create.partial")+" "+request.NewName,"branch_create_partial");
        }
    }
}
