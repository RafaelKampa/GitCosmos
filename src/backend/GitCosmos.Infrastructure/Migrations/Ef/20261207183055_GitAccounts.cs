using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GitCosmos.Infrastructure.Migrations.Ef
{
    /// <inheritdoc />
    public partial class GitAccounts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "git_account_id",
                table: "git_profiles",
                type: "INTEGER",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "git_accounts",
                columns: table => new
                {
                    id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    name = table.Column<string>(type: "TEXT", maxLength: 100, nullable: false),
                    provider = table.Column<string>(type: "TEXT", nullable: false),
                    server_url = table.Column<string>(type: "TEXT", nullable: false),
                    username = table.Column<string>(type: "TEXT", nullable: false),
                    secret_key = table.Column<string>(type: "TEXT", nullable: false),
                    revision = table.Column<string>(type: "TEXT", nullable: false),
                    created_at = table.Column<DateTime>(type: "TEXT", nullable: false),
                    updated_at = table.Column<DateTime>(type: "TEXT", nullable: true),
                    deleted_at = table.Column<DateTime>(type: "TEXT", nullable: true),
                    active = table.Column<bool>(type: "INTEGER", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_git_accounts", x => x.id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_git_profiles_git_account_id",
                table: "git_profiles",
                column: "git_account_id");

            migrationBuilder.CreateIndex(
                name: "IX_git_accounts_secret_key",
                table: "git_accounts",
                column: "secret_key",
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_git_profiles_git_accounts_git_account_id",
                table: "git_profiles",
                column: "git_account_id",
                principalTable: "git_accounts",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_git_profiles_git_accounts_git_account_id",
                table: "git_profiles");

            migrationBuilder.DropTable(
                name: "git_accounts");

            migrationBuilder.DropIndex(
                name: "IX_git_profiles_git_account_id",
                table: "git_profiles");

            migrationBuilder.DropColumn(
                name: "git_account_id",
                table: "git_profiles");
        }
    }
}
