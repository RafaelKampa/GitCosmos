using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GitCosmos.Infrastructure.Migrations.Ef
{
    /// <inheritdoc />
    public partial class GitProfiles : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "git_profiles",
                columns: table => new
                {
                    id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    name = table.Column<string>(type: "TEXT", maxLength: 100, nullable: false),
                    name_key = table.Column<string>(type: "TEXT", maxLength: 100, nullable: false),
                    author_name = table.Column<string>(type: "TEXT", nullable: false),
                    author_email = table.Column<string>(type: "TEXT", nullable: false),
                    authentication = table.Column<string>(type: "TEXT", nullable: false),
                    host = table.Column<string>(type: "TEXT", nullable: false),
                    username = table.Column<string>(type: "TEXT", nullable: false),
                    ssh_key_path = table.Column<string>(type: "TEXT", nullable: false),
                    revision = table.Column<string>(type: "TEXT", nullable: false),
                    created_at = table.Column<DateTime>(type: "TEXT", nullable: false),
                    updated_at = table.Column<DateTime>(type: "TEXT", nullable: true),
                    deleted_at = table.Column<DateTime>(type: "TEXT", nullable: true),
                    active = table.Column<bool>(type: "INTEGER", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_git_profiles", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "git_profile_bindings",
                columns: table => new
                {
                    id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    workspace_id = table.Column<int>(type: "INTEGER", nullable: true),
                    git_repository_id = table.Column<int>(type: "INTEGER", nullable: true),
                    git_profile_id = table.Column<int>(type: "INTEGER", nullable: true),
                    mode = table.Column<string>(type: "TEXT", nullable: false),
                    revision = table.Column<string>(type: "TEXT", nullable: false),
                    created_at = table.Column<DateTime>(type: "TEXT", nullable: false),
                    updated_at = table.Column<DateTime>(type: "TEXT", nullable: true),
                    deleted_at = table.Column<DateTime>(type: "TEXT", nullable: true),
                    active = table.Column<bool>(type: "INTEGER", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_git_profile_bindings", x => x.id);
                    table.CheckConstraint("CK_profile_scope", "(workspace_id IS NULL) != (git_repository_id IS NULL)");
                    table.ForeignKey(
                        name: "FK_git_profile_bindings_git_profiles_git_profile_id",
                        column: x => x.git_profile_id,
                        principalTable: "git_profiles",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_git_profile_bindings_git_repositories_git_repository_id",
                        column: x => x.git_repository_id,
                        principalTable: "git_repositories",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_git_profile_bindings_workspaces_workspace_id",
                        column: x => x.workspace_id,
                        principalTable: "workspaces",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_git_profile_bindings_git_repository_id",
                table: "git_profile_bindings",
                column: "git_repository_id",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_git_profile_bindings_git_profile_id",
                table: "git_profile_bindings",
                column: "git_profile_id");

            migrationBuilder.CreateIndex(
                name: "IX_git_profile_bindings_workspace_id",
                table: "git_profile_bindings",
                column: "workspace_id",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_git_profiles_name_key",
                table: "git_profiles",
                column: "name_key",
                unique: true,
                filter: "active = 1");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "git_profile_bindings");

            migrationBuilder.DropTable(
                name: "git_profiles");
        }
    }
}
