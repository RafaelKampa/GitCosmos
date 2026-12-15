using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Common.Profiles;
using GitCosmos.Application.DTOs.Requests.Repository;
using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Infrastructure.Git;

public class RepositoryAdvanced(IBoundedGitProcessRunner reader, IGitMutationRunner writer, IGitRepositoryInspector inspector):IRepositoryAdvanced
{
    private static ValidationAppException Invalid()=>new(LocalizedText.Get("advanced.invalid"));
    private async Task<string> Read(string path,IReadOnlyList<string> args,CancellationToken ct)
    {
        var result=await reader.RunLimitedAsync(path,args,2_000_000,ct);
        if(result.ExitCode!=0)throw GitFailure.From(result);
        if(result.Truncated)throw new OperationFailedAppException(LocalizedText.Get("history.limit"));
        return result.Output;
    }
    private async Task<bool> Available(string path,string tool,CancellationToken ct)
    {
        var result=await reader.RunLimitedAsync(path,[tool,"version"],1024,ct);
        return result.ExitCode==0&&!result.Truncated;
    }
    private async Task<T> Locked<T>(string path,Func<Task<T>> action,CancellationToken ct)
    {
        var root=await inspector.InspectAsync(path,ct);
        if(!root.LocalPath.Equals(Path.TrimEndingDirectorySeparator(Path.GetFullPath(path)),StringComparison.OrdinalIgnoreCase))throw Invalid();
        var common=(await Read(path,["rev-parse","--path-format=absolute","--git-common-dir"],ct)).Trim();
        var gate=GitRepositoryMutationLock.For(common);await gate.WaitAsync(ct);
        try{return await action();}finally{gate.Release();}
    }
    public Task<AdvancedInfo> ReadAsync(string path,RepositoryAdvancedRequest request,CancellationToken ct)=>Locked(path,async()=>
    {
        var flow=await Available(path,"flow",ct);var lfs=await Available(path,"lfs",ct);
        var head=await reader.RunLimitedAsync(path,["rev-parse","--verify","--quiet","HEAD"],256,ct);
        var bisect=await reader.RunLimitedAsync(path,["bisect","log"],100_000,ct);
        var events="";var hasMore=false;
        if(request.Operation=="reflog")
        {
            var rows=(await Read(path,["reflog","show","--all","--date=iso-strict","--format=%H%x09%gD%x09%gs","--skip="+(request.Page*50),"--max-count=51"],ct)).Split('\n',StringSplitOptions.RemoveEmptyEntries);
            events=string.Join('\n',rows.Take(50));hasMore=rows.Length>50;
        }
        else if(request.Operation=="unreachable")
        {
            // No --lost-found: this inspection never creates recovery files or deletes objects.
            var rows=(await Read(path,["fsck","--unreachable","--no-reflogs","--no-progress"],ct)).Split('\n',StringSplitOptions.RemoveEmptyEntries).Where(row=>row.StartsWith("unreachable commit ",StringComparison.Ordinal)).ToArray();
            events=string.Join('\n',rows.Skip(request.Page*50).Take(50));hasMore=rows.Length>(request.Page+1)*50;
        }
        else if(request.Operation=="lfsLocks")
        {
            if(!lfs)throw new ValidationAppException(LocalizedText.Get("advanced.dependency"));
            events=await Read(path,["lfs","locks","--json","--remote="+request.Remote],ct);
        }
        return new AdvancedInfo(flow,lfs,head.ExitCode==0?head.Output.Trim():"",bisect.ExitCode==0?bisect.Output:"",events,hasMore);
    },ct);
    private async Task<string> Revision(string path,string revision,CancellationToken ct)
    {
        if(string.IsNullOrWhiteSpace(revision)||revision.StartsWith('-'))throw Invalid();
        var sha=(await Read(path,["rev-parse","--verify","--end-of-options",revision+"^{commit}"],ct)).Trim();
        if(!GitHistoryParser.IsSha(sha))throw Invalid();return sha;
    }
    private async Task Branch(string path,string name,CancellationToken ct)
    {
        if(string.IsNullOrWhiteSpace(name))throw Invalid();await Read(path,["check-ref-format","refs/heads/"+name],ct);
    }
    private static void SafePath(string root,string relative)
    {
        if(Path.IsPathRooted(relative)||relative.Any(char.IsControl)||relative.Contains(':')||relative.Contains('\\')||relative.Split('/').Any(part=>part is "" or "." or ".." ||part.TrimEnd(' ','.').Equals(".git",StringComparison.OrdinalIgnoreCase)))throw Invalid();
        for(var next=Path.Combine(root,relative);next.Length>root.Length;next=Path.GetDirectoryName(next)!)
            if((File.Exists(next)||Directory.Exists(next))&&(File.GetAttributes(next)&FileAttributes.ReparsePoint)!=0)throw Invalid();
    }
    private async Task<(AdvancedPlan Plan,List<string[]> Commands)> PrepareCore(string path,RepositoryAdvancedRequest r,string patch,CancellationToken ct)
    {
        List<string[]> commands=[];string[] paths=[];
        var status=await Read(path,["status","--porcelain=v1","-z","--untracked-files=all"],ct);
        var gitDir=(await Read(path,["rev-parse","--absolute-git-dir"],ct)).Trim();
        var bisect=Path.Exists(Path.Combine(gitDir,"BISECT_START"));
        if(new[]{"MERGE_HEAD","CHERRY_PICK_HEAD","REVERT_HEAD","rebase-merge","rebase-apply"}.Any(name=>Path.Exists(Path.Combine(gitDir,name))))throw new ConflictAppException(LocalizedText.Get("edit.in_progress"));
        if(bisect&&!r.Operation.StartsWith("bisect",StringComparison.Ordinal))throw new ConflictAppException(LocalizedText.Get("edit.in_progress"));
        if(r.Operation.StartsWith("lfs",StringComparison.Ordinal)&&!await Available(path,"lfs",ct))throw new ValidationAppException(LocalizedText.Get("advanced.dependency"));
        switch(r.Operation)
        {
            case "flowInit":
                if(!await Available(path,"flow",ct))throw new ValidationAppException(LocalizedText.Get("advanced.dependency"));
                if(status.Length>0)throw new ConflictAppException(LocalizedText.Get("edit.in_progress"));
                await Branch(path,r.Production,ct);await Branch(path,r.Development,ct);
                if(r.Production==r.Development)throw Invalid();
                var production=await Revision(path,"refs/heads/"+r.Production,ct);
                foreach(var prefix in new[]{r.FeaturePrefix,r.ReleasePrefix,r.HotfixPrefix})await Branch(path,prefix+"validation",ct);
                foreach(var pair in new[]{("branch.master",r.Production),("branch.develop",r.Development),("prefix.feature",r.FeaturePrefix),("prefix.release",r.ReleasePrefix),("prefix.hotfix",r.HotfixPrefix),("prefix.bugfix","bugfix/"),("prefix.support","support/"),("prefix.versiontag","")})commands.Add(["config","--local","--replace-all","gitflow."+pair.Item1,pair.Item2]);
                var exists=await reader.RunLimitedAsync(path,["show-ref","--verify","--quiet","refs/heads/"+r.Development],256,ct);
                if(exists.ExitCode==1)commands.Add(["branch","--no-track","--",r.Development,production]);else if(exists.ExitCode!=0)throw GitFailure.From(exists);
                commands.Add(["flow","init","-d"]);
                break;
            case "lfsTrack":
                if(string.IsNullOrWhiteSpace(r.Pattern))throw Invalid();SafePath(path,".gitattributes");
                commands.Add(["lfs","install","--local"]);commands.Add(["lfs","track","--",r.Pattern]);break;
            case "lfsFetch":commands.Add(["lfs","fetch",r.Remote]);break;
            case "lfsPull":commands.Add(["lfs","pull",r.Remote]);break;
            case "lfsPrune":commands.Add(["lfs","prune","--verify-remote"]);break;
            case "lfsUninstall":commands.Add(["lfs","uninstall","--local"]);break;
            case "patch":
                if(r.Patch.Length==0)throw Invalid();
                var stats=await Read(path,["apply","--numstat","-z",patch],ct);
                paths=stats.Split('\0',StringSplitOptions.RemoveEmptyEntries).Select(row=>row.Split('\t',3)).Select(row=>row.Length==3?row[2]:throw Invalid()).ToArray();
                if(paths.Length==0||paths.Length>2000||paths.Sum(file=>file.Length+3)>20000)throw Invalid();foreach(var file in paths)SafePath(path,file);
                if(r.Paths is {Length:>0}&&r.Paths.Any(file=>!paths.Contains(file,StringComparer.Ordinal)))throw Invalid();
                if(r.Paths is {Length:>0})paths=paths.Where(file=>r.Paths.Contains(file,StringComparer.Ordinal)).ToArray();
                var includes=(r.Paths??[]).Select(file=>"--include="+file.Replace("[","[[]").Replace("*","[*]").Replace("?","[?]")).ToArray();
                string[] args=["apply",..r.Staged?new[]{"--index"}:Array.Empty<string>(),..includes,"--",patch];
                await Read(path,["apply","--check",..args.Skip(1)],ct);commands.Add(args);break;
            case "bisectStart":
                if(bisect||status.Length>0)throw new ConflictAppException(LocalizedText.Get("edit.in_progress"));
                var bad=await Revision(path,r.Reference,ct);var good=await Revision(path,r.Good,ct);
                if(bad==good)throw Invalid();await Read(path,["merge-base","--is-ancestor",good,bad],ct);
                commands.Add(["bisect","start",bad,good,"--"]);break;
            case "bisectGood":case "bisectBad":case "bisectSkip":case "bisectReset":
                if(!bisect||status.Length>0)throw new ConflictAppException(LocalizedText.Get("edit.in_progress"));
                commands.Add(["bisect",r.Operation[6..].ToLowerInvariant()]);break;
            case "fetch":
                var remotes=r.AllRemotes?(await Read(path,["remote"],ct)).Split('\n',StringSplitOptions.RemoveEmptyEntries|StringSplitOptions.TrimEntries):new[]{r.Remote};
                if(remotes.Length==0)throw Invalid();
                foreach(var remote in remotes){if(remote.StartsWith('-')||remote.Length==0)throw Invalid();commands.Add(["fetch",r.Prune?"--prune":"--no-prune",..r.Tags switch{"all"=>new[]{"--tags"},"none"=>new[]{"--no-tags"},_=>Array.Empty<string>()},"--no-recurse-submodules","--",remote]);}break;
            case "pull":
                await Branch(path,r.Reference,ct);
                commands.Add(["-c","core.editor=true","pull",..r.PullStrategy switch{"merge"=>new[]{"--no-rebase","--no-edit"},"rebase"=>new[]{"--rebase"},_=>new[]{"--ff-only","--no-rebase"}},"--no-autostash","--no-recurse-submodules","--",r.Remote,"refs/heads/"+r.Reference]);break;
            case "checkout":
                if(status.Length>0)throw new ConflictAppException(LocalizedText.Get("edit.in_progress"));
                await Branch(path,r.Reference,ct);await Revision(path,"refs/heads/"+r.Reference,ct);
                commands.Add(["switch","--no-guess","--no-overwrite-ignore","--no-recurse-submodules","--",r.Reference]);
                if(r.UpdateSubmodules)commands.Add(["-c","protocol.file.allow=never","-c","protocol.ext.allow=never","submodule","update","--init","--recursive","--checkout"]);break;
            default:throw Invalid();
        }
        if(new[]{"lfsPrune","lfsUninstall"}.Contains(r.Operation)&&!r.Confirm)throw Invalid();
        var refs=await Read(path,["for-each-ref","--format=%(refname)%00%(objectname)"],ct);
        var head=await reader.RunLimitedAsync(path,["rev-parse","--verify","--quiet","HEAD"],256,ct);
        if(head.ExitCode is not (0 or 1)||head.Truncated)throw GitFailure.From(head);
        var symbolic=await reader.RunLimitedAsync(path,["symbolic-ref","--quiet","HEAD"],1024,ct);
        if(symbolic.ExitCode is not (0 or 1)||symbolic.Truncated)throw GitFailure.From(symbolic);
        // Keep large binary changes out of the preview fingerprint payload. Patch targets and
        // .gitattributes are additionally hashed below without serializing their contents.
        var diff=await Read(path,["diff","--raw","--no-abbrev","--"],ct)+await Read(path,["diff","--cached","--raw","--no-abbrev","--"],ct);
        var config=await Read(path,["config","--local","--list"],ct);
        var bisectLog=bisect?await Read(path,["bisect","log"],ct):"";
        var files=paths.Concat(r.Operation=="lfsTrack"?new[]{".gitattributes"}:Array.Empty<string>()).Where(file=>File.Exists(Path.Combine(path,file))).ToArray();
        var fileHashes=files.Length>0?await Read(path,["hash-object","--no-filters","--",..files],ct):"";
        var payload=JsonSerializer.Serialize(new{Path=path,Request=r,Profile=GitProfileExecution.Fingerprint,refs,status,diff,config,bisectLog,fileHashes,Head=head.Output,Symbolic=symbolic.Output});
        var token=Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(payload)));
        var preview=commands.Select(args=>RepositoryCommandPreview.Format(args.Select(value=>r.Operation=="patch"&&value==patch?"<uploaded.patch>":value).ToArray())).ToArray();
        if(r.Operation=="pull"&&r.AutoStash)preview=preview.Select(command=>"git stash push --include-untracked -m 'GitCosmos pull <operation-id>'\n"+command+"\ngit stash apply --index <saved-stash-sha>\ngit stash drop <saved-stash-reference>").ToArray();
        return(new(token,preview,paths),commands);
    }
    private static async Task<T> WithPatch<T>(RepositoryAdvancedRequest request,Func<string,Task<T>> action,CancellationToken ct)
    {
        if(request.Operation!="patch")return await action("");
        var temp=Path.Combine(Path.GetTempPath(),"gitcosmos-patch-"+Guid.NewGuid().ToString("N")+".patch");
        try{await File.WriteAllTextAsync(temp,request.Patch,new UTF8Encoding(false),ct);return await action(temp);}finally{File.Delete(temp);}
    }
    public Task<AdvancedPlan> PrepareAsync(string path,RepositoryAdvancedRequest request,CancellationToken ct)=>Locked(path,()=>WithPatch(request,async patch=>(await PrepareCore(path,request,patch,ct)).Plan,ct),ct);
    public Task<AdvancedResult> ExecuteAsync(string path,ExecuteRepositoryAdvancedRequest request,CancellationToken ct)=>Locked(path,()=>WithPatch(request.Request,async patch=>
    {
        var prepared=await PrepareCore(path,request.Request,patch,ct);
        if(prepared.Plan.Token!=request.Token)throw new ConflictAppException(LocalizedText.Get("edit.stale"));
        List<AdvancedStep> steps=[];
        for(var i=0;i<prepared.Commands.Count;i++)
        {
            if(ct.IsCancellationRequested){if(steps.Count==0)ct.ThrowIfCancellationRequested();break;}
            var result=request.Request.Operation=="pull"
                ? await RepositoryPull.RunAsync(reader,writer,path,request.Request.AutoStash,()=>writer.RunAsync(path,prepared.Commands[i],ct),ct)
                : await writer.RunAsync(path,prepared.Commands[i],ct);
            var diagnostic=GitFailure.From(result);
            var output=result.ExitCode==0&&string.IsNullOrWhiteSpace(result.Output)&&string.IsNullOrWhiteSpace(result.Error)?"":diagnostic.Message;
            steps.Add(new(prepared.Plan.Commands[i],result.ExitCode==0,output,result.ExitCode==0?"":diagnostic.ErrorCode));
            if(result.ExitCode!=0)break;
        }
        var failed=steps.FirstOrDefault(step=>!step.Success);
        return new AdvancedResult(steps,steps.Count==prepared.Commands.Count&&failed is null){AuthenticationRequired=failed?.ErrorCode=="git_authentication",Warning=failed?.Output};
    },ct),ct);
}
