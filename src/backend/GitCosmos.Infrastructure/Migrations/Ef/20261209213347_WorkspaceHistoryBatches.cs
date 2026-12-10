using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GitCosmos.Infrastructure.Migrations.Ef
{
    /// <inheritdoc />
    public partial class WorkspaceHistoryBatches : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "batch_commit_members",
                columns: table => new
                {
                    RepositoryId = table.Column<int>(type: "INTEGER", nullable: false),
                    Sha = table.Column<string>(type: "TEXT", nullable: false),
                    BatchCommitId = table.Column<Guid>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_batch_commit_members", x => new { x.RepositoryId, x.Sha });
                });

            migrationBuilder.CreateTable(
                name: "workspace_history_checkpoints",
                columns: table => new
                {
                    WorkspaceId = table.Column<int>(type: "INTEGER", nullable: false),
                    RepositoryId = table.Column<int>(type: "INTEGER", nullable: false),
                    Tips = table.Column<string>(type: "TEXT", nullable: false),
                    LastCommitSha = table.Column<string>(type: "TEXT", nullable: false),
                    Membership = table.Column<string>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_workspace_history_checkpoints", x => new { x.WorkspaceId, x.RepositoryId });
                    table.ForeignKey(
                        name: "FK_workspace_history_checkpoints_workspace_repositories_WorkspaceId_RepositoryId",
                        columns: x => new { x.WorkspaceId, x.RepositoryId },
                        principalTable: "workspace_repositories",
                        principalColumns: new[] { "workspace_id", "git_repository_id" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "workspace_history_commits",
                columns: table => new
                {
                    WorkspaceId = table.Column<int>(type: "INTEGER", nullable: false),
                    RepositoryId = table.Column<int>(type: "INTEGER", nullable: false),
                    Sha = table.Column<string>(type: "TEXT", nullable: false),
                    Timestamp = table.Column<long>(type: "INTEGER", nullable: false),
                    Metadata = table.Column<string>(type: "TEXT", nullable: false),
                    BatchCommitId = table.Column<Guid>(type: "TEXT", nullable: true),
                    Inferred = table.Column<bool>(type: "INTEGER", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_workspace_history_commits", x => new { x.WorkspaceId, x.RepositoryId, x.Sha });
                    table.ForeignKey(
                        name: "FK_workspace_history_commits_workspace_repositories_WorkspaceId_RepositoryId",
                        columns: x => new { x.WorkspaceId, x.RepositoryId },
                        principalTable: "workspace_repositories",
                        principalColumns: new[] { "workspace_id", "git_repository_id" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "workspace_history_preferences",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    Minutes = table.Column<int>(type: "INTEGER", nullable: false),
                    SimilarityPercent = table.Column<int>(type: "INTEGER", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_workspace_history_preferences", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_batch_commit_members_BatchCommitId",
                table: "batch_commit_members",
                column: "BatchCommitId");

            migrationBuilder.CreateIndex(
                name: "IX_workspace_history_commits_WorkspaceId_BatchCommitId",
                table: "workspace_history_commits",
                columns: new[] { "WorkspaceId", "BatchCommitId" });

            migrationBuilder.CreateIndex(
                name: "IX_workspace_history_commits_WorkspaceId_Timestamp",
                table: "workspace_history_commits",
                columns: new[] { "WorkspaceId", "Timestamp" });

            migrationBuilder.CreateIndex(
                name: "IX_workspace_history_commits_WorkspaceId_Sha",
                table: "workspace_history_commits",
                columns: new[] { "WorkspaceId", "Sha" });

            // Preserve provenance for confirmed commits recorded before this index existed.
            migrationBuilder.Sql("""
                INSERT OR IGNORE INTO batch_commit_members (RepositoryId, Sha, BatchCommitId)
                SELECT json_extract(item.value, '$.RepositoryId'), json_extract(item.value, '$.ResultSha'), history.Id
                FROM operation_history AS history,
                     json_each(CASE WHEN json_valid(history.Snapshot) THEN history.Snapshot ELSE '{"Items":[]}' END, '$.Items') AS item
                WHERE json_extract(item.value, '$.Operation') = 'commit'
                  AND json_extract(item.value, '$.State') = 'success'
                  AND length(json_extract(item.value, '$.ResultSha')) IN (40, 64)
                  AND json_extract(item.value, '$.ResultSha') NOT GLOB '*[^0-9a-fA-F]*'
                ORDER BY history.CreatedAt;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "batch_commit_members");

            migrationBuilder.DropTable(
                name: "workspace_history_checkpoints");

            migrationBuilder.DropTable(
                name: "workspace_history_commits");

            migrationBuilder.DropTable(
                name: "workspace_history_preferences");
        }
    }
}
