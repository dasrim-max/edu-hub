// 콩이 설치 테스트 — 학교 컴퓨터에 바탕화면 펫 프로그램을 설치·실행할 수 있는지 확인하는 작은 프로그램.
// Windows 10/11 에 들어 있는 .NET Framework 4.x 로 돌아가므로 따로 깔 것이 없다.
// 빌드(리눅스): build.sh  →  KongiTest.exe, 콩이테스트-설치.exe
using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Net;
using System.Reflection;
using System.Security.Principal;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("콩이 설치 테스트")]
[assembly: AssemblyProduct("콩이 설치 테스트")]
[assembly: AssemblyDescription("바탕화면 펫 프로그램 설치 확인용")]
[assembly: AssemblyVersion("0.1.0.0")]
[assembly: AssemblyFileVersion("0.1.0.0")]

static class Program
{
    public const string Ver = "0.1";
    [STAThread]
    static void Main()
    {
        bool first;
        using (var m = new Mutex(true, "KongiInstallTest", out first))
        {
            if (!first) return; // 이미 떠 있으면 하나만
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new PetForm());
        }
    }
}

class PetForm : Form
{
    const int W = 120, H = 130;
    static readonly Color Key = Color.FromArgb(255, 0, 255);
    readonly System.Windows.Forms.Timer tick = new System.Windows.Forms.Timer();
    readonly NotifyIcon tray = new NotifyIcon();
    readonly ContextMenuStrip menu = new ContextMenuStrip();
    ToolStripMenuItem autoItem;
    double t;
    Point dragFrom; bool dragging, moved;
    string netResult = "확인 중…";

    const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
    const string RunName = "KongiInstallTest";

    public PetForm()
    {
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        TopMost = true;
        BackColor = Key;
        TransparencyKey = Key;
        StartPosition = FormStartPosition.Manual;
        Size = new Size(W, H);
        DoubleBuffered = true;
        Text = "콩이 설치 테스트";
        var wa = Screen.PrimaryScreen.WorkingArea;
        Location = new Point(wa.Right - W - 40, wa.Bottom - H - 10);

        menu.Items.Add("확인 결과 보기", null, (s, e) => ShowInfo());
        autoItem = new ToolStripMenuItem("컴퓨터 켤 때 자동 실행", null, (s, e) => ToggleAuto());
        menu.Items.Add(autoItem);
        menu.Items.Add("숨기기 (트레이 아이콘으로 다시 보기)", null, (s, e) => Hide());
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("끝내기", null, (s, e) => Quit());
        menu.Opening += (s, e) => autoItem.Checked = AutoOn();
        ContextMenuStrip = menu;

        tray.Icon = MakeIcon();
        tray.Text = "콩이 설치 테스트";
        tray.ContextMenuStrip = menu;
        tray.Visible = true;
        tray.MouseClick += (s, e) => { if (e.Button == MouseButtons.Left) { Show(); TopMost = true; } };

        tick.Interval = 50;
        tick.Tick += (s, e) => { t += 0.05; Invalidate(); };
        tick.Start();

        var th = new Thread(CheckNet) { IsBackground = true };
        th.Start();
    }

