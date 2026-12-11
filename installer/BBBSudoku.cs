// BBBSudoku installer + launcher. One self-contained exe (C# 5 / .NET Framework 4.x, built into Windows 10/11).
//   Run from anywhere  -> per-user install (no admin): %LOCALAPPDATA%\Programs\BBBSudoku, Start menu + desktop shortcuts.
//   Run installed copy -> serves the embedded game on 127.0.0.1 and opens it in a standalone app window
//                         (Edge/Chrome --app with its own profile; default browser only if neither exists); tray icon to quit.
//   --uninstall [/S]   -> removes shortcuts, the Apps & features entry and the install folder.
//   /S                 -> silent install.   --serve -> headless server only (used by CI smoke tests).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

static class Program
{
    const string AppName = "BBBSudoku";
    const string DisplayName = "Beaver Bing Bing Bing Sudoku";
    const string Publisher = "SONG Labs";
    // Fixed port: browser settings and offline cache are tied to the origin, so it must not change between launches.
    const int Port = 41740;
    const string QuitEventName = "Local\\BBBSudoku-Quit";
    const string PlayMutexName = "Local\\BBBSudoku-Play";
    const string UninstallKey = "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\BBBSudoku";

    static readonly Dictionary<string, string> Mime = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        { ".html", "text/html; charset=utf-8" }, { ".js", "text/javascript; charset=utf-8" },
        { ".css", "text/css; charset=utf-8" }, { ".svg", "image/svg+xml" }, { ".png", "image/png" },
        { ".webmanifest", "application/manifest+json" }
    };

    static string Version { get { return Assembly.GetExecutingAssembly().GetName().Version.ToString(3); } }
    static string InstallDir { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", AppName); } }
    static string InstalledExe { get { return Path.Combine(InstallDir, AppName + ".exe"); } }
    static string GameUrl { get { return "http://127.0.0.1:" + Port + "/"; } }
    static string StartMenuLink { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), AppName + ".lnk"); } }
    static string DesktopLink { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), AppName + ".lnk"); } }

    [STAThread]
    static int Main(string[] argv)
    {
        var args = new List<string>(argv);
        bool silent = args.Contains("/S") || args.Contains("--silent");
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try
        {
            if (args.Contains("--uninstall")) return Uninstall(silent);
            if (args.Contains("--serve")) { StartServer(); Thread.Sleep(Timeout.Infinite); return 0; }
            string self = Path.GetFullPath(Application.ExecutablePath);
            if (args.Contains("--play") || string.Equals(self, Path.GetFullPath(InstalledExe), StringComparison.OrdinalIgnoreCase)) return Play();
            return Install(silent);
        }
        catch (Exception ex)
        {
            if (!silent) MessageBox.Show(ex.Message, DisplayName, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }

    // ---------- Play: local web server + browser + tray ----------

    static int Play()
    {
        bool first;
        using (var mutex = new Mutex(true, PlayMutexName, out first))
        {
            if (!first) { OpenBrowser(); return 0; }
            try { StartServer(); }
            catch (SocketException)
            {
                MessageBox.Show("BBBSudoku needs local port " + Port + ", but another program is using it.\nClose that program and try again.",
                    DisplayName, MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return 1;
            }
            OpenBrowser();
            using (var quit = new EventWaitHandle(false, EventResetMode.ManualReset, QuitEventName))
            using (var tray = new NotifyIcon())
            {
                tray.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                tray.Text = "BBBSudoku is running";
                var menu = new ContextMenuStrip();
                menu.Items.Add("Play BBBSudoku", null, delegate { OpenBrowser(); });
                menu.Items.Add("Quit BBBSudoku", null, delegate { Application.Exit(); });
                tray.ContextMenuStrip = menu;
                tray.DoubleClick += delegate { OpenBrowser(); };
                tray.Visible = true;
                tray.ShowBalloonTip(4000, "BBBSudoku is ready, bing bing bing!", "Game window opened. Right-click this beaver to quit.", ToolTipIcon.Info);
                // Lets a re-install or uninstall ask this instance to exit so the exe can be replaced.
                var poll = new System.Windows.Forms.Timer { Interval = 500 };
                poll.Tick += delegate { if (quit.WaitOne(0)) Application.Exit(); };
                poll.Start();
                Application.Run();
                tray.Visible = false;
            }
            mutex.ReleaseMutex();
        }
        return 0;
    }

    // Opens the game as a standalone app window (no tabs or address bar), never as a normal browser tab.
    // A dedicated profile keeps the window, its saves and offline cache separate from the user's everyday browsing.
    static void OpenBrowser()
    {
        string browser = FindAppBrowser();
        if (browser == null)
        {
            Process.Start(new ProcessStartInfo(GameUrl) { UseShellExecute = true });
            return;
        }
        string profile = Path.Combine(InstallDir, "profile");
        string args = "--app=" + GameUrl + " --user-data-dir=\"" + profile + "\" --window-size=1180,820 --no-first-run --no-default-browser-check";
        Process.Start(new ProcessStartInfo(browser, args) { UseShellExecute = false });
    }

    static string FindAppBrowser()
    {
        foreach (string exe in new[] { "msedge.exe", "chrome.exe" })
        {
            foreach (var hive in new[] { Registry.CurrentUser, Registry.LocalMachine })
            {
                using (var key = hive.OpenSubKey("Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\" + exe))
                {
                    string path = key == null ? null : key.GetValue("") as string;
                    if (!string.IsNullOrEmpty(path) && File.Exists(path.Trim('"'))) return path.Trim('"');
                }
            }
        }
        foreach (var root in new[] { Environment.SpecialFolder.ProgramFilesX86, Environment.SpecialFolder.ProgramFiles, Environment.SpecialFolder.LocalApplicationData })
        {
            foreach (string rel in new[] { "Microsoft\\Edge\\Application\\msedge.exe", "Google\\Chrome\\Application\\chrome.exe" })
            {
                string path = Path.Combine(Environment.GetFolderPath(root), rel);
                if (File.Exists(path)) return path;
            }
        }
        return null;
    }

    static Dictionary<string, byte[]> LoadAssets()
    {
        var assets = new Dictionary<string, byte[]>(StringComparer.Ordinal);
        var asm = Assembly.GetExecutingAssembly();
        foreach (string name in asm.GetManifestResourceNames())
        {
            if (!name.StartsWith("web/")) continue;
            using (var stream = asm.GetManifestResourceStream(name))
            using (var memory = new MemoryStream()) { stream.CopyTo(memory); assets["/" + name.Substring(4)] = memory.ToArray(); }
        }
        if (!assets.ContainsKey("/index.html")) throw new InvalidOperationException("This BBBSudoku build is missing its game files.");
        return assets;
    }

    // Minimal loopback-only HTTP/1.1 server: no admin URL reservation, no firewall prompt, serves embedded files only.
    static void StartServer()
    {
        var assets = LoadAssets();
        var listener = new TcpListener(IPAddress.Loopback, Port);
        listener.Start();
        var thread = new Thread(delegate ()
        {
            while (true)
            {
                TcpClient client;
                try { client = listener.AcceptTcpClient(); } catch { return; }
                ThreadPool.QueueUserWorkItem(delegate { Handle(client, assets); });
            }
        });
        thread.IsBackground = true;
        thread.Start();
    }

    static void Handle(TcpClient client, Dictionary<string, byte[]> assets)
    {
        using (client)
        {
            try
            {
                client.ReceiveTimeout = 5000;
                var stream = client.GetStream();
                string requestLine = ReadHeaders(stream);
                if (requestLine == null) return;
                string[] parts = requestLine.Split(' ');
                if (parts.Length < 2) { Respond(stream, 400, "Bad Request", "text/plain", Encoding.ASCII.GetBytes("Bad request"), false); return; }
                string method = parts[0];
                if (method != "GET" && method != "HEAD") { Respond(stream, 405, "Method Not Allowed", "text/plain", Encoding.ASCII.GetBytes("Method not allowed"), false); return; }
                string path = parts[1];
                int cut = path.IndexOfAny(new[] { '?', '#' });
                if (cut >= 0) path = path.Substring(0, cut);
                path = Uri.UnescapeDataString(path);
                if (path == "/") path = "/index.html";
                byte[] body;
                if (!assets.TryGetValue(path, out body)) { Respond(stream, 404, "Not Found", "text/plain", Encoding.ASCII.GetBytes("Not found"), method == "HEAD"); return; }
                string type;
                if (!Mime.TryGetValue(Path.GetExtension(path), out type)) type = "application/octet-stream";
                Respond(stream, 200, "OK", type, body, method == "HEAD");
            }
            catch (IOException) { }
            catch (SocketException) { }
            catch (ObjectDisposedException) { }
        }
    }

    static string ReadHeaders(NetworkStream stream)
    {
        var buffer = new List<byte>();
        int b;
        while ((b = stream.ReadByte()) != -1)
        {
            buffer.Add((byte)b);
            int n = buffer.Count;
            if (n >= 4 && buffer[n - 4] == '\r' && buffer[n - 3] == '\n' && buffer[n - 2] == '\r' && buffer[n - 1] == '\n') break;
            if (n > 16384) return null;
        }
        if (buffer.Count == 0) return null;
        string text = Encoding.ASCII.GetString(buffer.ToArray());
        int end = text.IndexOf("\r\n", StringComparison.Ordinal);
        return end < 0 ? text : text.Substring(0, end);
    }

    static void Respond(NetworkStream stream, int code, string reason, string type, byte[] body, bool headOnly)
    {
        string head = "HTTP/1.1 " + code + " " + reason + "\r\n" +
            "Content-Type: " + type + "\r\n" +
            "Content-Length: " + body.Length + "\r\n" +
            "Cache-Control: no-cache\r\n" +
            "X-Content-Type-Options: nosniff\r\n" +
            "Connection: close\r\n\r\n";
        byte[] headBytes = Encoding.ASCII.GetBytes(head);
        stream.Write(headBytes, 0, headBytes.Length);
        if (!headOnly) stream.Write(body, 0, body.Length);
        stream.Flush();
    }

    // ---------- Install ----------

    static int Install(bool silent)
    {
        bool desktop = true, launch = !silent;
        if (!silent)
        {
            using (var form = new InstallForm(Version, InstallDir))
            {
                if (form.ShowDialog() != DialogResult.OK) return 2;
                desktop = form.DesktopShortcut;
                launch = form.LaunchAfter;
            }
        }
        StopRunningCopy();
        Directory.CreateDirectory(InstallDir);
        CopyWithRetry(Application.ExecutablePath, InstalledExe);

        CreateShortcut(StartMenuLink, InstalledExe, "", "Play Beaver Bing Bing Bing Sudoku");
        if (desktop) CreateShortcut(DesktopLink, InstalledExe, "", "Play Beaver Bing Bing Bing Sudoku");
        else if (File.Exists(DesktopLink)) File.Delete(DesktopLink);

        using (var key = Registry.CurrentUser.CreateSubKey(UninstallKey))
        {
            key.SetValue("DisplayName", DisplayName);
            key.SetValue("DisplayVersion", Version);
            key.SetValue("Publisher", Publisher);
            key.SetValue("DisplayIcon", InstalledExe);
            key.SetValue("InstallLocation", InstallDir);
            key.SetValue("UninstallString", "\"" + InstalledExe + "\" --uninstall");
            key.SetValue("QuietUninstallString", "\"" + InstalledExe + "\" --uninstall /S");
            key.SetValue("URLInfoAbout", "https://github.com/fullstackjefsong/b4sudoku");
            key.SetValue("NoModify", 1, RegistryValueKind.DWord);
            key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
            key.SetValue("EstimatedSize", (int)Math.Max(1, new FileInfo(InstalledExe).Length / 1024), RegistryValueKind.DWord);
        }

        if (!silent)
            MessageBox.Show("BBBSudoku " + Version + " is installed!\n\nFind it in the Start menu" + (desktop ? " or on your desktop" : "") +
                ".\nUninstall anytime from Settings > Apps.", DisplayName, MessageBoxButtons.OK, MessageBoxIcon.Information);
        if (launch) Process.Start(InstalledExe);
        return 0;
    }

    static void StopRunningCopy()
    {
        EventWaitHandle quit;
        if (!EventWaitHandle.TryOpenExisting(QuitEventName, out quit)) return;
        using (quit) quit.Set();
        for (int i = 0; i < 50; i++)
        {
            Mutex running;
            if (!Mutex.TryOpenExisting(PlayMutexName, out running)) break;
            running.Dispose();
            Thread.Sleep(100);
        }
        Thread.Sleep(300);
    }

    static void CopyWithRetry(string from, string to)
    {
        if (string.Equals(Path.GetFullPath(from), Path.GetFullPath(to), StringComparison.OrdinalIgnoreCase)) return;
        for (int attempt = 0; ; attempt++)
        {
            try { File.Copy(from, to, true); return; }
            catch (IOException) { if (attempt >= 20) throw new IOException("BBBSudoku is still running. Quit it from the tray icon and run the installer again."); Thread.Sleep(250); }
        }
    }

    static void CreateShortcut(string linkPath, string target, string arguments, string description)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(linkPath));
        Type shellType = Type.GetTypeFromProgID("WScript.Shell");
        object shell = Activator.CreateInstance(shellType);
        object link = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { linkPath });
        Type linkType = link.GetType();
        linkType.InvokeMember("TargetPath", BindingFlags.SetProperty, null, link, new object[] { target });
        linkType.InvokeMember("Arguments", BindingFlags.SetProperty, null, link, new object[] { arguments });
        linkType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, link, new object[] { Path.GetDirectoryName(target) });
        linkType.InvokeMember("Description", BindingFlags.SetProperty, null, link, new object[] { description });
        linkType.InvokeMember("IconLocation", BindingFlags.SetProperty, null, link, new object[] { target + ",0" });
        linkType.InvokeMember("Save", BindingFlags.InvokeMethod, null, link, null);
    }

    // The app window's browser processes lock files in the private profile, which would block deleting the install folder.
    static void CloseAppWindows()
    {
        string profile = Path.Combine(InstallDir, "profile").Replace("'", "''");
        string script = "Get-CimInstance Win32_Process -Filter \\\"Name='msedge.exe' or Name='chrome.exe'\\\" | " +
            "Where-Object { $_.CommandLine -like '*" + profile + "*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }";
        try
        {
            using (var p = Process.Start(new ProcessStartInfo("powershell.exe", "-NoProfile -NonInteractive -Command \"" + script + "\"")
                { CreateNoWindow = true, UseShellExecute = false, WindowStyle = ProcessWindowStyle.Hidden }))
                p.WaitForExit(15000);
            Thread.Sleep(500);
        }
        catch (Exception) { }
    }

    // ---------- Uninstall ----------

    static int Uninstall(bool silent)
    {
        if (!silent && MessageBox.Show("Uninstall BBBSudoku? The beavers will miss you.", DisplayName,
                MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return 2;
        StopRunningCopy();
        CloseAppWindows();
        foreach (string link in new[] { StartMenuLink, DesktopLink })
            if (File.Exists(link)) File.Delete(link);
        Registry.CurrentUser.DeleteSubKeyTree(UninstallKey, false);

        string self = Path.GetFullPath(Application.ExecutablePath);
        bool runningFromInstall = self.StartsWith(Path.GetFullPath(InstallDir) + "\\", StringComparison.OrdinalIgnoreCase);
        if (runningFromInstall)
        {
            // A running exe cannot delete itself; let a short-lived hidden cmd remove the folder after we exit.
            Process.Start(new ProcessStartInfo("cmd.exe", "/c ping 127.0.0.1 -n 3 > nul & rmdir /s /q \"" + InstallDir + "\"")
            { CreateNoWindow = true, UseShellExecute = false, WindowStyle = ProcessWindowStyle.Hidden });
        }
        else if (Directory.Exists(InstallDir)) Directory.Delete(InstallDir, true);

        if (!silent) MessageBox.Show("BBBSudoku has been uninstalled. Bye bye from the beavers!", DisplayName, MessageBoxButtons.OK, MessageBoxIcon.Information);
        return 0;
    }
}

sealed class InstallForm : Form
{
    readonly CheckBox desktop = new CheckBox { Text = "Create a desktop shortcut", Checked = true, AutoSize = true };
    readonly CheckBox launch = new CheckBox { Text = "Play BBBSudoku when setup finishes", Checked = true, AutoSize = true };
    public bool DesktopShortcut { get { return desktop.Checked; } }
    public bool LaunchAfter { get { return launch.Checked; } }

    public InstallForm(string version, string installDir)
    {
        Text = "BBBSudoku Setup";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false; MinimizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleMode = AutoScaleMode.Font;
        Font = new Font("Segoe UI", 9f);
        ClientSize = new Size(470, 300);
        BackColor = Color.FromArgb(255, 246, 236);

        var banner = new Panel { Dock = DockStyle.Top, Height = 74, BackColor = Color.FromArgb(244, 167, 185) };
        var logo = new PictureBox { Image = Icon.ToBitmap(), SizeMode = PictureBoxSizeMode.Zoom, Bounds = new Rectangle(14, 13, 48, 48), BackColor = Color.Transparent };
        var title = new Label { Text = "BBBSudoku", ForeColor = Color.FromArgb(110, 70, 45), Font = new Font("Segoe UI Black", 20f), AutoSize = true, Location = new Point(72, 8), BackColor = Color.Transparent };
        var tagline = new Label { Text = "Beaver Bing Bing Bing Sudoku  \u00B7  v" + version, ForeColor = Color.FromArgb(110, 70, 45), AutoSize = true, Location = new Point(76, 48), BackColor = Color.Transparent };
        banner.Controls.AddRange(new Control[] { logo, title, tagline });

        var info = new Label
        {
            Text = "Cute chonky beavers. Number puzzles. Totally offline.\n\n" +
                   "BBBSudoku will be installed for your Windows account only (no admin needed) in:\n" + installDir +
                   "\n\nIt plays in your web browser. A beaver icon in the tray lets you quit.",
            Location = new Point(18, 88), Size = new Size(434, 110)
        };
        desktop.Location = new Point(20, 204);
        launch.Location = new Point(20, 228);
        var install = new Button { Text = "Install", DialogResult = DialogResult.OK, Size = new Size(96, 30), Location = new Point(248, 258) };
        var cancel = new Button { Text = "Cancel", DialogResult = DialogResult.Cancel, Size = new Size(96, 30), Location = new Point(356, 258) };
        AcceptButton = install; CancelButton = cancel;
        Controls.AddRange(new Control[] { banner, info, desktop, launch, install, cancel });
    }
}
