// Windows x64 host for the offline HTML release. Build with build.ps1.
using System;
using System.IO;
using System.Drawing;
using System.Windows.Forms;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;
using System.Threading.Tasks;
using System.Reflection;

[assembly: AssemblyTitle("Shift Rescue")]
[assembly: AssemblyProduct("Shift Rescue")]
[assembly: AssemblyVersion("0.1.0.0")]

internal class DesktopApp : Form {
    const string NameOnDisk = "shift-rescue";
    readonly WebView2 web = new WebView2();
    readonly bool test;
    readonly Timer limit = new Timer { Interval = 25000 };
    int status = 1;

    DesktopApp(bool selfTest) {
        Text = "Shift Rescue";
        StartPosition = FormStartPosition.CenterScreen;
        Size = new Size(1320, 900);
        MinimumSize = new Size(580, 510);
        BackColor = Color.White;
        test = selfTest;
        if (test) { Opacity = 0; ShowInTaskbar = false; }
        web.Dock = DockStyle.Fill;
        Controls.Add(web);
        limit.Tick += delegate { limit.Stop(); Close(); };
        Shown += LoadApp;
    }

    async void LoadApp(object sender, EventArgs e) {
        try {
            if (test) limit.Start();
            string folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                NameOnDisk, test ? "test-profile" : "profile");
            string file = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app.html");
            if (!File.Exists(file)) throw new FileNotFoundException("Extract the entire ZIP before opening the app.");
            var environment = await CoreWebView2Environment.CreateAsync(null, folder);
            await web.EnsureCoreWebView2Async(environment);
            var view = web.CoreWebView2;
            view.Settings.IsStatusBarEnabled = false;
            view.Settings.AreDevToolsEnabled = false;
            view.Settings.AreHostObjectsAllowed = false;
            view.Settings.IsWebMessageEnabled = false;
            view.AddWebResourceRequestedFilter("https://*", CoreWebView2WebResourceContext.All);
            view.AddWebResourceRequestedFilter("http://*", CoreWebView2WebResourceContext.All);
            view.WebResourceRequested += delegate(object source, CoreWebView2WebResourceRequestedEventArgs ev) {
                ev.Response = environment.CreateWebResourceResponse(null, 403, "Offline", "");
            };
            view.NavigationStarting += delegate(object source, CoreWebView2NavigationStartingEventArgs ev) {
                Uri target;
                if (!Uri.TryCreate(ev.Uri, UriKind.Absolute, out target) ||
                    (!ev.Uri.StartsWith("blob:", StringComparison.OrdinalIgnoreCase) &&
                     (!target.IsFile || !String.Equals(target.LocalPath, file, StringComparison.OrdinalIgnoreCase)))) {
                    ev.Cancel = true;
                }
            };
            if (test) {
                await view.AddScriptToExecuteOnDocumentCreatedAsync("window.__appErrors=0;window.addEventListener('error',function(){window.__appErrors++});window.addEventListener('unhandledrejection',function(){window.__appErrors++});");
                view.NavigationCompleted += async delegate(object source, CoreWebView2NavigationCompletedEventArgs ev) {
                    try {
                        await Task.Delay(500);
                        string ok = await view.ExecuteScriptAsync("window.__appErrors===0 && document.body.innerText.trim().length>50 && document.querySelectorAll('button,input,select').length>0");
                        if (ev.IsSuccess && ok == "true") status = 0;
                    } catch { status = 1; }
                    Close();
                };
            } else status = 0;
            view.Navigate(new Uri(file).AbsoluteUri);
        } catch (Exception err) {
            if (!test) MessageBox.Show(this, "Check that the Microsoft Edge WebView2 Runtime is installed. You can also open app.html directly in a modern browser.\n\n" + err.Message, Text);
            status = 1;
            Close();
        }
    }

    [STAThread]
    static int Main(string[] args) {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        using (var app = new DesktopApp(args.Length == 1 && args[0] == "--self-test")) {
            Application.Run(app);
            return app.status;
        }
    }
}
