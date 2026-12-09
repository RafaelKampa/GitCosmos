using System.Runtime.InteropServices;
using System.Text;
using GitCosmos.Application.Common.Exceptions;
using GitCosmos.Application.Common.Localization;
using GitCosmos.Application.Interfaces.Git;
namespace GitCosmos.Infrastructure.Git;

public sealed class WindowsGitSecretStore : IGitSecretStore
{
    private static string Target(string key)
    {
        if (!OperatingSystem.IsWindows() || key.Length != 32 || !key.All(Uri.IsHexDigit)) throw Unavailable();
        return "GitCosmos/account/" + key;
    }
    public string? Read(string key)
    {
        if (!CredRead(Target(key), 1, 0, out var pointer))
        {
            if (Marshal.GetLastWin32Error() == 1168) return null;
            throw Unavailable();
        }
        try
        {
            var credential = Marshal.PtrToStructure<Credential>(pointer);
            return Marshal.PtrToStringUni(credential.Blob, checked((int)credential.BlobSize / 2));
        }
        finally { CredFree(pointer); }
    }
    public void Write(string key, string secret)
    {
        var target = Target(key);
        var bytes = Encoding.Unicode.GetBytes(secret);
        if (bytes.Length > 2560) throw Unavailable();
        var pointer = Marshal.AllocHGlobal(bytes.Length);
        try
        {
            Marshal.Copy(bytes, 0, pointer, bytes.Length);
            var credential = new Credential { Type = 1, TargetName = target, BlobSize = (uint)bytes.Length, Blob = pointer, Persist = 2, UserName = "GitCosmos" };
            if (!CredWrite(ref credential, 0)) throw Unavailable();
        }
        finally
        {
            Array.Clear(bytes);
            for (var i = 0; i < secret.Length * 2; i++) Marshal.WriteByte(pointer, i, 0);
            Marshal.FreeHGlobal(pointer);
        }
    }
    public void Delete(string key)
    {
        if (!CredDelete(Target(key), 1, 0) && Marshal.GetLastWin32Error() != 1168) throw Unavailable();
    }
    private static OperationFailedAppException Unavailable() => new(LocalizedText.Get("account.vault"));
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct Credential
    {
        public uint Flags; public uint Type; public string TargetName; public string? Comment;
        public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
        public uint BlobSize; public IntPtr Blob; public uint Persist; public uint AttributeCount;
        public IntPtr Attributes; public string? TargetAlias; public string UserName;
    }
    [DllImport("advapi32.dll", EntryPoint = "CredReadW", CharSet = CharSet.Unicode, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)] private static extern bool CredRead(string target, uint type, uint flags, out IntPtr credential);
    [DllImport("advapi32.dll", EntryPoint = "CredWriteW", CharSet = CharSet.Unicode, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)] private static extern bool CredWrite(ref Credential credential, uint flags);
    [DllImport("advapi32.dll", EntryPoint = "CredDeleteW", CharSet = CharSet.Unicode, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)] private static extern bool CredDelete(string target, uint type, uint flags);
    [DllImport("advapi32.dll")] private static extern void CredFree(IntPtr credential);
}
