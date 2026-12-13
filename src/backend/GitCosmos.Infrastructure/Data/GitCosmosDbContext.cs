using GitCosmos.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace GitCosmos.Infrastructure.Data;

public class GitCosmosDbContext(DbContextOptions<GitCosmosDbContext> options) : DbContext(options)
{
    public DbSet<DesktopPreferences> DesktopPreferences => Set<DesktopPreferences>();
    public DbSet<OperationHistory> OperationHistory => Set<OperationHistory>();
    public DbSet<BatchCommitMember> BatchCommitMembers => Set<BatchCommitMember>();
    public DbSet<WorkspaceHistoryCheckpoint> WorkspaceHistoryCheckpoints => Set<WorkspaceHistoryCheckpoint>();
    public DbSet<WorkspaceHistoryCommit> WorkspaceHistoryCommits => Set<WorkspaceHistoryCommit>();
    public DbSet<WorkspaceHistoryPreferences> WorkspaceHistoryPreferences => Set<WorkspaceHistoryPreferences>();
    public DbSet<Workspace> Workspaces => Set<Workspace>();
    public DbSet<GitRepository> GitRepositories => Set<GitRepository>();
    public DbSet<Domain.Entities.WorkspaceRepository> WorkspaceRepositories => Set<Domain.Entities.WorkspaceRepository>();

