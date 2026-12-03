// Playroom for Windows: starts the local server and keeps an icon near the clock.
//   Playroom.exe                 start (or open the running Playroom)
//   Playroom.exe --background    start without opening the browser
//   Playroom.exe --stop          stop it
//   Playroom.exe --autostart on|off
// Built by scripts/build-portable.mjs with the compiler that ships with Windows (csc.exe).
using System;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

static class Playroom
{
    const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
    static readonly string Dir = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Node = Path.Combine(Dir, "runtime", "node.exe");
    static readonly string Launcher = Path.Combine(Dir, "app", "portable", "launcher.js");
    static readonly string Updater = Path.Combine(Dir, "app", "portable", "update.js");
    static readonly bool French = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "fr";

    static string T(string fr, string en) { return French ? fr : en; }

    static Process Run(string script, string args, bool wait, bool capture)
    {
        var info = new ProcessStartInfo(Node, "\"" + script + "\" " + args)
        {
            UseShellExecute = false,
            CreateNoWindow = true,
            WorkingDirectory = Dir,
            RedirectStandardOutput = capture,
            RedirectStandardError = capture,
        };
        var process = Process.Start(info);
        if (wait) process.WaitForExit();
        return process;
    }

    static bool Autostart
    {
        get { using (var k = Registry.CurrentUser.OpenSubKey(RunKey)) return k != null && k.GetValue("Playroom") != null; }
    }

    static void SetAutostart(bool on)
    {
        using (var k = Registry.CurrentUser.CreateSubKey(RunKey))
        {
            if (on) k.SetValue("Playroom", "\"" + Application.ExecutablePath + "\" --background");
            else k.DeleteValue("Playroom", false);
        }
    }

    [STAThread]
    static int Main(string[] args)
    {
        string first = args.Length > 0 ? args[0] : "";
        // A crash in the middle of an update leaves the previous version in app.old: put it back
        string app = Path.Combine(Dir, "app"), old = Path.Combine(Dir, "app.old");
        if (!Directory.Exists(app) && Directory.Exists(old)) Directory.Move(old, app);
        if (!File.Exists(Node) || !File.Exists(Launcher))
        {
            MessageBox.Show(T("Dossier incomplet : extrayez toute l'archive avant de lancer Playroom.",
                "Incomplete folder: extract the whole archive before starting Playroom."), "Playroom");
            return 1;
        }
        if (first == "--stop") { Run(Launcher, "--stop", true, false); return 0; }
        if (first == "--autostart") { SetAutostart(args.Length > 1 && args[1] == "on"); return 0; }

        bool created;
        var mutex = new Mutex(true, @"Local\PlayroomPortableTray", out created);
        if (!created) { Run(Launcher, "", false, false); return 0; }  // second start: just open Playroom

        Run(Launcher, first == "--background" ? "--background" : "", false, false);

        var tray = new NotifyIcon { Text = "Playroom", Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath) };
        var menu = new ContextMenuStrip();
        var open = new ToolStripMenuItem(T("Ouvrir Playroom", "Open Playroom"));
        var auto = new ToolStripMenuItem(T("Démarrer avec Windows", "Start with Windows")) { CheckOnClick = true, Checked = Autostart };
        var update = new ToolStripMenuItem(T("Mettre à jour", "Update"));
        var quit = new ToolStripMenuItem(T("Quitter Playroom", "Quit Playroom"));
        menu.Items.AddRange(new ToolStripItem[] { open, auto, update, new ToolStripSeparator(), quit });
        tray.ContextMenuStrip = menu;

        open.Click += delegate { Run(Launcher, "", false, false); };
        tray.DoubleClick += delegate { Run(Launcher, "", false, false); };
        auto.Click += delegate { SetAutostart(auto.Checked); };
        update.Click += delegate
        {
            // Stop, install into the app folder (the collection is elsewhere), restart. A failure keeps the old version.
            Run(Launcher, "--stop", true, false);
            string message;
            try
            {
                var p = Run(Updater, "install", false, true);
                var errors = p.StandardError.ReadToEndAsync();  // both streams are read at once: neither can block the other
                message = p.StandardOutput.ReadToEnd() + errors.Result;
                p.WaitForExit();
            }
            catch (Exception e) { message = e.Message; }
            MessageBox.Show(message.Trim(), "Playroom");
            Run(Launcher, "", false, false);
        };
        quit.Click += delegate
        {
            Run(Launcher, "--stop", true, false);
            tray.Visible = false;
            tray.Dispose();
            Application.Exit();
        };

        tray.Visible = true;
        Application.Run();
        mutex.ReleaseMutex();
        return 0;
    }
}
