using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using GitCosmos.Application.Common;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Common.Profiles;
using GitCosmos.Application.DTOs.Requests.Profile;
using GitCosmos.Application.DTOs.Responses.Profile;
using GitCosmos.Application.Interfaces.Git;
using GitCosmos.Application.Validators.Profile;
using GitCosmos.Domain.Entities;
using GitCosmos.Domain.Interfaces.Repositories;
namespace GitCosmos.Application.UseCases.Profiles;

public class GitProfileUseCase(IGitProfileRepository profiles, IRepositoryCatalogRepository catalog, IWorkspaceRepository workspaces, IRepositoryLinkRepository links, IGitGlobalIdentity global)
{
    private static GitProfileResponse Response(GitProfile p) => new(p.Id, p.Name, p.AuthorName, p.AuthorEmail, p.Authentication, p.Host, p.Username, p.SshKeyPath, p.Revision);
    public async Task<CustomResponse<IReadOnlyList<GitProfileResponse>>> GetAllAsync(CancellationToken ct) => CustomResponse<IReadOnlyList<GitProfileResponse>>.Ok((await profiles.GetAllAsync(ct)).Select(Response).ToArray());
    public async Task<CustomResponse<GitProfileResponse>> SaveAsync(SaveGitProfileRequest request, CancellationToken ct)
    {
        if (!new SaveGitProfileValidator().Validate(request).IsValid) throw Invalid();
        var profile = request.Id == 0 ? new GitProfile() : await profiles.FindAsync(request.Id, ct) ?? throw Missing();
        if (request.Id > 0 && request.Revision != profile.Revision) throw new ConflictAppException(LocalizedText.Get("profile.stale"));
        var key = request.Name.Trim().ToUpperInvariant(); if ((await profiles.GetAllAsync(ct)).Any(x => x.Id != request.Id && x.NameKey == key)) throw new ConflictAppException(LocalizedText.Get("profile.duplicate"));
        if (request.Authentication == "ssh")
        {
            var file = new FileInfo(request.SshKeyPath); if (!file.Exists || file.LinkTarget != null || file.Attributes.HasFlag(FileAttributes.ReparsePoint)) throw Invalid();
        }
        profile.Name = request.Name.Trim(); profile.NameKey = key; profile.AuthorName = request.AuthorName.Trim(); profile.AuthorEmail = request.AuthorEmail.Trim(); profile.Authentication = request.Authentication;
        profile.Host = request.Authentication == "system" ? "" : request.Host.Trim().ToLowerInvariant(); profile.Username = request.Authentication == "https" ? request.Username.Trim() : ""; profile.SshKeyPath = request.Authentication == "ssh" ? Path.GetFullPath(request.SshKeyPath) : "";
        profile.Revision = Guid.NewGuid().ToString("N"); profile.RefreshUpdatedAt(); return CustomResponse<GitProfileResponse>.Ok(Response(await profiles.SaveAsync(profile, ct)));
    }
    public async Task<CustomResponse<int>> DeleteAsync(int id, string revision, CancellationToken ct)
    {
        var profile = await profiles.FindAsync(id, ct) ?? throw Missing(); if (revision != profile.Revision) throw new ConflictAppException(LocalizedText.Get("profile.stale")); await profiles.DeleteAsync(profile, ct); return CustomResponse<int>.Ok(id);
    }
    private async Task ValidateScope(GitProfileScopeRequest request, CancellationToken ct)
    {
        if (request.RepositoryId < 0 || request.WorkspaceId < 0) throw Invalid();
        if (request.RepositoryId > 0 && await catalog.FindAsync(request.RepositoryId, ct) == null) throw new NotFoundAppException(LocalizedText.Get("repository.link_not_found"));
        if (request.WorkspaceId > 0)
        {
            if (!await workspaces.ExistsAsync(request.WorkspaceId, ct)) throw new NotFoundAppException(LocalizedText.Get("workspace.not_found"));
            if (request.RepositoryId > 0 && !(await links.GetAllAsync(request.WorkspaceId, ct)).Any(x => x.Id == request.RepositoryId)) throw new NotFoundAppException(LocalizedText.Get("repository.link_not_found"));
        }
    }
    public async Task<CustomResponse<bool>> BindAsync(BindGitProfileRequest request, CancellationToken ct)
    {
        await ValidateScope(new(request.RepositoryId, request.WorkspaceId), ct);
        if ((request.RepositoryId == 0) == (request.WorkspaceId == 0) || request.Mode is not ("inherit" or "machine" or "profile") || request.Mode == "profile" && (request.ProfileId is null || await profiles.FindAsync(request.ProfileId.Value, ct) == null) || request.Mode != "profile" && request.ProfileId != null) throw Invalid();
        await profiles.SetBindingAsync(new() { WorkspaceId = request.WorkspaceId == 0 ? null : request.WorkspaceId, GitRepositoryId = request.RepositoryId == 0 ? null : request.RepositoryId, Mode = request.Mode, GitProfileId = request.ProfileId }, ct); return CustomResponse<bool>.Ok(true);
    }
    public async Task<GitExecutionProfile> ResolveAsync(GitProfileScopeRequest request, int? alternative, CancellationToken ct)
    {
        if (alternative < 0) throw Invalid();
        await ValidateScope(request, ct); GitProfileBinding? binding = null;
        if (request.WorkspaceId > 0) { binding = await profiles.GetBindingAsync(0, request.WorkspaceId, ct); }
        if (binding == null && request.RepositoryId > 0) { binding = await profiles.GetBindingAsync(request.RepositoryId, 0, ct); }
        var id = alternative.HasValue ? alternative > 0 ? alternative : null : binding?.GitProfileId;
        var profile = id.HasValue ? await profiles.FindAsync(id.Value, ct) ?? throw Missing() : null;
        var forceGlobal = profile == null && (binding != null || alternative.HasValue);
        var identity = profile == null && forceGlobal ? await global.ReadAsync(ct) : ("", "");
        var urls = profile?.Authentication == "https" && request.RepositoryId > 0 ? await global.ReadRemoteUrlsAsync((await catalog.FindAsync(request.RepositoryId, ct))!.LocalPath, ct) : Array.Empty<string>();
        var fingerprint = binding == null && profile == null && !alternative.HasValue ? "" : Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(new { request, alternative, Binding = binding?.Revision, Profile = profile?.Revision, identity, urls }))));
        return new(profile?.Id, profile?.Name ?? "machine", profile?.AuthorName ?? identity.Item1, profile?.AuthorEmail ?? identity.Item2, profile?.Authentication ?? "system", profile?.Host ?? "", profile?.Username ?? "", profile?.SshKeyPath ?? "", fingerprint, forceGlobal, urls);
    }
    public async Task<CustomResponse<EffectiveGitProfileResponse>> GetEffectiveAsync(GitProfileScopeRequest request, CancellationToken ct)
    {
        var value = await ResolveAsync(request, null, ct); var binding = request.WorkspaceId > 0 ? await profiles.GetBindingAsync(0, request.WorkspaceId, ct) : null;
        var source = binding != null ? "workspace" : request.RepositoryId > 0 && await profiles.GetBindingAsync(request.RepositoryId, 0, ct) != null ? "repository" : "machine";
        return CustomResponse<EffectiveGitProfileResponse>.Ok(new(value.Id, source, value.Name, value.AuthorName, value.AuthorEmail, binding?.Mode ?? (value.Id.HasValue ? "profile" : "machine"), value.Fingerprint));
    }
    private static ValidationAppException Invalid() => new(LocalizedText.Get("profile.invalid")); private static NotFoundAppException Missing() => new(LocalizedText.Get("profile.not_found"));
}
