using BG3Sidecar;

NativeBootstrap.Initialize();

while (true)
{
    var line = Console.ReadLine();
    if (line == null) break;

    Console.WriteLine(SidecarCommandDispatcher.DispatchLine(line));
    Console.Out.Flush();
}