    public DbSet<GitProfile> GitProfiles => Set<GitProfile>();
    public DbSet<GitProfileBinding> GitProfileBindings => Set<GitProfileBinding>();
    public DbSet<GitAccount> GitAccounts => Set<GitAccount>();
    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<DesktopPreferences>(entity=>{entity.ToTable("desktop_preferences");entity.HasKey(x=>x.Id);});
        modelBuilder.Entity<WorkspaceHistoryPreferences>(entity => { entity.ToTable("workspace_history_preferences"); entity.HasKey(x => x.Id); });
        modelBuilder.Entity<BatchCommitMember>(entity =>
        {
            entity.ToTable("batch_commit_members"); entity.HasKey(x => new { x.RepositoryId, x.Sha });
            entity.HasIndex(x => x.BatchCommitId);
        });
        modelBuilder.Entity<WorkspaceHistoryCheckpoint>(entity =>
        {
            entity.ToTable("workspace_history_checkpoints"); entity.HasKey(x => new { x.WorkspaceId, x.RepositoryId });
            entity.HasOne<Domain.Entities.WorkspaceRepository>().WithMany().HasForeignKey(x => new { x.WorkspaceId, x.RepositoryId }).OnDelete(DeleteBehavior.Cascade);
        });
        modelBuilder.Entity<WorkspaceHistoryCommit>(entity =>
        {
            entity.ToTable("workspace_history_commits"); entity.HasKey(x => new { x.WorkspaceId, x.RepositoryId, x.Sha });
            entity.HasIndex(x => new { x.WorkspaceId, x.Timestamp }); entity.HasIndex(x => new { x.WorkspaceId, x.BatchCommitId });
            entity.HasIndex(x => new { x.WorkspaceId, x.Sha });
            entity.HasOne<Domain.Entities.WorkspaceRepository>().WithMany().HasForeignKey(x => new { x.WorkspaceId, x.RepositoryId }).OnDelete(DeleteBehavior.Cascade);
        });
        modelBuilder.Entity<OperationHistory>(entity =>
        {
            entity.ToTable("operation_history"); entity.HasKey(x => x.Id);
            entity.Property(x => x.CreatedAt).HasConversion<long>();
            entity.Property(x => x.FinishedAt).HasConversion<long>();
            entity.HasIndex(x => x.CreatedAt);
        });
        modelBuilder.Entity<GitAccount>(entity =>
        {
            entity.ToTable("git_accounts");
            entity.Property(x => x.Name).HasColumnName("name").HasMaxLength(100);
            entity.Property(x => x.Provider).HasColumnName("provider");
            entity.Property(x => x.ServerUrl).HasColumnName("server_url");
            entity.Property(x => x.Username).HasColumnName("username");
            entity.Property(x => x.SecretKey).HasColumnName("secret_key");
            entity.Property(x => x.Revision).HasColumnName("revision").IsConcurrencyToken();
            entity.HasIndex(x => x.SecretKey).IsUnique();
        });
        modelBuilder.Entity<GitProfile>(entity =>
        {
            entity.Property(x => x.GitAccountId).HasColumnName("git_account_id");
            entity.HasOne<GitAccount>().WithMany().HasForeignKey(x => x.GitAccountId).OnDelete(DeleteBehavior.Restrict);
            entity.ToTable("git_profiles");
            entity.Property(x=>x.Name).HasColumnName("name");
            entity.Property(x=>x.NameKey).HasColumnName("name_key");
            entity.Property(x=>x.AuthorName).HasColumnName("author_name");
            entity.Property(x=>x.AuthorEmail).HasColumnName("author_email");
            entity.Property(x=>x.Authentication).HasColumnName("authentication");
            entity.Property(x=>x.Host).HasColumnName("host");
            entity.Property(x=>x.Username).HasColumnName("username");
            entity.Property(x=>x.SshKeyPath).HasColumnName("ssh_key_path");
            entity.Property(x=>x.Revision).HasColumnName("revision"); entity.Property(x=>x.Name).HasMaxLength(100); entity.Property(x=>x.NameKey).HasMaxLength(100);
            entity.Property(x=>x.Revision).IsConcurrencyToken(); entity.HasIndex(x=>x.NameKey).IsUnique().HasFilter("active = 1");
        });
        modelBuilder.Entity<GitProfileBinding>(entity =>
        {
            entity.ToTable("git_profile_bindings", table=>table.HasCheckConstraint("CK_profile_scope", "(workspace_id IS NULL) != (git_repository_id IS NULL)"));
            entity.Property(x=>x.WorkspaceId).HasColumnName("workspace_id"); entity.Property(x=>x.GitRepositoryId).HasColumnName("git_repository_id");
            entity.Property(x=>x.GitProfileId).HasColumnName("git_profile_id");
            entity.Property(x=>x.Mode).HasColumnName("mode");
            entity.Property(x=>x.Revision).HasColumnName("revision");
            entity.HasIndex(x=>x.WorkspaceId).IsUnique(); entity.HasIndex(x=>x.GitRepositoryId).IsUnique();
            entity.HasOne<Workspace>().WithMany().HasForeignKey(x=>x.WorkspaceId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne<GitRepository>().WithMany().HasForeignKey(x=>x.GitRepositoryId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne<GitProfile>().WithMany().HasForeignKey(x=>x.GitProfileId).OnDelete(DeleteBehavior.Restrict);
        });
        modelBuilder.Entity<Workspace>(entity =>
        {
            entity.ToTable("workspaces");
            entity.Property(x => x.Name).HasColumnName("name").HasMaxLength(100);
            entity.Property(x => x.NameKey).HasColumnName("name_key").HasMaxLength(100);
            entity.HasIndex(x => x.NameKey).IsUnique().HasFilter("active = 1");
        });
        modelBuilder.Entity<GitRepository>(entity =>
        {
            entity.ToTable("git_repositories");
            entity.Property(x => x.Name).HasColumnName("name");
            entity.Property(x => x.LocalPath).HasColumnName("local_path");
            entity.Property(x => x.PathKey).HasColumnName("path_key");
            entity.HasIndex(x => x.PathKey).IsUnique();
        });
        modelBuilder.Entity<Domain.Entities.WorkspaceRepository>(entity =>
        {
            entity.ToTable("workspace_repositories");
            entity.HasKey(x => new { x.WorkspaceId, x.GitRepositoryId });
            entity.Property(x => x.WorkspaceId).HasColumnName("workspace_id");
            entity.Property(x => x.GitRepositoryId).HasColumnName("git_repository_id");
            entity.Property(x => x.AddedAt).HasColumnName("added_at");
            entity.HasOne(x => x.Workspace).WithMany(x => x.Repositories).HasForeignKey(x => x.WorkspaceId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.GitRepository).WithMany(x => x.Workspaces).HasForeignKey(x => x.GitRepositoryId).OnDelete(DeleteBehavior.Restrict);
        });
    }
}