    // ── 그리기: 하얀 유령(쌤허브 콩이 앱의 유령과 같은 모양) ──
    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics;
        g.SmoothingMode = SmoothingMode.None; // 투명 키 색이 테두리에 번지지 않게
        float bob = (float)(Math.Sin(t * 2.2) * 5);
        float cx = W / 2f, top = 14 + bob;
        using (var body = new GraphicsPath())
        {
            body.AddArc(cx - 42, top, 84, 84, 180, 180);
            float bottom = top + 96;
            body.AddLine(cx + 42, top + 42, cx + 42, bottom);
            float w = 84f / 4;
            for (int i = 0; i < 4; i++)
            {
                float x0 = cx + 42 - i * w, x1 = x0 - w;
                float wave = (float)Math.Sin(t * 4 + i) * 3;
                body.AddBezier(x0, bottom, x0 - w * 0.3f, bottom - 12 + wave, x1 + w * 0.3f, bottom - 12 + wave, x1, bottom);
            }
            body.CloseFigure();
            using (var fill = new SolidBrush(Color.FromArgb(250, 250, 252)))
                g.FillPath(fill, body);
            using (var pen = new Pen(Color.FromArgb(90, 90, 110), 3))
                g.DrawPath(pen, body);
        }
        // 눈(가끔 깜빡임)과 입
        bool blink = (t % 4) < 0.15;
        using (var ink = new SolidBrush(Color.FromArgb(40, 40, 60)))
        {
            if (blink)
            {
                g.FillRectangle(ink, cx - 20, top + 38, 12, 3);
                g.FillRectangle(ink, cx + 8, top + 38, 12, 3);
            }
            else
            {
                g.FillEllipse(ink, cx - 20, top + 32, 11, 14);
                g.FillEllipse(ink, cx + 9, top + 32, 11, 14);
            }
            g.FillEllipse(ink, cx - 6, top + 54, 12, 9);
        }
        using (var blush = new SolidBrush(Color.FromArgb(255, 170, 190)))
        {
            g.FillEllipse(blush, cx - 33, top + 48, 12, 7);
            g.FillEllipse(blush, cx + 21, top + 48, 12, 7);
        }
    }

    // ── 끌어서 옮기기, 누르면 확인 결과 ──
    protected override void OnMouseDown(MouseEventArgs e)
    {
        if (e.Button != MouseButtons.Left) return;
        dragging = true; moved = false; dragFrom = e.Location;
    }
    protected override void OnMouseMove(MouseEventArgs e)
    {
        if (!dragging) return;
        int dx = e.X - dragFrom.X, dy = e.Y - dragFrom.Y;
        if (Math.Abs(dx) + Math.Abs(dy) > 3) moved = true;
        if (moved) Location = new Point(Left + dx, Top + dy);
    }
    protected override void OnMouseUp(MouseEventArgs e)
    {
        if (e.Button != MouseButtons.Left) return;
        dragging = false;
        if (!moved) ShowInfo();
    }

    // ── 확인 결과 ──
    void ShowInfo()
    {
        string report = Report();
        var f = new Form
        {
            Text = "콩이 설치 테스트 " + Program.Ver + " — 확인 결과",
            Size = new Size(560, 470),
            StartPosition = FormStartPosition.CenterScreen,
            TopMost = true,
            Font = new Font("맑은 고딕", 10f),
            MinimizeBox = false, MaximizeBox = false,
        };
        var box = new TextBox
        {
            Multiline = true, ReadOnly = true, ScrollBars = ScrollBars.Vertical,
            Dock = DockStyle.Fill, Text = report.Replace("\n", "\r\n"),
        };
        var bar = new FlowLayoutPanel { Dock = DockStyle.Bottom, Height = 46, FlowDirection = FlowDirection.RightToLeft, Padding = new Padding(6) };
        var close = new Button { Text = "닫기", AutoSize = true };
        close.Click += (s, e) => f.Close();
        var copy = new Button { Text = "결과 복사하기", AutoSize = true };
        copy.Click += (s, e) => { Clipboard.SetText(report.Replace("\n", "\r\n")); copy.Text = "복사했어요 ✓"; };
        bar.Controls.Add(close); bar.Controls.Add(copy);
        f.Controls.Add(box); f.Controls.Add(bar);
        f.Show();
        box.SelectionLength = 0;
    }

    string Report()
    {
        var sb = new StringBuilder();
        Action<string, string> line = (k, v) => sb.Append("• ").Append(k).Append(": ").Append(v).Append('\n');
        sb.Append("콩이 설치 테스트 ").Append(Program.Ver).Append(" 결과\n\n");
        line("실행", "성공 (이 창이 보이면 실행은 된 거예요)");
        line("설치 위치", Application.StartupPath);
        line("설치 방식", Application.StartupPath.StartsWith(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), StringComparison.OrdinalIgnoreCase) ? "사용자 폴더(관리자 권한 없이)" : "그 밖의 폴더(압축 풀기 또는 직접 복사)");
        line("관리자 권한으로 실행", IsAdmin() ? "예" : "아니요");
        line("Windows", WinName());
        line(".NET Framework", NetFx());
        line("WebView2(웹 화면 부품)", WebView2());
        line("모니터 수", Screen.AllScreens.Length.ToString());
        line("내 폴더에 저장", TryWrite());
        line("자동 실행 등록", TryAuto());
        line("인터넷(ssamhub.com)", netResult);
        sb.Append("\n이 내용을 '결과 복사하기'로 복사해 Claude 에게 붙여 넣어 주세요.\n");
        return sb.ToString();
    }

    static bool IsAdmin()
    {
        try { return new WindowsPrincipal(WindowsIdentity.GetCurrent()).IsInRole(WindowsBuiltInRole.Administrator); }
        catch { return false; }
    }

    static string WinName()
    {
        try
        {
            using (var k = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows NT\CurrentVersion"))
            {
                string name = (k.GetValue("ProductName") ?? "").ToString();
                string build = (k.GetValue("CurrentBuild") ?? "").ToString();
                string disp = (k.GetValue("DisplayVersion") ?? "").ToString();
                int b; int.TryParse(build, out b);
                if (b >= 22000) name = name.Replace("Windows 10", "Windows 11");
                return name + " " + disp + " (빌드 " + build + ")";
            }
        }
        catch (Exception ex) { return "알 수 없음 (" + ex.GetType().Name + ")"; }
    }

    static string NetFx()
    {
        try
        {
            using (var k = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full"))
            {
                object r = k == null ? null : k.GetValue("Release");
                return r == null ? Environment.Version.ToString() : "4.x (Release " + r + ")";
            }
        }
        catch { return Environment.Version.ToString(); }
    }

    static string WebView2()
    {
        const string id = @"{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";
        string[] paths = {
            @"SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\" + id,
            @"SOFTWARE\Microsoft\EdgeUpdate\Clients\" + id,
        };
        try
        {
            foreach (var root in new[] { Registry.LocalMachine, Registry.CurrentUser })
                foreach (var p in paths)
                    using (var k = root.OpenSubKey(p))
                    {
                        object v = k == null ? null : k.GetValue("pv");
                        if (v != null && v.ToString() != "" && v.ToString() != "0.0.0.0") return "있음 (" + v + ")";
                    }
            return "없음";
        }
        catch (Exception ex) { return "확인 못 함 (" + ex.GetType().Name + ")"; }
    }

    static string TryWrite()
    {
        try
        {
            string dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "KongiTest");
            Directory.CreateDirectory(dir);
            string f = Path.Combine(dir, "test.txt");
            File.WriteAllText(f, DateTime.Now.ToString("s"));
            return File.ReadAllText(f).Length > 0 ? "됨" : "안 됨";
        }
        catch (Exception ex) { return "안 됨 (" + ex.GetType().Name + ")"; }
    }

    static string TryAuto()
    {
        try
        {
            using (var k = Registry.CurrentUser.OpenSubKey(RunKey, true))
            {
                if (k == null) return "안 됨 (설정 위치 없음)";
                return AutoOn() ? "켜져 있음" : "꺼져 있음 (오른쪽 단추 메뉴에서 켜 볼 수 있어요)";
            }
        }
        catch (Exception ex) { return "막혀 있음 (" + ex.GetType().Name + ")"; }
    }

    static bool AutoOn()
    {
        try
        {
            using (var k = Registry.CurrentUser.OpenSubKey(RunKey))
                return k != null && k.GetValue(RunName) != null;
        }
        catch { return false; }
    }

    void ToggleAuto()
    {
        try
        {
            using (var k = Registry.CurrentUser.OpenSubKey(RunKey, true))
            {
                if (AutoOn()) k.DeleteValue(RunName, false);
                else k.SetValue(RunName, "\"" + Application.ExecutablePath + "\"");
            }
            tray.ShowBalloonTip(3000, "콩이 설치 테스트", AutoOn() ? "컴퓨터를 켤 때 자동으로 떠요." : "자동 실행을 껐어요.", ToolTipIcon.Info);
        }
        catch (Exception ex)
        {
            MessageBox.Show("자동 실행을 바꾸지 못했어요: " + ex.Message, "콩이 설치 테스트");
        }
    }

    void CheckNet()
    {
        string r;
        try
        {
            ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072; // TLS 1.2
            var req = (HttpWebRequest)WebRequest.Create("https://ssamhub.com/");
            req.Method = "HEAD";
            req.Timeout = 8000;
            var sw = Stopwatch.StartNew();
            using (var res = (HttpWebResponse)req.GetResponse())
                r = "됨 (" + (int)res.StatusCode + ", " + sw.ElapsedMilliseconds + "ms)";
        }
        catch (WebException ex)
        {
            var res = ex.Response as HttpWebResponse;
            r = res != null ? "됨 (" + (int)res.StatusCode + ")" : "안 됨 (" + ex.Status + ")";
        }
        catch (Exception ex) { r = "안 됨 (" + ex.GetType().Name + ")"; }
        netResult = r;
    }

    void Quit()
    {
        tray.Visible = false;
        tray.Dispose();
        Application.Exit();
    }

    static Icon MakeIcon()
    {
        try
        {
            string ico = Path.Combine(Application.StartupPath, "kongi.ico");
            if (File.Exists(ico)) return new Icon(ico, 16, 16);
            var exeIcon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            if (exeIcon != null) return exeIcon;
        }
        catch { }
        return SystemIcons.Application;
    }
}
