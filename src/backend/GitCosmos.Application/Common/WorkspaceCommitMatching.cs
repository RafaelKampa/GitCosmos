using System.Text.RegularExpressions;
using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Application.Common;

public static partial class WorkspaceCommitMatching
{
    public const int WindowSeconds = 300;
    public const double MinimumSimilarity = .8;
    [GeneratedRegex(@"\s+")]
    private static partial Regex Whitespace();
    private static string Normalize(string value) => Whitespace().Replace(value.Trim().ToLowerInvariant(), " ");
    public static bool SameAuthor(GitCommit left, GitCommit right)
    {
        var email = left.Email.Trim();
        return email.Length > 0 && string.Equals(email, right.Email.Trim(), StringComparison.OrdinalIgnoreCase);
    }
    public static double Similarity(string left, string right)
    {
        left = Normalize(left); right = Normalize(right);
        if (left.Length == 0 || right.Length == 0) return 0;
        if (left == right) return 1;
        if (left.Length < 3 || right.Length < 3) return 0;
        // Multiset Dice on character trigrams: linear in message length, including repeated text.
        var counts = new Dictionary<string, int>(StringComparer.Ordinal);
        for (var i = 0; i < left.Length - 2; i++)
        { var gram = left.Substring(i, 3); counts[gram] = counts.GetValueOrDefault(gram) + 1; }
        var common = 0;
        for (var i = 0; i < right.Length - 2; i++)
        {
            var gram = right.Substring(i, 3);
            if (counts.GetValueOrDefault(gram) > 0) { common++; counts[gram]--; }
        }
        return 2d * common / (left.Length + right.Length - 4);
    }
}
