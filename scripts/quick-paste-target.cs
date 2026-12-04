using System;
using System.Drawing;
using System.Windows.Forms;

internal static class QuickPasteTarget {
    [STAThread]
    private static void Main(string[] arguments) {
        if (arguments.Length != 1) return;
        Application.EnableVisualStyles();
        using (var window = new Form())
        using (var input = new TextBox())
        using (var timeout = new Timer()) {
            window.Text = "TAKWED Quick Paste destination test";
            window.Size = new Size(420, 125);
            window.StartPosition = FormStartPosition.CenterScreen;
            input.Dock = DockStyle.Fill;
            window.Controls.Add(input);
            window.ActiveControl = input;
            timeout.Interval = 60000;
            timeout.Tick += (sender, args) => window.Close();
            input.TextChanged += (sender, args) => {
                if (input.Text == arguments[0]) {
                    Console.WriteLine("PASTED");
                    Console.Out.Flush();
                    window.Close();
                } else if (input.TextLength > 0) {
                    Console.WriteLine("UNEXPECTED_TEXT");
                    Console.Out.Flush();
                }
            };
            timeout.Start();
            Application.Run(window);
        }
    }
}
