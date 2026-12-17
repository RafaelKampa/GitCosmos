using GitCosmos.Infrastructure.Git;
namespace GitCosmos.Application.Tests;

public class GitPermissionFailureTests
{
    [Theory]
    [InlineData("fatal: .git/index: index file open failed: Permission denied")]
    [InlineData("error: unable to create file src/file.txt: Permission denied")]
    [InlineData("fatal: cannot create directory at 'src': Permission denied")]
    [InlineData("Permission denied")]
    public void LocalFileAccessFailuresDoNotRequestDifferentCredentials(string diagnostic)
    {
        var error=GitFailure.From(new(128,"",false){Error=diagnostic});
        Assert.Equal("git_operation_failed",error.ErrorCode);
        Assert.Equal(diagnostic,error.Message);
        Assert.NotEqual(403,error.StatusCode);
    }

    [Theory]
    [InlineData("git@example.com: Permission denied (publickey).")]
    [InlineData("Permission denied, please try again.")]
    [InlineData("git@example.com: Permission denied.")]
    [InlineData("fatal: git@example.com: Permission denied")]
    [InlineData("fatal: Authentication failed for 'https://example.com/repo'")]
    [InlineData("remote: Permission to org/repo denied to user.")]
    [InlineData("fatal: could not read Username: terminal prompts disabled")]
    [InlineData("fatal: requested URL returned error: 403")]
    [InlineData("fatal: requested URL returned error: 401")]
    [InlineData("remote: Write access to repository not granted.")]
    public void ProviderAuthenticationFailuresStillRequestCredentials(string diagnostic)
    {
        var error=GitFailure.From(new(128,"",false){Error=diagnostic});
        Assert.Equal("git_authentication",error.ErrorCode);
        Assert.Equal(403,error.StatusCode);
    }
}
