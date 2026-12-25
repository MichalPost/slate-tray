using System.Runtime.InteropServices;

namespace BG3Sidecar;

internal static partial class NativeBootstrap
{
    public static void Initialize()
    {
        var baseDirectory = AppContext.BaseDirectory;
        var candidates = new[]
        {
            baseDirectory,
            Path.Combine(baseDirectory, "lib"),
        };

        foreach (var directory in candidates.Where(Directory.Exists))
        {
            SetDllDirectory(directory);
            TryLoad(Path.Combine(directory, "Ijwhost.dll"), required: false);
            TryLoad(Path.Combine(directory, "LZ4.dll"), required: false);
            TryLoad(Path.Combine(directory, "LZ4pn.dll"), required: false);
            TryLoad(Path.Combine(directory, "LSLibNative.dll"), required: true);
        }
    }

    private static void TryLoad(string path, bool required)
    {
        if (!File.Exists(path)) return;
        var handle = LoadLibrary(path);
        if (handle == nint.Zero && required)
        {
            var error = Marshal.GetLastWin32Error();
            throw new InvalidOperationException($"无法加载原生库 {path}，Win32 错误码 {error}");
        }
    }

    [DllImport("kernel32", EntryPoint = "SetDllDirectoryW", CharSet = CharSet.Unicode, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool SetDllDirectory(string lpPathName);

    [DllImport("kernel32", EntryPoint = "LoadLibraryW", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern nint LoadLibrary(string lpFileName);
}
